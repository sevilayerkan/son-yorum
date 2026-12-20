#!/usr/bin/env python3
"""Validate a gzip docker save archive before docker load.

The archive must be the single Son Yorum image produced by `docker save`.
This script does not extract into the application tree and does not call Docker.
"""

from __future__ import annotations

import argparse
import errno
import gzip
import hashlib
import io
import json
import os
import re
import stat
import sys
import tarfile
import zlib

HEX64 = re.compile(r"^[0-9a-f]{64}$")
SHA40 = re.compile(r"^[0-9a-f]{40}$")
DIGEST = re.compile(r"^sha256:[0-9a-f]{64}$")
GHCR_REFERENCE = re.compile(
    r"^ghcr\.io/([a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._-]*):([A-Za-z0-9._-]{1,128})$"
)
GHCR_SOURCE_ANNOTATION = "containerd.io/distribution.source.ghcr.io"
LEGACY_LAYER = re.compile(r"^[0-9a-f]{64}/layer\.tar$")
BLOB = re.compile(r"^blobs/sha256/[0-9a-f]{64}$")
CONFIG_FILE = re.compile(r"^[0-9a-f]{64}\.json$")
MAX_MEMBERS = 4096
MAX_NAME = 256
DECOMPRESS_CHUNK = 64 * 1024
READ_CHUNK = 64 * 1024
PER_FILE_RETAIN = 1 * 1024 * 1024
DEFAULT_RETAINED_METADATA = 16 * 1024 * 1024
METADATA_FILES = frozenset({"manifest.json", "repositories", "oci-layout", "index.json"})
OCI_INDEX_MEDIA_TYPE = "application/vnd.oci.image.index.v1+json"
OCI_MANIFEST_MEDIA_TYPE = "application/vnd.oci.image.manifest.v1+json"
OCI_CONFIG_MEDIA_TYPE = "application/vnd.oci.image.config.v1+json"
OCI_LAYER_MEDIA_TYPES = frozenset(
    {
        "application/vnd.oci.image.layer.v1.tar",
        "application/vnd.oci.image.layer.v1.tar+gzip",
    }
)
DOCKER_MANIFEST_MEDIA_TYPE = "application/vnd.docker.distribution.manifest.v2+json"
DOCKER_CONFIG_MEDIA_TYPE = "application/vnd.docker.container.image.v1+json"
DOCKER_LAYER_MEDIA_TYPES = frozenset(
    {
        "application/vnd.docker.image.rootfs.diff.tar",
        "application/vnd.docker.image.rootfs.diff.tar.gzip",
    }
)


class ArchiveRejected(Exception):
    pass


def fail(message: str) -> None:
    raise ArchiveRejected(message)


def normalize_name(name: str) -> str:
    if "\x00" in name or "\\" in name or "\n" in name or "\r" in name:
        fail("Refusing an unsafe archive entry.")
    if name.startswith("./"):
        name = name[2:]
    if name.endswith("/"):
        name = name[:-1]
    if name in ("", "."):
        return ""
    if name.startswith("/") or re.match(r"^[A-Za-z]:", name):
        fail("Refusing an unsafe archive entry.")
    parts = name.split("/")
    if any(part in ("", ".", "..") for part in parts):
        fail("Refusing an unsafe archive entry.")
    if len(name) > MAX_NAME or not re.fullmatch(r"[A-Za-z0-9._/-]+", name):
        fail("Refusing an unsafe archive entry.")
    return name


class BoundedReader(io.RawIOBase):
    def __init__(self, raw: io.RawIOBase, limit: int) -> None:
        self.raw = raw
        self.limit = limit
        self.read_bytes = 0

    def readable(self) -> bool:
        return True

    def read(self, size: int = -1) -> bytes:
        if size is None or size < 0:
            size = READ_CHUNK
        else:
            size = min(size, READ_CHUNK)
        remaining = self.limit - self.read_bytes
        if remaining <= 0:
            extra = self.raw.read(1)
            if extra:
                fail("Refusing an archive outside the size bound.")
            return b""
        chunk = self.raw.read(min(size, remaining))
        if not chunk:
            return b""
        self.read_bytes += len(chunk)
        if len(chunk) == remaining and size > len(chunk):
            extra = self.raw.read(1)
            if extra:
                fail("Refusing an archive outside the size bound.")
        return chunk


