#!/usr/bin/env python3
"""File-descriptor intake for the production staging directory.

Opens the staging directory and the named archive without following symlinks.
Copies from the opened descriptor into root-controlled storage. Does not read
checksum or metadata files; those bytes are not needed once the caller has
validated the archive checksum argument.
"""

from __future__ import annotations

import argparse
import errno
import hashlib
import os
import re
import stat
import sys
import tempfile
import time

ARCHIVE_NAME = re.compile(r"^son-yorum-[0-9a-f]{40}\.tar\.gz$")
CHECKSUM_NAME = re.compile(r"^son-yorum-[0-9a-f]{40}\.tar\.gz\.sha256$")
SHA40 = re.compile(r"^[0-9a-f]{40}$")
IMAGE_ID = re.compile(r"^sha256:[0-9a-f]{64}$")
META_NAME = "release-meta.json"
MAX_DIRECTORY_ENTRIES = 10000
MAX_SWEEP_UNLINKS = 200


class IntakeRejected(Exception):
    pass


def fail(message: str) -> None:
    raise IntakeRejected(message)


def nofollow() -> int:
    flag = getattr(os, "O_NOFOLLOW", None)
    if flag is None:
        fail("This host cannot open files without following symlinks.")
    return flag


def cloexec() -> int:
    return getattr(os, "O_CLOEXEC", 0)


def nonblock() -> int:
    flag = getattr(os, "O_NONBLOCK", None)
    if flag is None:
        fail("This host cannot open staging files without blocking.")
    return flag


def open_directory(path: str) -> int:
    try:
        return os.open(path, os.O_RDONLY | os.O_DIRECTORY | nofollow() | cloexec())
    except OSError as exc:
        if exc.errno in (errno.ELOOP, errno.ENOTDIR, errno.EPERM):
            fail("Refusing a symlink in the staging directory.")
        if exc.errno == errno.ENOENT:
            fail("Archive is missing.")
        raise


def require_mode_700(st: os.stat_result, label: str) -> None:
    if not stat.S_ISDIR(st.st_mode) or stat.S_IMODE(st.st_mode) != 0o700:
        fail(f"{label} must be mode 700.")


def proc_dir(dir_fd: int) -> str:
    proc = f"/proc/self/fd/{dir_fd}"
    if not os.path.isdir(proc):
        fail("This host requires /proc/self/fd for directory intake.")
    return proc


def list_names(dir_fd: int) -> list[str]:
    names: list[str] = []
    with os.scandir(proc_dir(dir_fd)) as scan:
        for entry in scan:
            names.append(entry.name)
            if len(names) > MAX_DIRECTORY_ENTRIES:
                fail("Refusing a staging directory with too many entries.")
    return names


def artifact_name(name: str) -> bool:
    return bool(ARCHIVE_NAME.fullmatch(name) or CHECKSUM_NAME.fullmatch(name) or name == META_NAME)


