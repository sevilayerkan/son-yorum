#!/usr/bin/env python3
"""Build a small docker save gzip for deployment fixture tests.

The image id printed on stdout is the sha256 of the image configuration
bytes. Mutations happen after that id is chosen, so a corrupted archive can
still be addressed by the id it was supposed to have.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import io
import json
import tarfile


def layer_bytes(payload_size: int = len(b"fixture-layer\n")) -> tuple[bytes, str]:
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w") as layer:
        payload = (b"fixture-layer\n" * ((payload_size // len(b"fixture-layer\n")) + 1))[:payload_size]
        info = tarfile.TarInfo("fixture.txt")
        info.size = len(payload)
        info.mtime = 0
        info.mode = 0o644
        layer.addfile(info, io.BytesIO(payload))
    data = buffer.getvalue()
    return data, hashlib.sha256(data).hexdigest()


def config_bytes(arch: str, layer_hash: str, salt: str) -> tuple[bytes, str]:
    config = {
        "architecture": arch,
        "config": {"Labels": {"fixture": salt}},
        "history": [{"created_by": "son-yorum-fixture"}],
        "os": "linux",
        "rootfs": {"diff_ids": [f"sha256:{layer_hash}"], "type": "layers"},
    }
    raw = json.dumps(config, separators=(",", ":"), sort_keys=True).encode("utf-8")
    return raw, hashlib.sha256(raw).hexdigest()


def add_bytes(tar: tarfile.TarFile, name: str, payload: bytes) -> None:
    info = tarfile.TarInfo(name)
    info.size = len(payload)
    info.mtime = 0
    info.mode = 0o644
    info.type = tarfile.REGTYPE
    tar.addfile(info, io.BytesIO(payload))


def add_dir(tar: tarfile.TarFile, name: str) -> None:
    info = tarfile.TarInfo(name)
    info.type = tarfile.DIRTYPE
    info.mode = 0o755
    info.mtime = 0
    tar.addfile(info)


def huge_tar() -> bytes:
    header = bytearray(512)
    name = b"manifest.json"
    header[0 : len(name)] = name
    def put(offset: int, length: int, value: int) -> None:
        text = f"{value:o}".encode("ascii")
        field = text.rjust(length - 1, b"0")
        header[offset : offset + length - 1] = field
        header[offset + length - 1] = 0

    put(100, 8, 0o644)
    put(108, 8, 0)
    put(116, 8, 0)
    put(124, 12, 5 * 1024 * 1024 * 1024)
    put(136, 12, 0)
    header[156] = ord("0")
    header[257:265] = b"ustar\x0000"
    header[148:156] = b"        "
    checksum = sum(header) & 0xFFFFFFFF
    put(148, 8, checksum)
    return bytes(header) + (b"\x00" * 512)


def build(sha: str, arch: str, layout: str, salt: str, mutate: str) -> tuple[bytes, str]:
    payload_size = (
        1_048_577
        if mutate
        in (
            "docker29-config-annotation",
            "docker29-config-annotation-mismatch",
            "docker29-docker-media-types",
            "docker29-post-push-annotations",
            "docker29-production-annotations",
        )
        else len(b"fixture-layer\n")
    )
    layer, layer_hash = layer_bytes(payload_size)
    config, digest = config_bytes(arch, layer_hash, salt)
    image_id = f"sha256:{digest}"
    tag = f"son-yorum:sha-{sha}"
    legacy_dir = "ab" * 32
    files: list[tuple[str, bytes]] = []
    dirs: list[str] = []

    if mutate == "bad-digest":
        flipped = bytearray(config)
        flipped[-1] ^= 0x01
        stored_config = bytes(flipped)
    else:
        stored_config = config

    if layout == "legacy":
        config_path = f"{digest}.json"
        layer_path = f"{legacy_dir}/layer.tar"
        dirs.append(legacy_dir)
        files.append((config_path, stored_config))
        if mutate in ("gzip-layer", "truncated-gzip-layer"):
            stored_layer = gzip.compress(layer, mtime=0)
            if mutate == "truncated-gzip-layer":
                stored_layer = stored_layer[: max(12, len(stored_layer) // 2)]
        else:
            stored_layer = layer
        files.append((layer_path, stored_layer))
        files.append((f"{legacy_dir}/VERSION", b"1.0\n"))
        files.append((f"{legacy_dir}/json", json.dumps({"id": legacy_dir}).encode("utf-8")))
    elif layout in ("oci", "oci-nested"):
        docker_media_types = mutate == "docker29-docker-media-types"
        manifest_media_type = (
            "application/vnd.docker.distribution.manifest.v2+json"
            if docker_media_types
            else "application/vnd.oci.image.manifest.v1+json"
        )
        config_media_type = (
            "application/vnd.docker.container.image.v1+json"
            if docker_media_types
            else "application/vnd.oci.image.config.v1+json"
        )
        layer_media_type = (
            "application/vnd.docker.image.rootfs.diff.tar"
            if docker_media_types
            else "application/vnd.oci.image.layer.v1.tar"
        )
        config_path = f"blobs/sha256/{digest}"
        layer_path = f"blobs/sha256/{layer_hash}"
        dirs.extend(["blobs", "blobs/sha256"])
        layer_descriptor = {
            "mediaType": layer_media_type,
            "digest": f"sha256:{layer_hash}",
            "size": len(layer),
        }
        if mutate == "oci-layer-digest":
            layer_descriptor["digest"] = f"sha256:{'7' * 64}"
        if mutate == "oci-layer-size":
            layer_descriptor["size"] = len(layer) + 1
        oci_manifest = {
            "schemaVersion": 2,
            "mediaType": manifest_media_type,
            "config": {
                "mediaType": config_media_type,
                "digest": image_id,
                "size": len(config),
            },
            "layers": [layer_descriptor],
        }
        if mutate == "oci-manifest-media-type-absent":
            oci_manifest.pop("mediaType")
        if mutate == "oci-manifest-media-type-invalid":
            oci_manifest["mediaType"] = "application/example.invalid"
        if mutate == "config-media-type-invalid":
            oci_manifest["config"]["mediaType"] = "application/example.invalid"
        if mutate == "layer-media-type-invalid":
            layer_descriptor["mediaType"] = "application/example.invalid"
        oci_bytes = json.dumps(oci_manifest, separators=(",", ":"), sort_keys=True).encode("utf-8")
        oci_digest = hashlib.sha256(oci_bytes).hexdigest()
        runnable_descriptor = {
            "mediaType": manifest_media_type,
            "digest": f"sha256:{oci_digest}",
            "size": len(oci_bytes),
            "platform": {"architecture": "amd64", "os": "linux"},
            "annotations": {
                "io.containerd.image.name": f"docker.io/library/son-yorum:sha-{sha}",
                "org.opencontainers.image.ref.name": f"sha-{sha}",
            },
        }
        if mutate in (
            "docker29-config-annotation",
            "docker29-config-annotation-mismatch",
            "docker29-docker-media-types",
            "docker29-post-push-annotations",
            "docker29-production-annotations",
        ):
            runnable_descriptor.pop("platform")
            runnable_descriptor["annotations"]["config.digest"] = image_id
        if mutate == "docker29-config-annotation-mismatch":
            runnable_descriptor["annotations"]["config.digest"] = f"sha256:{'6' * 64}"
        if mutate in (
            "docker29-post-push-annotations",
            "docker29-production-annotations",
        ):
            repository = (
                "sevilayerkan/son-yorum"
                if mutate == "docker29-production-annotations"
                else "sevilayerkan/son-yorum-cd-bug-015-integration"
            )
            runnable_descriptor["annotations"][
                "containerd.io/distribution.source.ghcr.io"
            ] = repository
        if mutate == "runnable-descriptor-media-type-absent":
            runnable_descriptor.pop("mediaType")
        if mutate == "runnable-descriptor-media-type-invalid":
            runnable_descriptor["mediaType"] = "application/example.invalid"
        if mutate == "runnable-descriptor-digest-invalid":
            runnable_descriptor["digest"] = "sha256:invalid"
        if mutate == "runnable-descriptor-size-invalid":
            runnable_descriptor["size"] = -1
        if mutate == "runnable-descriptor-blob-size":
            runnable_descriptor["size"] = len(oci_bytes) + 1
        index = {
            "schemaVersion": 2,
            "mediaType": "application/vnd.oci.image.index.v1+json",
            "manifests": [runnable_descriptor],
        }
        if mutate == "oci-index-media-type-absent":
            index.pop("mediaType")
        if mutate == "oci-index-media-type-invalid":
            index["mediaType"] = "application/example.invalid"
        if mutate == "second-image":
            index["manifests"].append(dict(runnable_descriptor))
        oci_files = [
            (config_path, stored_config),
            (layer_path, layer),
            (f"blobs/sha256/{oci_digest}", oci_bytes),
        ]
        if layout == "oci-nested":
            empty = b"{}"
            empty_digest = hashlib.sha256(empty).hexdigest()
            statement = b'{"predicateType":"https://example.invalid/fixture"}'
            statement_digest = hashlib.sha256(statement).hexdigest()
            attestation = {
                "schemaVersion": 2,
                "mediaType": "application/vnd.oci.image.manifest.v1+json",
                "config": {
                    "mediaType": "application/vnd.oci.empty.v1+json",
                    "digest": f"sha256:{empty_digest}",
                    "size": len(empty),
                },
                "layers": [
                    {
                        "mediaType": "application/vnd.in-toto+json",
                        "digest": f"sha256:{statement_digest}",
                        "size": len(statement),
                    }
                ],
            }
            if mutate == "attestation-manifest-media-type-absent":
                attestation.pop("mediaType")
            if mutate == "attestation-config-digest":
                attestation["config"]["digest"] = f"sha256:{'9' * 64}"
            if mutate == "attestation-config-size":
                attestation["config"]["size"] = len(empty) + 1
            if mutate == "attestation-layer-digest":
                attestation["layers"][0]["digest"] = f"sha256:{'9' * 64}"
            if mutate == "attestation-layer-size":
                attestation["layers"][0]["size"] = len(statement) + 1
            attestation_bytes = json.dumps(attestation, separators=(",", ":"), sort_keys=True).encode("utf-8")
            attestation_digest = hashlib.sha256(attestation_bytes).hexdigest()
            reference_digest = f"sha256:{oci_digest}"
            if mutate == "attestation-reference":
                reference_digest = f"sha256:{'8' * 64}"
            attestation_descriptor = {
                "mediaType": "application/vnd.oci.image.manifest.v1+json",
                "digest": f"sha256:{attestation_digest}",
                "size": len(attestation_bytes),
                "platform": {"architecture": "unknown", "os": "unknown"},
                "annotations": {
                    "vnd.docker.reference.digest": reference_digest,
                    "vnd.docker.reference.type": "attestation-manifest",
                },
            }
            if mutate == "attestation-platform":
                attestation_descriptor["platform"] = {"architecture": "amd64", "os": "linux"}
            nested = {
                "schemaVersion": 2,
                "mediaType": "application/vnd.oci.image.index.v1+json",
                "manifests": [runnable_descriptor, attestation_descriptor],
            }
            if mutate == "nested-index-media-type-absent":
                nested.pop("mediaType")
            wrappers = 5 if mutate == "nested-depth" else 1
            for _ in range(wrappers):
                nested_bytes = json.dumps(nested, separators=(",", ":"), sort_keys=True).encode("utf-8")
                nested_digest = hashlib.sha256(nested_bytes).hexdigest()
                oci_files.append((f"blobs/sha256/{nested_digest}", nested_bytes))
                nested = {
                    "schemaVersion": 2,
                    "mediaType": "application/vnd.oci.image.index.v1+json",
                    "manifests": [
                        {
                            "mediaType": "application/vnd.oci.image.index.v1+json",
                            "digest": f"sha256:{nested_digest}",
                            "size": len(nested_bytes),
                        }
                    ],
                }
                if mutate == "nested-index-media-type-absent":
                    nested.pop("mediaType")
            if mutate == "oci-index-media-type-invalid":
                nested["mediaType"] = "application/example.invalid"
            index = nested
            oci_files.extend(
                [
                    (f"blobs/sha256/{attestation_digest}", attestation_bytes),
                    (f"blobs/sha256/{empty_digest}", empty),
                    (f"blobs/sha256/{statement_digest}", statement),
                ]
            )
            if mutate == "sidecar-digest":
                sidecar = json.dumps(
                    {
                        "id": layer_hash,
                        "container_config": {},
                        "config": {},
                        "architecture": "amd64",
                        "os": "linux",
                    },
                    separators=(",", ":"),
                    sort_keys=True,
                ).encode("utf-8")
                oci_files.append((f"blobs/sha256/{'9' * 64}", sidecar))
        if mutate in ("legacy-sidecar-optional-fields", "legacy-sidecar-platform"):
            sidecars = [
                {
                    "id": "a" * 64,
                    "created": "1970-01-01T00:00:00Z",
                    "container_config": {},
                    "os": "linux",
                },
                {
                    "id": "b" * 64,
                    "parent": "a" * 64,
                    "created": "1970-01-01T00:00:01Z",
                    "container_config": {},
                    "config": {},
                    "architecture": "amd64",
                    "os": "linux",
                },
            ]
            if mutate == "legacy-sidecar-platform":
                sidecars[0]["architecture"] = "arm64"
            for sidecar in sidecars:
                sidecar_bytes = json.dumps(sidecar, separators=(",", ":"), sort_keys=True).encode("utf-8")
                sidecar_digest = hashlib.sha256(sidecar_bytes).hexdigest()
                oci_files.append((f"blobs/sha256/{sidecar_digest}", sidecar_bytes))
        oci_files.extend(
            [
                ("oci-layout", b'{"imageLayoutVersion":"1.0.0"}\n'),
                ("index.json", json.dumps(index, separators=(",", ":"), sort_keys=True).encode("utf-8")),
            ]
        )
        files.extend(oci_files)
    else:
        raise SystemExit("layout must be legacy, oci, or oci-nested")

    tags = [tag]
    if mutate == "extra-tag":
        tags.append(f"son-yorum:sha-{'b' * 40}")
    manifest = [
        {
            "Config": config_path,
            "RepoTags": tags,
            "Layers": [layer_path],
        }
    ]
    if mutate == "second-image" and layout == "legacy":
        manifest.append({"Config": config_path, "RepoTags": [f"other:sha-{sha}"], "Layers": [layer_path]})
    if mutate == "remote-layer":
        manifest[0]["LayerSources"] = {
            f"sha256:{layer_hash}": {
                "mediaType": "application/vnd.oci.image.layer.v1.tar",
                "digest": f"sha256:{layer_hash}",
                "size": len(layer),
                "urls": ["https://example.invalid/layer"],
            }
        }
    if mutate == "parent":
        manifest[0]["Parent"] = f"sha256:{'c' * 64}"
    files.append(("manifest.json", json.dumps(manifest, separators=(",", ":")).encode("utf-8")))
    repo_id = legacy_dir if layout == "legacy" else layer_hash
    repositories = {"son-yorum": {f"sha-{sha}": repo_id}}
    if mutate == "extra-tag":
        repositories["son-yorum"]["latest"] = repo_id
    files.append(("repositories", json.dumps(repositories, separators=(",", ":")).encode("utf-8")))

    if mutate == "traversal":
        files.append(("../evil", b"escape\n"))
    elif mutate == "absolute":
        files.append(("/tmp/evil", b"escape\n"))

    buffer = io.BytesIO()
    with gzip.GzipFile(fileobj=buffer, mode="wb", mtime=0) as gz:
        if mutate == "huge-size":
            gz.write(huge_tar())
        else:
            with tarfile.open(fileobj=gz, mode="w|") as tar:
                for directory in dirs:
                    add_dir(tar, directory)
                for name, payload in files:
                    add_bytes(tar, name, payload)
                if mutate == "symlink":
                    info = tarfile.TarInfo("escape-link")
                    info.type = tarfile.SYMTYPE
                    info.linkname = "/etc/passwd"
                    info.mtime = 0
                    tar.addfile(info)
                elif mutate == "hardlink":
                    info = tarfile.TarInfo("escape-hardlink")
                    info.type = tarfile.LNKTYPE
                    info.linkname = "manifest.json"
                    info.mtime = 0
                    tar.addfile(info)
            if mutate == "tar-padding":
                # docker save may leave additional zero records after the tar
                # end markers inside the same (single) gzip member.
                gz.write(b"\x00" * tarfile.RECORDSIZE)
    if mutate == "trailing-gzip":
        buffer.write(gzip.compress(b"trailing"))
    return buffer.getvalue(), image_id


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    parser.add_argument("--sha", required=True)
    parser.add_argument("--arch", default="amd64")
    parser.add_argument("--layout", default="legacy", choices=("legacy", "oci", "oci-nested"))
    parser.add_argument("--salt", default="fixture")
    parser.add_argument(
        "--mutate",
        default="none",
        choices=(
            "none",
            "extra-tag",
            "second-image",
            "traversal",
            "symlink",
            "hardlink",
            "bad-digest",
            "remote-layer",
            "absolute",
            "huge-size",
            "parent",
            "trailing-gzip",
            "tar-padding",
            "gzip-layer",
            "truncated-gzip-layer",
            "oci-layer-digest",
            "oci-layer-size",
            "docker29-config-annotation",
            "docker29-config-annotation-mismatch",
            "docker29-docker-media-types",
            "docker29-post-push-annotations",
            "docker29-production-annotations",
            "oci-index-media-type-absent",
            "oci-index-media-type-invalid",
            "oci-manifest-media-type-absent",
            "oci-manifest-media-type-invalid",
            "config-media-type-invalid",
            "layer-media-type-invalid",
            "runnable-descriptor-media-type-absent",
            "runnable-descriptor-media-type-invalid",
            "runnable-descriptor-digest-invalid",
            "runnable-descriptor-size-invalid",
            "runnable-descriptor-blob-size",
            "attestation-manifest-media-type-absent",
            "nested-index-media-type-absent",
            "attestation-reference",
            "attestation-platform",
            "attestation-config-digest",
            "attestation-config-size",
            "attestation-layer-digest",
            "attestation-layer-size",
            "nested-depth",
            "sidecar-digest",
            "legacy-sidecar-optional-fields",
            "legacy-sidecar-platform",
        ),
    )
    args = parser.parse_args()
    payload, image_id = build(args.sha, args.arch, args.layout, args.salt, args.mutate)
    with open(args.output, "wb") as handle:
        handle.write(payload)
    print(image_id)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