class ValidationBudget:
    def __init__(self, max_uncompressed: int, max_retained: int) -> None:
        self.max_uncompressed = max_uncompressed
        self.max_retained = max_retained
        self.decompressed_layers = 0
        self.retained = 0

    def add_decompressed(self, amount: int) -> None:
        if amount < 0:
            fail("Refusing a malformed image archive.")
        self.decompressed_layers += amount
        if self.decompressed_layers > self.max_uncompressed:
            fail("Refusing an archive outside the size bound.")

    def allow_retain(self, size: int) -> bool:
        if size < 0 or size > PER_FILE_RETAIN:
            return False
        if self.retained + size > self.max_retained:
            return False
        return True

    def commit_retain(self, size: int) -> None:
        if not self.allow_retain(size):
            fail("Refusing an archive outside the retained metadata budget.")
        self.retained += size


def retain_candidate(name: str) -> bool:
    if LEGACY_LAYER.fullmatch(name):
        return False
    if name in METADATA_FILES:
        return True
    if CONFIG_FILE.fullmatch(name):
        return True
    if name.endswith("/VERSION") or re.fullmatch(r"[0-9a-f]{64}/json", name):
        return True
    if BLOB.fullmatch(name):
        return True
    return False


def validate_single_gzip_member(raw: io.BufferedReader, max_uncompressed: int) -> None:
    """Reject truncated, concatenated, and over-sized outer gzip streams."""
    decoder = zlib.decompressobj(16 + zlib.MAX_WBITS)
    total = 0

    while not decoder.eof:
        chunk = raw.read(READ_CHUNK)
        if not chunk:
            fail("Refusing an incomplete gzip stream.")
        pending = chunk
        while pending and not decoder.eof:
            room = max_uncompressed - total
            try:
                output = decoder.decompress(pending, min(DECOMPRESS_CHUNK, room + 1))
            except zlib.error:
                fail("Archive is not a readable gzip file.")
            total += len(output)
            if total > max_uncompressed:
                fail("Refusing an archive outside the size bound.")
            pending = decoder.unconsumed_tail

        if decoder.eof and decoder.unused_data:
            fail("Refusing a gzip archive with trailing data.")

    if raw.read(1):
        fail("Refusing a gzip archive with trailing data.")
    raw.seek(0)


def read_member(
    tar: tarfile.TarFile,
    member: tarfile.TarInfo,
    name: str,
    budget: ValidationBudget,
) -> tuple[str, str | None, bytes | None]:
    extracted = tar.extractfile(member)
    if extracted is None:
        fail("Refusing an unsafe archive entry.")
    hasher = hashlib.sha256()
    kept = bytearray()
    keep = retain_candidate(name) and budget.allow_retain(member.size)
    remaining = member.size
    window = bytearray()
    started = False
    decoder: zlib._Decompress | None = None
    gzip_hasher = hashlib.sha256()
    gzip_total = 0

    def feed_gzip(payload: bytes, final: bool) -> None:
        nonlocal started, decoder, gzip_total
        if not started:
            window.extend(payload)
            if not final and len(window) < 2:
                return
            started = True
            if not bytes(window).startswith(b"\x1f\x8b"):
                return
            decoder = zlib.decompressobj(16 + zlib.MAX_WBITS)
            payload = bytes(window)
        if decoder is None:
            return
        view = payload
        while view:
            before = len(view)
            room = budget.max_uncompressed - budget.decompressed_layers - gzip_total
            if room <= 0:
                fail("Refusing an archive outside the size bound.")
            try:
                out = decoder.decompress(view, min(DECOMPRESS_CHUNK, room))
            except zlib.error:
                fail("Refusing a malformed image archive.")
            view = decoder.unconsumed_tail
            gzip_total += len(out)
            if gzip_total > budget.max_uncompressed:
                fail("Refusing an archive outside the size bound.")
            gzip_hasher.update(out)
            if not out and len(view) >= before:
                fail("Refusing a malformed image archive.")

    while remaining:
        chunk = extracted.read(min(READ_CHUNK, remaining))
        if not chunk:
            fail("Refusing a truncated archive entry.")
        if len(chunk) > remaining:
            fail("Refusing a truncated archive entry.")
        remaining -= len(chunk)
        hasher.update(chunk)
        if keep:
            kept.extend(chunk)
        feed_gzip(chunk, False)
    if extracted.read(1):
        fail("Refusing a truncated archive entry.")
    feed_gzip(b"", True)
    gunzip_digest = None
    if decoder is not None:
        try:
            tail = decoder.flush()
        except zlib.error:
            fail("Refusing a malformed image archive.")
        gzip_total += len(tail)
        if gzip_total > budget.max_uncompressed:
            fail("Refusing an archive outside the size bound.")
        gzip_hasher.update(tail)
        if decoder.unused_data:
            fail("Refusing a malformed image archive.")
        if not getattr(decoder, "eof", False):
            fail("Refusing an incomplete gzip stream.")
        budget.add_decompressed(gzip_total)
        gunzip_digest = gzip_hasher.hexdigest()
    if keep:
        budget.commit_retain(len(kept))
        data = bytes(kept)
    else:
        data = None
    return hasher.hexdigest(), gunzip_digest, data