def copy_archive(staging: str, name: str, dest: str, max_bytes: int) -> None:
    if ARCHIVE_NAME.fullmatch(name) is None:
        fail("Refusing a staging name.")
    if max_bytes < 1:
        fail("Refusing an archive outside the size bound.")
    parent = open_directory(staging)
    out_fd = -1
    dest_parent = -1
    src = -1
    try:
        st_dir = os.fstat(parent)
        require_mode_700(st_dir, "Staging directory")
        if os.geteuid() == 0 and st_dir.st_uid == 0 and os.environ.get("SON_YORUM_ENTRY_TEST") != "1":
            fail("Staging directory must be owned by the deployment account.")
        try:
            # O_NONBLOCK avoids hanging on FIFO/special files before fstat.
            src = os.open(
                name,
                os.O_RDONLY | nofollow() | cloexec() | nonblock(),
                dir_fd=parent,
            )
        except OSError as exc:
            if exc.errno in (errno.ELOOP, errno.EPERM):
                fail("Refusing a symlink in the staging directory.")
            if exc.errno == errno.ENOENT:
                fail("Archive is missing.")
            if exc.errno in (errno.ENXIO, errno.EAGAIN, getattr(errno, "EWOULDBLOCK", errno.EAGAIN)):
                fail("Refusing a staging file that is not a regular file.")
            raise
        st = os.fstat(src)
        if not stat.S_ISREG(st.st_mode):
            fail("Refusing a staging file that is not a regular file.")
        if st.st_nlink != 1:
            fail("Refusing a hardlinked staging file.")
        if st.st_uid != st_dir.st_uid or st.st_gid != st_dir.st_gid:
            fail("Refusing a staging file with unexpected ownership.")
        if st.st_size < 1 or st.st_size > max_bytes:
            fail("Refusing an archive outside the size bound.")
        dest_parent_path = os.path.dirname(dest)
        dest_name = os.path.basename(dest)
        if not dest_name or dest_name in (".", "..") or "/" in dest_name or "\\" in dest_name:
            fail("Refusing an intake destination.")
        dest_parent = open_directory(dest_parent_path)
        try:
            out_fd = os.open(
                dest_name,
                os.O_WRONLY | os.O_CREAT | os.O_EXCL | nofollow() | cloexec(),
                0o600,
                dir_fd=dest_parent,
            )
        except OSError as exc:
            if exc.errno in (errno.ELOOP, errno.EEXIST):
                fail("Refusing an intake destination.")
            raise
        hasher = hashlib.sha256()
        remaining = st.st_size
        copied = 0
        try:
            while True:
                chunk = os.read(src, 1024 * 1024)
                if not chunk:
                    break
                if len(chunk) > remaining or copied + len(chunk) > max_bytes:
                    fail("Staging file changed during copy.")
                remaining -= len(chunk)
                copied += len(chunk)
                hasher.update(chunk)
                view = memoryview(chunk)
                while view:
                    written = os.write(out_fd, view)
                    view = view[written:]
            if copied != st.st_size or remaining != 0:
                fail("Staging file changed during copy.")
            st_after = os.fstat(src)
            if (
                st_after.st_dev != st.st_dev
                or st_after.st_ino != st.st_ino
                or st_after.st_uid != st.st_uid
                or st_after.st_gid != st.st_gid
                or st_after.st_nlink != 1
                or st_after.st_size != st.st_size
            ):
                fail("Staging file changed during copy.")
            os.fsync(out_fd)
        except IntakeRejected:
            os.close(out_fd)
            out_fd = -1
            try:
                os.unlink(dest_name, dir_fd=dest_parent)
            except OSError:
                pass
            raise
        print(f"sha256={hasher.hexdigest()}")
        print(f"bytes={copied}")
        print(f"device={st.st_dev}")
        print(f"inode={st.st_ino}")
        print(f"mtime_ns={st.st_mtime_ns}")
    finally:
        if out_fd >= 0:
            os.close(out_fd)
        if src >= 0:
            os.close(src)
        if dest_parent >= 0:
            os.close(dest_parent)
        os.close(parent)


def prepare_work(intake: str) -> None:
    directory = open_directory(intake)
    try:
        st = os.fstat(directory)
        if not stat.S_ISDIR(st.st_mode):
            fail("Refusing a symlinked intake directory.")
        if stat.S_IMODE(st.st_mode) & 0o077:
            fail("Intake directory must be mode 700.")
        if os.geteuid() == 0 and st.st_uid != 0 and os.environ.get("SON_YORUM_ENTRY_TEST") != "1":
            fail("Intake directory must be owned by root.")
        created = tempfile.mkdtemp(prefix="work.", dir=proc_dir(directory))
        os.chmod(created, 0o700)
        stable = os.path.realpath(created)
        intake_real = os.path.realpath(proc_dir(directory))
        if not stable.startswith(intake_real + os.sep):
            fail("Refusing an intake directory outside the trusted parent.")
        print(stable)
    finally:
        os.close(directory)


def unlink_match(staging: str, name: str, device: int, inode: int) -> None:
    if not artifact_name(name):
        fail("Refusing a staging name.")
    parent = open_directory(staging)
    try:
        try:
            st = os.stat(name, dir_fd=parent, follow_symlinks=False)
        except FileNotFoundError:
            return
        if stat.S_ISLNK(st.st_mode) or not stat.S_ISREG(st.st_mode):
            return
        if st.st_dev == device and st.st_ino == inode:
            os.unlink(name, dir_fd=parent)
    finally:
        os.close(parent)


def unlink_name(staging: str, name: str, not_newer_than_ns: int | None) -> None:
    if not artifact_name(name):
        fail("Refusing a staging name.")
    parent = open_directory(staging)
    try:
        try:
            st = os.stat(name, dir_fd=parent, follow_symlinks=False)
        except FileNotFoundError:
            return
        if stat.S_ISDIR(st.st_mode):
            return
        if stat.S_ISLNK(st.st_mode):
            os.unlink(name, dir_fd=parent)
            return
        if not stat.S_ISREG(st.st_mode):
            return
        if not_newer_than_ns is not None and st.st_mtime_ns > not_newer_than_ns + 1_000_000_000:
            return
        os.unlink(name, dir_fd=parent)
    finally:
        os.close(parent)


