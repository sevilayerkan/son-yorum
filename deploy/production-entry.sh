#!/usr/bin/env bash
# Restricted production entrypoint.
# Install as /usr/local/sbin/son-yorum-deploy (root:root, mode 755).
# Do not point sudo at this repository copy. The CI user cannot pass a path,
# a shell command, or a Docker argument. The archive checksum shows the bytes
# were not corrupted in transit. It does not prove who built the image.
set -euo pipefail
umask 077

self="$(readlink -f "$0" 2>/dev/null || printf '%s' "$0")"
if [[ "$self" == "/usr/local/sbin/son-yorum-deploy" ]]; then
  unset SON_YORUM_ENTRY_TEST SON_YORUM_TEST_ROOT SON_YORUM_ALLOW_LOCAL SKIP_NGINX_RELOAD
  unset LD_PRELOAD LD_LIBRARY_PATH PYTHONPATH BASH_ENV ENV
  export PATH="/usr/sbin:/usr/bin:/sbin:/bin"
  installed=1
else
  installed=0
fi

if [[ "$installed" != 1 && "${SON_YORUM_ENTRY_TEST:-}" != "1" ]]; then
  echo "Refusing to run the repository copy. Install it as /usr/local/sbin/son-yorum-deploy." >&2
  exit 1
fi

ARCHIVE_MAX_BYTES=1073741824

if [[ "$installed" == 1 ]]; then
  STAGING_DIR=/opt/staging/son-yorum
  STATE_DIR=/var/lib/son-yorum
  INTAKE_DIR=/var/lib/son-yorum/intake
  AUTH_FILE=/etc/son-yorum/deploy-authorization
  ENTRY_LIB=/opt/apps/son-yorum/deploy/lib.sh
  DEPLOY_SCRIPT=/opt/apps/son-yorum/deploy/deploy.sh