def open_nofollow(path: str) -> int:
    flag = getattr(os, "O_NOFOLLOW", None)
    if flag is None:
        fail("This host cannot open files without following symlinks.")
    flags = os.O_RDONLY | flag
    cloexec = getattr(os, "O_CLOEXEC", 0)
    try:
        return os.open(path, flags | cloexec)
    except OSError as exc:
        if exc.errno in (errno.ELOOP, errno.EPERM):
            fail("Refusing a symlink in the archive path.")
        raise


def load_json(data: bytes, label: str) -> object:
    try:
        text = data.decode("utf-8")
        return json.loads(text)
    except (UnicodeError, json.JSONDecodeError):
        fail(f"Refusing a malformed {label}.")


def require_object(value: object, label: str) -> dict:
    if not isinstance(value, dict):
        fail(f"Refusing a malformed {label}.")
    return value


def safe_blob_or_legacy(path: str) -> bool:
    return bool(BLOB.fullmatch(path) or CONFIG_FILE.fullmatch(path) or LEGACY_LAYER.fullmatch(path))


def parent_dirs(path: str) -> list[str]:
    dirs: list[str] = []
    parts = path.split("/")
    for index in range(1, len(parts)):
        dirs.append("/".join(parts[:index]))
    return dirs


def annotation_allowed(value: str, sha: str, allowed_references: frozenset[str]) -> bool:
    allowed = {
        f"sha-{sha}",
        f"son-yorum:sha-{sha}",
        f"docker.io/library/son-yorum:sha-{sha}",
    }
    if value in allowed or value in allowed_references:
        return True
    if "/" in value or ":" in value:
        return False
    return True


def validate_annotations(
    item: dict,
    sha: str,
    allowed_references: frozenset[str],
    allowed_ghcr_sources: frozenset[str],
) -> dict[str, str]:
    annotations = item.get("annotations", {})
    annotation_map = require_object(annotations, "image index") if annotations else {}
    allowed_names = {"io.containerd.image.name", "org.opencontainers.image.ref.name"}
    allowed_reference = {"vnd.docker.reference.digest", "vnd.docker.reference.type"}
    for key, value in annotation_map.items():
        if not isinstance(key, str) or not isinstance(value, str):
            fail("Refusing an unexpected image reference in the archive index.")
        if key in allowed_names:
            if not annotation_allowed(value, sha, allowed_references):
                fail("Refusing an unexpected image reference in the archive index.")
        elif key == GHCR_SOURCE_ANNOTATION:
            if value not in allowed_ghcr_sources:
                fail("Refusing an unexpected image reference in the archive index.")
        elif key == "vnd.docker.reference.digest":
            if DIGEST.fullmatch(value) is None:
                fail("Refusing an unexpected image reference in the archive index.")
        elif key == "vnd.docker.reference.type":
            if value != "attestation-manifest":
                fail("Refusing an unexpected image reference in the archive index.")
        elif key == "config.digest":
            if DIGEST.fullmatch(value) is None:
                fail("Refusing an unexpected image reference in the archive index.")
        elif key in allowed_reference:
            fail("Refusing an unexpected image reference in the archive index.")
        else:
            fail("Refusing an unexpected image reference in the archive index.")
    return annotation_map