def sweep(staging: str, max_age_days: int, protect: list[str]) -> None:
    if max_age_days < 1 or max_age_days > 30:
        fail("Refusing a retention window outside the allowed bound.")
    parent = open_directory(staging)
    removed = 0
    try:
        cutoff = time.time() - (max_age_days * 86400)
        protected = set(protect)
        for name in list_names(parent):
            if not artifact_name(name):
                continue
            try:
                st = os.stat(name, dir_fd=parent, follow_symlinks=False)
            except FileNotFoundError:
                continue
            if stat.S_ISDIR(st.st_mode):
                continue
            remove = False
            if stat.S_ISLNK(st.st_mode):
                remove = True
            elif stat.S_ISREG(st.st_mode) and name not in protected and st.st_mtime < cutoff:
                remove = True
            if not remove:
                continue
            if removed >= MAX_SWEEP_UNLINKS:
                print("Staging cleanup stopped at the unlink bound.", file=sys.stderr)
                return
            os.unlink(name, dir_fd=parent)
            removed += 1
    finally:
        os.close(parent)


def read_identity(parent: int, sha: str) -> str | None:
    try:
        fd = os.open(sha, os.O_RDONLY | nofollow() | cloexec(), dir_fd=parent)
    except FileNotFoundError:
        return None
    except OSError as exc:
        if exc.errno in (errno.ELOOP, errno.EPERM):
            fail("Refusing a symlinked image id record.")
        raise
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or st.st_size > 80:
            fail("Refusing a symlinked image id record.")
        data = os.read(fd, 80)
    finally:
        os.close(fd)
    recorded = data.decode("ascii", "replace").strip()
    if IMAGE_ID.fullmatch(recorded) is None:
        fail("Refusing to replace an existing image id for this commit.")
    return recorded


def persist_identity(state_dir: str, sha: str, image_id: str) -> None:
    if SHA40.fullmatch(sha) is None:
        fail("Refusing a commit SHA that is not 40 lowercase hex characters.")
    if IMAGE_ID.fullmatch(image_id) is None:
        fail("Refusing an image id that is not sha256 and 64 lowercase hex characters.")
    id_dir = os.path.join(state_dir, "image-ids")
    os.makedirs(id_dir, mode=0o700, exist_ok=True)
    parent = open_directory(id_dir)
    try:
        st_dir = os.fstat(parent)
        if stat.S_IMODE(st_dir.st_mode) & 0o077:
            fail("Image identity directory must be mode 700.")
        recorded = read_identity(parent, sha)
        if recorded is not None:
            if recorded != image_id:
                fail("Refusing to replace an existing image id for this commit.")
            return
        tmp_name = f".{sha}.{os.getpid()}.tmp"
        out = os.open(
            tmp_name,
            os.O_WRONLY | os.O_CREAT | os.O_EXCL | nofollow() | cloexec(),
            0o600,
            dir_fd=parent,
        )
        try:
            payload = (image_id + "\n").encode("ascii")
            os.write(out, payload)
            os.fsync(out)
        finally:
            os.close(out)
        try:
            os.link(tmp_name, sha, src_dir_fd=parent, dst_dir_fd=parent, follow_symlinks=False)
        except FileExistsError:
            os.unlink(tmp_name, dir_fd=parent)
            recorded = read_identity(parent, sha)
            if recorded != image_id:
                fail("Refusing to replace an existing image id for this commit.")
            return
        os.unlink(tmp_name, dir_fd=parent)
        os.fsync(parent)
    finally:
        os.close(parent)