else
  if [[ -z "${SON_YORUM_TEST_ROOT:-}" || "$SON_YORUM_TEST_ROOT" != /* || "$SON_YORUM_TEST_ROOT" == "/" ]]; then
    echo "Test mode requires an absolute fixture root." >&2
    exit 1
  fi
  STAGING_DIR="${SON_YORUM_TEST_ROOT}/staging"
  STATE_DIR="${SON_YORUM_TEST_ROOT}/state"
  INTAKE_DIR="${SON_YORUM_TEST_ROOT}/intake"
  AUTH_FILE="${SON_YORUM_TEST_ROOT}/deploy-authorization"
  ENTRY_LIB="$(cd "$(dirname "$0")" && pwd)/lib.sh"
  DEPLOY_SCRIPT="${SON_YORUM_TEST_ROOT}/deploy.sh"
fi

require_test_path() {
  local path="$1"
  local real=""
  if [[ "$installed" == 1 ]]; then
    return 0
  fi
  if [[ -L "$path" ]]; then
    echo "Refusing a symlinked test path: ${path}" >&2
    exit 1
  fi
  real="$(readlink -f "$path")"
  case "${real}/" in
    "${SON_YORUM_TEST_ROOT}/"*) ;;
    *)
      echo "Refusing a test path outside the fixture: ${path}" >&2
      exit 1
      ;;
  esac
}

require_system_bin() {
  local name="$1"
  local path=""
  local real=""
  if [[ "$installed" == 1 ]]; then
    for path in "/usr/bin/${name}" "/bin/${name}"; do
      if [[ -x "$path" ]]; then
        real="$(readlink -f "$path")"
        case "$real" in
          /usr/bin/* | /bin/* | /usr/sbin/* | /sbin/*)
            printf '%s\n' "$path"
            return 0
            ;;
        esac
      fi
    done
    echo "Missing system executable: ${name}" >&2
    return 1
  fi
  command -v "$name"
}

assert_root_owned_executable() {
  local file="$1"
  local mode=""
  local owner=""
  if [[ -L "$file" || ! -f "$file" || ! -x "$file" ]]; then
    echo "Refusing to execute ${file}." >&2
    exit 1
  fi
  if [[ "$installed" != 1 ]]; then
    require_test_path "$file"
    return 0
  fi
  mode="$(stat -c '%a' "$file")"
  owner="$(stat -c '%u' "$file")"
  if [[ "$(id -u)" == 0 && "$owner" != 0 ]]; then
    echo "${file} must be owned by root." >&2
    exit 1
  fi
  if (( (8#$mode & 022) != 0 )); then
    echo "${file} must not be writable by group or others." >&2
    exit 1
  fi
}

assert_regular_lib() {
  local file="$1"
  if [[ -L "$file" || ! -f "$file" ]]; then
    echo "Refusing library ${file}." >&2
    exit 1
  fi
  if [[ "$installed" != 1 ]]; then
    return 0
  fi
  local mode=""
  local owner=""
  mode="$(stat -c '%a' "$file")"
  owner="$(stat -c '%u' "$file")"
  if [[ "$(id -u)" == 0 && "$owner" != 0 ]]; then
    echo "${file} must be owned by root." >&2
    exit 1
  fi
  if (( (8#$mode & 022) != 0 )); then
    echo "${file} must not be writable by group or others." >&2
    exit 1
  fi
}

if [[ "$#" -ne 3 ]]; then
  echo "Usage: son-yorum-deploy <40-hex-sha> <archive-sha256> <image-id>" >&2
  exit 1
fi

sha="$1"
checksum="$2"
image_id="$3"

assert_regular_lib "$ENTRY_LIB"
# The library path is fixed at install time and overridden under test.
# shellcheck disable=SC1090
source "$ENTRY_LIB"
assert_production_sha "$sha"
assert_sha256_hex "$checksum" "an archive checksum that is not 64 lowercase hex characters"
assert_docker_image_id "$image_id"

if [[ "$installed" == 1 ]]; then
  if [[ -L "$AUTH_FILE" || ! -f "$AUTH_FILE" ]]; then
    echo "Deploy authorization is not installed." >&2
    exit 1
  fi
else
  if [[ -L "$AUTH_FILE" || ! -f "$AUTH_FILE" ]]; then
    echo "Deploy authorization is not installed." >&2
    exit 1
  fi
  require_test_path "$AUTH_FILE"
fi
assert_trusted_admin_file "$AUTH_FILE" "deploy authorization"
auth_marker="$(tr -d '\r\n' <"$AUTH_FILE")"
if [[ "$auth_marker" != "installed" ]]; then
  echo "Deploy authorization is not installed." >&2
  exit 1
fi

if [[ "$installed" == 1 ]]; then
  DOCKER_BIN="$(require_system_bin docker)"
  GZIP_BIN="$(require_system_bin gzip)"
  SHA256_BIN="$(require_system_bin sha256sum)"
  assert_root_owned_executable "$DEPLOY_SCRIPT"
else
  DOCKER_BIN="${SON_YORUM_TEST_DOCKER:?}"
  require_test_path "$DOCKER_BIN"
  GZIP_BIN="$(require_system_bin gzip)"
  SHA256_BIN="$(require_system_bin sha256sum)"
  assert_root_owned_executable "$DEPLOY_SCRIPT"
fi

staging_real="$(cd "$STAGING_DIR" && pwd -P)"
if [[ "$installed" == 1 && "$staging_real" != "/opt/staging/son-yorum" ]]; then
  echo "Staging directory is not the fixed production path." >&2
  exit 1
fi

work=""
cleanup_intake() {
  local physical=""
  if [[ -z "${work}" || ! -e "$work" ]]; then
    return 0
  fi
  if [[ -L "$work" ]]; then
    echo "Refusing to remove a symlinked intake directory." >&2
    return 0
  fi
  physical="$(cd "$work" && pwd -P)"
  case "${physical}/" in
    "${INTAKE_DIR}/"*) rm -rf -- "$work" ;;
    *) echo "Refusing to remove ${work}." >&2 ;;
  esac
}
trap cleanup_intake EXIT

mkdir -p "$INTAKE_DIR"
chmod 700 "$INTAKE_DIR"
acquire_deploy_lock
work="$(mktemp -d "${INTAKE_DIR}/work.XXXXXX")"
chmod 700 "$work"

archive="${STAGING_DIR}/son-yorum-${sha}.tar.gz"
if [[ -L "$archive" ]]; then
  echo "Refusing a symlink in the staging directory." >&2
  exit 1
fi
if [[ ! -f "$archive" ]]; then
  echo "Archive is missing." >&2
  exit 1
fi
archive_dir="$(cd "$(dirname "$archive")" && pwd -P)"
if [[ "$archive_dir" != "$staging_real" ]]; then
  echo "Refusing a staging path outside the staging directory." >&2
  exit 1
fi
links="$(stat -c '%h' "$archive")"
if [[ "$links" != "1" ]]; then
  echo "Refusing a hardlinked staging file." >&2
  exit 1
fi
size="$(stat -c '%s' "$archive")"
if (( size < 1 || size > ARCHIVE_MAX_BYTES )); then
  echo "Refusing an archive outside the size bound." >&2
  exit 1
fi

inode_before="$(stat -c '%d:%i' "$archive")"
cp -P -- "$archive" "$work/archive.tar.gz"
inode_after="$(stat -c '%d:%i' "$archive")"
if [[ "$inode_before" != "$inode_after" ]]; then
  echo "Staging file changed during copy." >&2
  exit 1
fi
if [[ -L "$work/archive.tar.gz" || ! -f "$work/archive.tar.gz" ]]; then
  echo "Refusing a non-regular archive copy." >&2
  exit 1
fi
chmod 600 "$work/archive.tar.gz"

actual="$(${SHA256_BIN} "$work/archive.tar.gz" | awk 'NR==1 { print $1 }')"
if [[ "$actual" != "$checksum" ]]; then
  echo "Archive checksum does not match. The checksum only detects a corrupted transfer." >&2
  exit 1
fi
if ! "$GZIP_BIN" -t "$work/archive.tar.gz"; then
  echo "Archive is not a readable gzip file." >&2
  exit 1
fi

checksum_file="${STAGING_DIR}/son-yorum-${sha}.tar.gz.sha256"
if [[ -e "$checksum_file" ]]; then
  if [[ -L "$checksum_file" || ! -f "$checksum_file" ]]; then
    echo "Refusing a checksum file that is not a regular file." >&2
    exit 1
  fi
  listed="$(awk 'NR==1 { print $1 }' "$checksum_file")"
  if [[ "$listed" != "$checksum" ]]; then
    echo "Staging checksum file does not match the approved checksum." >&2
    exit 1
  fi
fi

id_record="${STATE_DIR}/image-ids/${sha}"
if [[ -L "$id_record" ]]; then
  echo "Refusing a symlinked image id record." >&2
  exit 1
fi
if [[ -f "$id_record" ]]; then
  recorded="$(tr -d '\r\n' <"$id_record")"
  if [[ "$recorded" != "$image_id" ]]; then
    echo "Refusing to replace an existing image id for this commit." >&2
    exit 1
  fi
fi

tag="son-yorum:sha-${sha}"
snapshot="${work}/tags"
: >"$snapshot"
record_tag() {
  local name="$1"
  local current=""
  if [[ ! "$name" =~ ^son-yorum:sha-[0-9a-f]{40}$ ]]; then
    return 0
  fi
  if grep -q "^${name} " "$snapshot"; then
    return 0
  fi
  if current="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$name" 2>/dev/null)"; then
    printf '%s %s\n' "$name" "$current" >>"$snapshot"
  fi
}
record_tag "$tag"
if [[ -f "$STATE_DIR/release-state" && ! -L "$STATE_DIR/release-state" ]]; then
  while IFS= read -r line || [[ -n "$line" ]]; do
    if [[ "$line" =~ ^(current_image|previous_image)=(son-yorum:sha-[0-9a-f]{40})$ ]]; then
      record_tag "${BASH_REMATCH[2]}"
    fi
  done <"$STATE_DIR/release-state"
fi

restore_protected_tags() {
  local name=""
  local old_id=""
  local current=""
  if [[ ! -f "$snapshot" ]]; then
    return 0
  fi
  while read -r name old_id; do
    [[ -n "$name" && -n "$old_id" ]] || continue
    current="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$name" 2>/dev/null || true)"
    if [[ "$current" != "$old_id" ]]; then
      "$DOCKER_BIN" tag "$old_id" "$name" >/dev/null 2>&1 || true
    fi
  done <"$snapshot"
}

if ! "$GZIP_BIN" -dc -- "$work/archive.tar.gz" | "$DOCKER_BIN" load >"$work/load.txt"; then
  echo "docker load failed." >&2
  exit 1
fi
load_lines=0
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ -z "$line" ]] && continue
  load_lines=$((load_lines + 1))
  if [[ "$line" != "Loaded image: ${tag}" ]]; then
    echo "Refusing unexpected docker load output." >&2
    restore_protected_tags
    exit 1
  fi
done <"$work/load.txt"
if (( load_lines != 1 )); then
  echo "Refusing unexpected docker load output." >&2
  restore_protected_tags
  exit 1
fi

loaded_id="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$tag")"
loaded_arch="$("$DOCKER_BIN" image inspect --format '{{.Architecture}}' "$tag")"
loaded_os="$("$DOCKER_BIN" image inspect --format '{{.Os}}' "$tag")"
loaded_tags="$("$DOCKER_BIN" image inspect --format '{{json .RepoTags}}' "$tag")"
if [[ "$loaded_id" != "$image_id" ]]; then
  echo "Image id does not match the loaded image." >&2
  restore_protected_tags
  exit 1
fi
if [[ "$loaded_arch" != "amd64" || "$loaded_os" != "linux" ]]; then
  echo "Refusing an image that is not linux/amd64." >&2
  restore_protected_tags
  exit 1
fi
case "$loaded_tags" in
  *"\"${tag}\""*) ;;
  *)
    echo "Loaded image does not have the expected tag." >&2
    restore_protected_tags
    exit 1
    ;;
esac

while read -r recorded_name recorded_old; do
  [[ -n "$recorded_name" && -n "$recorded_old" ]] || continue
  recorded_now="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$recorded_name" 2>/dev/null || true)"
  if [[ "$recorded_name" != "$tag" && "$recorded_now" != "$recorded_old" ]]; then
    echo "docker load moved an existing release tag." >&2
    restore_protected_tags
    exit 1
  fi
done <"$snapshot"

cid="$("$DOCKER_BIN" create --pull never "$tag")"
if ! "$DOCKER_BIN" cp "${cid}:/app/RELEASE" "$work/RELEASE"; then
  "$DOCKER_BIN" rm "$cid" >/dev/null 2>&1 || true
  echo "Could not read /app/RELEASE." >&2
  exit 1
fi
"$DOCKER_BIN" rm "$cid" >/dev/null 2>&1 || true
release_text="$(tr -d '\r' <"$work/RELEASE")"
release_text="${release_text%$'\n'}"
if [[ "$release_text" != "$sha" || "$release_text" == *$'\n'* ]]; then
  echo "Image /app/RELEASE does not match the commit SHA." >&2
  exit 1
fi

if [[ "$installed" == 1 ]]; then
  /usr/bin/env -i \
    PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
    SON_YORUM_DEPLOY_LOCK_HELD=1 \
    DEPLOY_MODE=offline \
    /opt/apps/son-yorum/deploy/deploy.sh "$tag"
else
  /usr/bin/env -i \
    PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
    SON_YORUM_DEPLOY_LOCK_HELD=1 \
    DEPLOY_MODE=offline \
    "$DEPLOY_SCRIPT" "$tag"
fi

mkdir -p "${STATE_DIR}/image-ids"
chmod 700 "${STATE_DIR}/image-ids"
if [[ -f "$id_record" ]]; then
  recorded="$(tr -d '\r\n' <"$id_record")"
  if [[ "$recorded" != "$image_id" ]]; then
    echo "Refusing to replace an existing image id for this commit." >&2
    exit 1
  fi
else
  id_tmp="$(mktemp "${STATE_DIR}/image-ids/.${sha}.XXXXXX")"
  printf '%s\n' "$image_id" >"$id_tmp"
  chmod 600 "$id_tmp"
  mv -f "$id_tmp" "$id_record"
fi

echo "Loaded ${tag} and deployed it offline." >&2