def validate_config(config_bytes: bytes, config_digest: str, layers: list[str], files: dict[str, dict]) -> None:
    digest = hashlib.sha256(config_bytes).hexdigest()
    if f"sha256:{digest}" != config_digest:
        fail("Config digest does not match the archive configuration.")
    config = require_object(load_json(config_bytes, "image configuration"), "image configuration")
    if config.get("architecture") != "amd64" or config.get("os") != "linux":
        fail("Refusing an image that is not linux/amd64.")
    rootfs = config.get("rootfs")
    rootfs_object = require_object(rootfs, "image configuration")
    if rootfs_object.get("type") != "layers":
        fail("Refusing an image configuration with an unsupported rootfs type.")
    diff_ids = rootfs_object.get("diff_ids")
    if not isinstance(diff_ids, list) or len(diff_ids) != len(layers) or not diff_ids:
        fail("Refusing an archive with an inconsistent image configuration digest.")
    for diff_id, layer_path in zip(diff_ids, layers, strict=True):
        if not isinstance(diff_id, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", diff_id):
            fail("Refusing an archive with an inconsistent image configuration digest.")
        expected_diff = diff_id.split(":", 1)[1]
        record = files[layer_path]
        gunzip_hash = record.get("gunzip_sha256")
        if record["sha256"] != expected_diff and gunzip_hash != expected_diff:
            fail("Refusing an archive with an inconsistent image configuration digest.")


def validate_sources(sources: object) -> None:
    if sources in (None, {}):
        return
    source_map = require_object(sources, "image manifest")
    for key, descriptor in source_map.items():
        if not isinstance(key, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", key):
            fail("Refusing an image manifest with an invalid LayerSources digest.")
        body = require_object(descriptor, "image manifest")
        urls = body.get("URLs", body.get("urls", []))
        if urls:
            fail("Refusing an archive that references a remote layer.")


def validate_repositories(data: bytes, sha: str, known_ids: set[str]) -> None:
    parsed = load_json(data, "repositories file")
    repos = require_object(parsed, "repositories file")
    if set(repos) != {"son-yorum"}:
        fail("Refusing an archive that does not contain exactly the expected image tag.")
    tags = require_object(repos["son-yorum"], "repositories file")
    expected = f"sha-{sha}"
    if set(tags) != {expected}:
        fail("Refusing an archive that does not contain exactly the expected image tag.")
    layer_id = tags[expected]
    if not isinstance(layer_id, str) or HEX64.fullmatch(layer_id) is None or layer_id not in known_ids:
        fail("Refusing a malformed repositories file.")


def validate_legacy_blob_sidecars(names: set[str], files: dict[str, dict]) -> None:
    allowed_keys = {
        "id",
        "parent",
        "comment",
        "created",
        "container_config",
        "config",
        "architecture",
        "os",
    }
    seen_ids: set[str] = set()
    for name in names:
        if name != f"blobs/sha256/{files[name]['sha256']}":
            fail("Refusing a legacy layer metadata blob whose filename does not match its digest.")
        data = files[name]["data"]
        if data is None:
            fail("Refusing legacy layer metadata that exceeds the retained bound.")
        sidecar = require_object(load_json(data, "legacy layer metadata"), "legacy layer metadata")
        if not set(sidecar).issubset(allowed_keys):
            fail("Refusing legacy layer metadata with unexpected fields.")
        layer_id = sidecar.get("id")
        if not isinstance(layer_id, str) or HEX64.fullmatch(layer_id) is None:
            fail("Refusing legacy layer metadata with an invalid layer id.")
        if layer_id in seen_ids:
            fail("Refusing duplicate legacy layer metadata.")
        architecture = sidecar.get("architecture")
        if architecture not in (None, "amd64") or sidecar.get("os") != "linux":
            fail("Refusing legacy layer metadata for an unexpected platform.")
        seen_ids.add(layer_id)
        require_object(sidecar.get("container_config"), "legacy layer metadata")
        if "config" in sidecar:
            require_object(sidecar.get("config"), "legacy layer metadata")
        parent = sidecar.get("parent")
        if parent is not None and (
            not isinstance(parent, str) or HEX64.fullmatch(parent) is None
        ):
            fail("Refusing legacy layer metadata with an invalid parent id.")


def descriptor_blob(
    item: dict,
    files: dict[str, dict],
    referenced_blobs: set[str],
    context: str,
    require_data: bool = True,
) -> tuple[dict, bytes | None]:
    digest = item.get("digest")
    size = item.get("size")
    if not isinstance(digest, str) or DIGEST.fullmatch(digest) is None:
        fail(f"Refusing an OCI {context} descriptor with an invalid digest.")
    if type(size) is not int or size < 0:
        fail(f"Refusing an OCI {context} descriptor with an invalid size.")
    blob_name = f"blobs/sha256/{digest.split(':', 1)[1]}"
    blob = files.get(blob_name)
    if blob is None:
        fail(f"Refusing an OCI {context} descriptor that references a missing blob.")
    if require_data and blob["data"] is None:
        fail(f"Refusing an OCI {context} descriptor whose metadata exceeds the retained bound.")
    if blob["size"] != size:
        fail(f"Refusing an OCI {context} descriptor whose size does not match its blob.")
    if f"sha256:{blob['sha256']}" != digest:
        fail(f"Refusing an OCI {context} descriptor whose digest does not match its blob.")
    referenced_blobs.add(blob_name)
    return blob, blob["data"]


def validate_index(
    data: bytes,
    sha: str,
    config_digest: str,
    manifest_layers: list[str],
    files: dict[str, dict],
    allowed_references: frozenset[str],
    allowed_ghcr_sources: frozenset[str],
) -> set[str]:
    runnable: list[str] = []
    runnable_descriptors: set[str] = set()
    attestations: list[str] = []
    visited: set[str] = set()
    referenced_blobs: set[str] = set()

    def validate_attestation(manifest_data: bytes, reference_digest: str) -> None:
        manifest = require_object(load_json(manifest_data, "attestation manifest"), "attestation manifest")
        if manifest.get("schemaVersion") != 2:
            fail("Refusing an attestation manifest with an unsupported schemaVersion.")
        manifest_media_type = manifest.get("mediaType")
        if manifest_media_type not in (None, OCI_MANIFEST_MEDIA_TYPE):
            fail("Refusing an attestation manifest with an unsupported mediaType.")
        config = require_object(manifest.get("config"), "attestation manifest")
        if config.get("mediaType") != "application/vnd.oci.empty.v1+json":
            fail("Refusing an attestation config descriptor with an unsupported mediaType.")
        descriptor_blob(config, files, referenced_blobs, "attestation config")
        layers = manifest.get("layers")
        if not isinstance(layers, list) or not layers:
            fail("Refusing an attestation manifest without layers.")
        for raw_layer in layers:
            layer = require_object(raw_layer, "attestation manifest")
            if layer.get("mediaType") != "application/vnd.in-toto+json":
                fail("Refusing an attestation layer descriptor with an unsupported mediaType.")
            descriptor_blob(layer, files, referenced_blobs, "attestation layer")
        attestations.append(reference_digest)

    def walk_index(index_data: bytes, depth: int) -> None:
        if depth > 3:
            fail("Refusing an OCI index nested beyond the supported depth.")
        index = require_object(load_json(index_data, "image index"), "image index")
        if index.get("schemaVersion") != 2:
            fail("Refusing an OCI index with an unsupported schemaVersion.")
        index_media_type = index.get("mediaType")
        if index_media_type not in (None, OCI_INDEX_MEDIA_TYPE):
            fail("Refusing an OCI index with an unsupported mediaType.")
        manifests = index.get("manifests")
        if not isinstance(manifests, list) or not manifests:
            fail("Refusing an archive that does not contain exactly one image.")
        for raw_item in manifests:
            item = require_object(raw_item, "image index")
            annotation_map = validate_annotations(
                item,
                sha,
                allowed_references,
                allowed_ghcr_sources,
            )
            digest = item.get("digest")
            if not isinstance(digest, str):
                fail("Refusing an OCI index descriptor without a digest.")
            if digest in visited:
                fail("Refusing an OCI index descriptor with a repeated digest.")
            visited.add(digest)
            media_type = item.get("mediaType")
            if not isinstance(media_type, str):
                fail("Refusing an OCI index descriptor without a mediaType.")
            _, blob_data = descriptor_blob(item, files, referenced_blobs, "index")
            if media_type == OCI_INDEX_MEDIA_TYPE:
                if (
                    "vnd.docker.reference.type" in annotation_map
                    or "config.digest" in annotation_map
                    or item.get("platform") not in (None, {})
                ):
                    fail("Refusing a nested OCI index descriptor with manifest-only metadata.")
                walk_index(blob_data, depth + 1)
                continue
            if media_type not in (OCI_MANIFEST_MEDIA_TYPE, DOCKER_MANIFEST_MEDIA_TYPE):
                fail("Refusing an OCI index descriptor with an unsupported mediaType.")
            platform = item.get("platform", {})
            platform_map = require_object(platform, "image index") if platform else {}
            reference_type = annotation_map.get("vnd.docker.reference.type")
            if reference_type == "attestation-manifest":
                if media_type != OCI_MANIFEST_MEDIA_TYPE:
                    fail("Refusing a non-OCI attestation manifest descriptor.")
                if "config.digest" in annotation_map or platform_map != {"architecture": "unknown", "os": "unknown"}:
                    fail("Refusing an attestation descriptor with invalid platform or config metadata.")
                reference_digest = annotation_map.get("vnd.docker.reference.digest")
                if reference_digest is None:
                    fail("Refusing a malformed attestation manifest.")
                validate_attestation(blob_data, reference_digest)
                continue
            if "vnd.docker.reference.digest" in annotation_map:
                fail("Refusing an unexpected image reference in the archive index.")
            # docker save may omit the runnable descriptor platform. The
            # config blob below remains authoritative and must be linux/amd64.
            if platform_map not in ({}, {"architecture": "amd64", "os": "linux"}):
                fail("Refusing an image that is not linux/amd64.")
            manifest = require_object(load_json(blob_data, "image manifest"), "image manifest")
            if manifest.get("schemaVersion") != 2:
                fail("Refusing an image manifest with an unsupported schemaVersion.")
            manifest_media_type = manifest.get("mediaType")
            if media_type == OCI_MANIFEST_MEDIA_TYPE:
                if manifest_media_type not in (None, OCI_MANIFEST_MEDIA_TYPE):
                    fail("Refusing an OCI image manifest with an inconsistent mediaType.")
                expected_config_media_type = OCI_CONFIG_MEDIA_TYPE
                expected_layer_media_types = OCI_LAYER_MEDIA_TYPES
            else:
                if manifest_media_type != DOCKER_MANIFEST_MEDIA_TYPE:
                    fail("Refusing a Docker v2 image manifest with an inconsistent mediaType.")
                expected_config_media_type = DOCKER_CONFIG_MEDIA_TYPE
                expected_layer_media_types = DOCKER_LAYER_MEDIA_TYPES
            config = require_object(manifest.get("config"), "image manifest")
            if config.get("mediaType") != expected_config_media_type:
                fail("Refusing an image config descriptor with an inconsistent mediaType.")
            digest_value = config.get("digest")
            config_size = config.get("size")
            if digest_value != config_digest or type(config_size) is not int:
                fail("Refusing an archive with an inconsistent image configuration digest.")
            annotated_config = annotation_map.get("config.digest")
            if annotated_config is not None and annotated_config != digest_value:
                fail("Refusing an archive with an inconsistent image configuration digest.")
            config_path_legacy = f"{config_digest.split(':', 1)[1]}.json"
            config_path_blob = f"blobs/sha256/{config_digest.split(':', 1)[1]}"
            config_file = files.get(config_path_blob) or files.get(config_path_legacy)
            if config_file is None or config_file["size"] != config_size:
                fail("Refusing an archive with an inconsistent image configuration digest.")
            descriptor_blob(config, files, referenced_blobs, "image config")
            oci_layers = manifest.get("layers")
            if not isinstance(oci_layers, list) or len(oci_layers) != len(manifest_layers):
                fail("Refusing an archive with inconsistent layer descriptors.")
            for raw_layer, manifest_layer in zip(oci_layers, manifest_layers, strict=True):
                layer = require_object(raw_layer, "image manifest")
                if layer.get("mediaType") not in expected_layer_media_types:
                    fail("Refusing an archive with inconsistent layer descriptors.")
                layer_digest = layer.get("digest")
                if not isinstance(layer_digest, str) or manifest_layer != f"blobs/sha256/{layer_digest.split(':', 1)[-1]}":
                    fail("Refusing an archive with inconsistent layer descriptors.")
                descriptor_blob(layer, files, referenced_blobs, "image layer", require_data=False)
            runnable.append(digest_value)
            runnable_descriptors.add(digest)

    walk_index(data, 0)
    if runnable != [config_digest]:
        fail("Refusing an archive that does not contain exactly one image.")
    if any(reference not in runnable_descriptors for reference in attestations):
        fail("Refusing an attestation that is not linked to the runnable image.")
    return referenced_blobs


def validate_members(
    archive: str,
    sha: str,
    expected_config_digest: str | None,
    max_compressed: int,
    max_uncompressed: int,
    max_retained: int,
    allowed_references: frozenset[str],
    allowed_ghcr_sources: frozenset[str],
) -> str:
    if max_compressed < 1 or max_uncompressed < 1 or max_retained < 1:
        fail("Refusing an archive outside the size bound.")
    fd = open_nofollow(archive)
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode):
            fail("Refusing a non-regular archive.")
        if st.st_nlink != 1:
            fail("Refusing a hardlinked archive.")
        if st.st_size < 1 or st.st_size > max_compressed:
            fail("Refusing an archive outside the size bound.")
        raw = os.fdopen(fd, "rb")
        fd = -1
        magic = raw.read(2)
        if magic != b"\x1f\x8b":
            fail("Archive is not a readable gzip file.")
        raw.seek(0)
        validate_single_gzip_member(raw, max_uncompressed)
        try:
            gz = gzip.GzipFile(fileobj=raw)
        except OSError:
            fail("Refusing an incomplete gzip stream.")
        bounded = BoundedReader(gz, max_uncompressed)
        budget = ValidationBudget(max_uncompressed, max_retained)
        files: dict[str, dict] = {}
        directories: set[str] = set()
        try:
            tar = tarfile.open(fileobj=bounded, mode="r|")
        except tarfile.TarError:
            fail("Refusing a malformed image archive.")
        count = 0
        try:
            while True:
                try:
                    member = tar.next()
                except tarfile.TarError:
                    fail("Refusing a malformed image archive.")
                if member is None:
                    break
                count += 1
                if count > MAX_MEMBERS:
                    fail("Refusing an archive outside the size bound.")
                if member.issym() or member.islnk() or member.isdev() or member.isfifo() or member.ischr() or member.isblk():
                    fail("Refusing an unsafe archive entry.")
                if getattr(member, "sparse", None):
                    fail("Refusing an unsafe archive entry.")
                name = normalize_name(member.name)
                if name == "":
                    if member.isdir():
                        continue
                    fail("Refusing an unsafe archive entry.")
                if name in files or name in directories:
                    fail("Refusing an unsafe archive entry.")
                if member.isdir():
                    directories.add(name)
                    continue
                if not member.isreg():
                    fail("Refusing an unsafe archive entry.")
                if member.size < 0 or member.size > max_uncompressed:
                    fail("Refusing an archive outside the size bound.")
                digest, gunzip_digest, data = read_member(tar, member, name, budget)
                files[name] = {
                    "size": member.size,
                    "sha256": digest,
                    "gunzip_sha256": gunzip_digest,
                    "data": data,
                }
        finally:
            tar.close()
        try:
            while trailing := gz.read(READ_CHUNK):
                if any(trailing):
                    fail("Refusing a gzip archive with trailing data.")
        except (EOFError, OSError):
            fail("Refusing an incomplete gzip stream.")
    finally:
        if fd >= 0:
            os.close(fd)

    manifest_file = files.get("manifest.json")
    if manifest_file is None or manifest_file["data"] is None:
        fail("Refusing an archive without a retained manifest.json file.")
    manifest = load_json(manifest_file["data"], "image manifest")
    if not isinstance(manifest, list) or len(manifest) != 1:
        fail("Refusing an archive that does not contain exactly one image.")
    item = require_object(manifest[0], "image manifest")
    if item.get("Parent"):
        fail("Refusing an archive that names a parent image.")
    expected_tag = f"son-yorum:sha-{sha}"
    if item.get("RepoTags") != [expected_tag]:
        fail("Refusing an archive that does not contain exactly the expected image tag.")
    config_path = item.get("Config")
    layers = item.get("Layers")
    if not isinstance(config_path, str) or not isinstance(layers, list) or not layers:
        fail("Refusing a manifest.json entry without a config path and non-empty layer list.")
    config_path = normalize_name(config_path)
    if not (CONFIG_FILE.fullmatch(config_path) or BLOB.fullmatch(config_path)):
        fail("Refusing an unsafe archive entry.")
    normalized_layers: list[str] = []
    for layer in layers:
        if not isinstance(layer, str):
            fail("Refusing a manifest.json entry with a non-string layer path.")
        layer_path = normalize_name(layer)
        if not (LEGACY_LAYER.fullmatch(layer_path) or BLOB.fullmatch(layer_path)):
            fail("Refusing an unsafe archive entry.")
        if layer_path not in files:
            fail("Refusing a manifest.json entry that references a missing layer.")
        normalized_layers.append(layer_path)
    validate_sources(item.get("LayerSources"))
    config_file = files.get(config_path)
    if config_file is None or config_file["data"] is None:
        fail("Refusing a manifest.json entry that references a missing config.")
    config_name = config_path.removesuffix(".json") if config_path.endswith(".json") else config_path.rsplit("/", 1)[-1]
    config_digest = f"sha256:{config_name}"
    if expected_config_digest is not None and config_digest != expected_config_digest:
        fail("Refusing an archive with an inconsistent image configuration digest.")
    validate_config(config_file["data"], config_digest, normalized_layers, files)

    known_ids = {config_name}
    for layer_path in normalized_layers:
        known_ids.add(files[layer_path]["sha256"])
        head = layer_path.split("/", 1)[0]
        if HEX64.fullmatch(head):
            known_ids.add(head)
        blob_name = layer_path.rsplit("/", 1)[-1]
        if HEX64.fullmatch(blob_name):
            known_ids.add(blob_name)

    allowed = set(METADATA_FILES)
    allowed.add(config_path)
    allowed.update(parent_dirs(config_path))
    for layer_path in normalized_layers:
        allowed.add(layer_path)
        allowed.update(parent_dirs(layer_path))
        if layer_path.endswith("/layer.tar"):
            directory = layer_path[: -len("/layer.tar")]
            allowed.add(f"{directory}/VERSION")
            allowed.add(f"{directory}/json")
    uses_blobs = config_path.startswith("blobs/") or any(path.startswith("blobs/") for path in normalized_layers)
    if uses_blobs:
        for name in list(files) + list(directories):
            if BLOB.fullmatch(name) or name in ("blobs", "blobs/sha256"):
                allowed.add(name)

    for name in files:
        if name not in allowed:
            fail("Refusing an unsafe archive entry.")
    for name in directories:
        if name not in allowed:
            fail("Refusing an unsafe archive entry.")

    if "repositories" in files:
        repo = files["repositories"]
        if repo["data"] is None:
            fail("Refusing a malformed repositories file.")
        validate_repositories(repo["data"], sha, known_ids)
    if "oci-layout" in files:
        layout_file = files["oci-layout"]
        if layout_file["data"] is None:
            fail("Refusing an OCI layout without retained oci-layout metadata.")
        layout = require_object(load_json(layout_file["data"], "OCI layout"), "OCI layout")
        if layout != {"imageLayoutVersion": "1.0.0"}:
            fail("Refusing an OCI layout with an unsupported imageLayoutVersion.")
    referenced_blobs = {path for path in (config_path, *normalized_layers) if path.startswith("blobs/")}
    if "index.json" in files:
        index_file = files["index.json"]
        if index_file["data"] is None:
            fail("Refusing an OCI layout without retained index.json metadata.")
        referenced_blobs.update(
            validate_index(
                index_file["data"],
                sha,
                config_digest,
                normalized_layers,
                files,
                allowed_references,
                allowed_ghcr_sources,
            )
        )
    if uses_blobs:
        actual_blobs = {name for name in files if BLOB.fullmatch(name)}
        missing_blobs = referenced_blobs - actual_blobs
        if missing_blobs:
            fail("Refusing unreferenced or inconsistent OCI blobs.")
        validate_legacy_blob_sidecars(actual_blobs - referenced_blobs, files)
    for layer_path in normalized_layers:
        if not layer_path.endswith("/layer.tar"):
            continue
        directory = layer_path[: -len("/layer.tar")]
        version_name = f"{directory}/VERSION"
        if version_name in files:
            version = files[version_name]["data"]
            if version not in (b"1.0", b"1.0\n"):
                fail("Refusing a legacy layer with an unsupported VERSION value.")
        legacy_json = f"{directory}/json"
        if legacy_json in files and files[legacy_json]["data"] is not None:
            require_object(load_json(files[legacy_json]["data"], "image manifest"), "image manifest")
    return config_digest


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate a Son Yorum docker save archive.")
    parser.add_argument("--archive", required=True)
    parser.add_argument("--sha", required=True)
    identity = parser.add_mutually_exclusive_group()
    identity.add_argument("--config-digest")
    identity.add_argument("--image-id", dest="legacy_image_id")
    parser.add_argument("--print-config-digest", action="store_true")
    parser.add_argument(
        "--allowed-image-reference",
        action="append",
        default=[],
        help="Exact protected GHCR reference allowed in Docker 29 archive annotations.",
    )
    parser.add_argument("--max-compressed", required=True, type=int)
    parser.add_argument("--max-uncompressed", required=True, type=int)
    parser.add_argument(
        "--max-retained-metadata",
        type=int,
        default=DEFAULT_RETAINED_METADATA,
        help="Cumulative retained metadata byte budget (default 16 MiB).",
    )
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    if SHA40.fullmatch(args.sha) is None:
        print("Refusing a commit SHA that is not 40 lowercase hex characters.", file=sys.stderr)
        return 1
    expected_config_digest = args.config_digest or args.legacy_image_id
    if expected_config_digest is None and not args.print_config_digest:
        print("Refusing to validate an archive without an expected or requested config digest.", file=sys.stderr)
        return 1
    if expected_config_digest is not None and DIGEST.fullmatch(expected_config_digest) is None:
        print("Refusing a config digest that is not sha256 and 64 lowercase hex characters.", file=sys.stderr)
        return 1
    allowed_references: set[str] = set()
    allowed_ghcr_sources: set[str] = set()
    for reference in args.allowed_image_reference:
        match = GHCR_REFERENCE.fullmatch(reference)
        if match is None or match.group(2) == "latest" or ".." in match.group(2):
            print("Refusing an allowed image reference that is not a protected GHCR tag.", file=sys.stderr)
            return 1
        allowed_references.add(reference)
        allowed_ghcr_sources.add(match.group(1))
    try:
        config_digest = validate_members(
            args.archive,
            args.sha,
            expected_config_digest,
            args.max_compressed,
            args.max_uncompressed,
            args.max_retained_metadata,
            frozenset(allowed_references),
            frozenset(allowed_ghcr_sources),
        )
    except ArchiveRejected as exc:
        print(str(exc), file=sys.stderr)
        return 1
    except OSError as exc:
        message = exc.strerror or str(exc)
        if "CRC" in message or "truncated" in message.lower() or "end of stream" in message.lower():
            print("Refusing an incomplete gzip stream.", file=sys.stderr)
            return 1
        print(f"Could not read the archive: {message}.", file=sys.stderr)
        return 1
    except EOFError:
        print("Refusing an incomplete gzip stream.", file=sys.stderr)
        return 1
    if args.print_config_digest:
        print(config_digest)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