def persist_config_identity(
    state_dir: str, sha: str, config_digest: str, verified_legacy_image_id: str | None
) -> None:
    if SHA40.fullmatch(sha) is None:
        fail("Refusing a commit SHA that is not 40 lowercase hex characters.")
    if IMAGE_ID.fullmatch(config_digest) is None:
        fail("Refusing an image identity that is not sha256 and 64 lowercase hex characters.")
    if verified_legacy_image_id is not None and IMAGE_ID.fullmatch(verified_legacy_image_id) is None:
        fail("Refusing an image identity that is not sha256 and 64 lowercase hex characters.")

    legacy_dir = os.path.join(state_dir, "image-ids")
    if os.path.exists(legacy_dir):
        legacy_parent = open_directory(legacy_dir)
        try:
            legacy = read_identity(legacy_parent, sha)
        finally:
            os.close(legacy_parent)
        independently_linked = {config_digest}
        if verified_legacy_image_id is not None:
            independently_linked.add(verified_legacy_image_id)
        if legacy is not None and legacy not in independently_linked:
            fail("Refusing to replace an existing image id for this commit.")

    digest_dir = os.path.join(state_dir, "config-digests")
    os.makedirs(digest_dir, mode=0o700, exist_ok=True)
    parent = open_directory(digest_dir)
    try:
        st_dir = os.fstat(parent)
        if stat.S_IMODE(st_dir.st_mode) & 0o077:
            fail("Config identity directory must be mode 700.")
        recorded = read_identity(parent, sha)
        if recorded is not None:
            if recorded != config_digest:
                fail("Refusing to replace an existing config digest for this commit.")
            return
        tmp_name = f".{sha}.{os.getpid()}.tmp"
        out = os.open(
            tmp_name,
            os.O_WRONLY | os.O_CREAT | os.O_EXCL | nofollow() | cloexec(),
            0o600,
            dir_fd=parent,
        )
        try:
            os.write(out, (config_digest + "\n").encode("ascii"))
            os.fsync(out)
        finally:
            os.close(out)
        try:
            os.link(tmp_name, sha, src_dir_fd=parent, dst_dir_fd=parent, follow_symlinks=False)
        except FileExistsError:
            os.unlink(tmp_name, dir_fd=parent)
            if read_identity(parent, sha) != config_digest:
                fail("Refusing to replace an existing config digest for this commit.")
            return
        os.unlink(tmp_name, dir_fd=parent)
        os.fsync(parent)
    finally:
        os.close(parent)


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Stage one Son Yorum archive safely.")
    sub = parser.add_subparsers(dest="command", required=True)

    copy = sub.add_parser("copy")
    copy.add_argument("--staging", required=True)
    copy.add_argument("--name", required=True)
    copy.add_argument("--dest", required=True)
    copy.add_argument("--max-bytes", required=True, type=int)

    work = sub.add_parser("prepare-work")
    work.add_argument("--intake", required=True)

    matched = sub.add_parser("unlink-match")
    matched.add_argument("--staging", required=True)
    matched.add_argument("--name", required=True)
    matched.add_argument("--device", required=True, type=int)
    matched.add_argument("--inode", required=True, type=int)

    named = sub.add_parser("unlink-name")
    named.add_argument("--staging", required=True)
    named.add_argument("--name", required=True)
    named.add_argument("--not-newer-than-ns", type=int)

    sweep_cmd = sub.add_parser("sweep")
    sweep_cmd.add_argument("--staging", required=True)
    sweep_cmd.add_argument("--max-age-days", required=True, type=int)
    sweep_cmd.add_argument("--protect-name", action="append", default=[])

    identity = sub.add_parser("persist-identity")
    identity.add_argument("--state-dir", required=True)
    identity.add_argument("--sha", required=True)
    identity.add_argument("--image-id", required=True)

    config_identity = sub.add_parser("persist-config-identity")
    config_identity.add_argument("--state-dir", required=True)
    config_identity.add_argument("--sha", required=True)
    config_identity.add_argument("--config-digest", required=True)
    config_identity.add_argument("--verified-legacy-image-id")
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    try:
        if args.command == "copy":
            copy_archive(args.staging, args.name, args.dest, args.max_bytes)
        elif args.command == "prepare-work":
            prepare_work(args.intake)
        elif args.command == "unlink-match":
            unlink_match(args.staging, args.name, args.device, args.inode)
        elif args.command == "unlink-name":
            unlink_name(args.staging, args.name, args.not_newer_than_ns)
        elif args.command == "sweep":
            sweep(args.staging, args.max_age_days, args.protect_name)
        elif args.command == "persist-identity":
            persist_identity(args.state_dir, args.sha, args.image_id)
        elif args.command == "persist-config-identity":
            persist_config_identity(
                args.state_dir, args.sha, args.config_digest, args.verified_legacy_image_id
            )
        else:
            fail("Refusing an unknown intake command.")
    except IntakeRejected as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
