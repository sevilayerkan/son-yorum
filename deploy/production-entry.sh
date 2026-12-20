#!/usr/bin/env bash
# Restricted production entrypoint.
# Install as /usr/local/sbin/son-yorum-deploy (root:root, mode 755).
# Do not point sudo at this repository copy. The CI user cannot pass a path,
# a shell command, or a Docker argument. The archive checksum shows the bytes
# were not corrupted in transit. It does not prove who built the image.
set -euo pipefail
umask 077

deploy_result="rejected"
sha=""
checksum=""
config_digest=""
reported_runner_local_id=""
work=""
archive_device=""
archive_inode=""
archive_mtime_ns=""
PYTHON_BIN=""
INTAKE_PY=""
VALIDATE_PY=""
DOCKER_BIN=""
tag=""
snapshot=""

cleanup_intake() {
  local physical=""
  local sidecar_bound=""
  if [[ -n "${archive_device}" && -n "${archive_inode}" && -n "${INTAKE_PY}" && -n "${PYTHON_BIN}" && -n "${sha}" ]]; then
    "$PYTHON_BIN" "$INTAKE_PY" unlink-match \
      --staging "$STAGING_DIR" \
      --name "son-yorum-${sha}.tar.gz" \
      --device "$archive_device" \
      --inode "$archive_inode" || true
    if [[ "$archive_mtime_ns" =~ ^[0-9]+$ ]]; then
      sidecar_bound="$((archive_mtime_ns + 600000000000))"
    fi
    "$PYTHON_BIN" "$INTAKE_PY" unlink-name \
      --staging "$STAGING_DIR" \
      --name "son-yorum-${sha}.tar.gz.sha256" \
      ${sidecar_bound:+--not-newer-than-ns "$sidecar_bound"} || true
    "$PYTHON_BIN" "$INTAKE_PY" unlink-name \
      --staging "$STAGING_DIR" \
      --name "release-meta.json" \
      ${sidecar_bound:+--not-newer-than-ns "$sidecar_bound"} || true
  fi
  if [[ -z "${work}" || ! -e "$work" ]]; then
    return 0
  fi
  if [[ -L "$work" ]]; then
    echo "Refusing to remove a symlinked intake directory." >&2
    return 0
  fi
  physical="$(cd "$work" && pwd -P)" || return 0
  case "${physical}/" in
    "${INTAKE_DIR}/"*) rm -rf -- "$work" || true ;;
    *) echo "Refusing to remove ${work}." >&2 ;;
  esac
}

finish() {
  cleanup_intake
  printf 'DEPLOY_RESULT=%s\n' "$deploy_result" >&2
}
trap finish EXIT

self="$(readlink -f "$0" 2>/dev/null || printf '%s' "$0")"
if [[ "$self" == "/usr/local/sbin/son-yorum-deploy" ]]; then
  unset SON_YORUM_ENTRY_TEST SON_YORUM_TEST_ROOT SON_YORUM_ALLOW_LOCAL SKIP_NGINX_RELOAD
  unset SON_YORUM_TEST_PROBES SON_YORUM_TEST_ARCHIVE_MAX_BYTES SON_YORUM_TEST_DOCKER
  unset LD_PRELOAD LD_LIBRARY_PATH PYTHONPATH BASH_ENV ENV
  unset DOCKER_HOST DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH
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
ARCHIVE_MAX_UNCOMPRESSED_BYTES=4294967296
if [[ "$installed" != 1 && "${SON_YORUM_TEST_ARCHIVE_MAX_BYTES:-}" =~ ^[0-9]+$ ]]; then
  if (( SON_YORUM_TEST_ARCHIVE_MAX_BYTES >= 1 && SON_YORUM_TEST_ARCHIVE_MAX_BYTES <= ARCHIVE_MAX_BYTES )); then
    ARCHIVE_MAX_BYTES="$SON_YORUM_TEST_ARCHIVE_MAX_BYTES"
  fi
fi

if [[ "$installed" == 1 ]]; then
  STAGING_DIR=/opt/staging/son-yorum
  STATE_DIR=/var/lib/son-yorum
  INTAKE_DIR=/var/lib/son-yorum/intake
  AUTH_FILE=/etc/son-yorum/deploy-authorization
  ENTRY_LIB=/opt/apps/son-yorum/deploy/lib.sh
  DEPLOY_SCRIPT=/opt/apps/son-yorum/deploy/deploy.sh
  ROLLBACK_SCRIPT=/opt/apps/son-yorum/deploy/rollback.sh
  INTAKE_PY=/opt/apps/son-yorum/deploy/intake-archive.py
  VALIDATE_PY=/opt/apps/son-yorum/deploy/validate-image-archive.py
else
  if [[ -z "${SON_YORUM_TEST_ROOT:-}" || "$SON_YORUM_TEST_ROOT" != /* || "$SON_YORUM_TEST_ROOT" == "/" ]]; then
    echo "Test mode requires an absolute fixture root." >&2
    exit 1
  fi
  STAGING_DIR="${SON_YORUM_TEST_ROOT}/staging"
  STATE_DIR="${SON_YORUM_TEST_ROOT}/state"
  INTAKE_DIR="${SON_YORUM_TEST_ROOT}/intake"
  AUTH_FILE="${SON_YORUM_TEST_ROOT}/deploy-authorization"
  script_dir="$(cd "$(dirname "$0")" && pwd)"
  ENTRY_LIB="${script_dir}/lib.sh"
  DEPLOY_SCRIPT="${SON_YORUM_TEST_ROOT}/deploy.sh"
  ROLLBACK_SCRIPT="${SON_YORUM_TEST_ROOT}/rollback.sh"
  INTAKE_PY="${script_dir}/intake-archive.py"
  VALIDATE_PY="${script_dir}/validate-image-archive.py"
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

run_python() {
  if [[ "$installed" == 1 ]]; then
    /usr/bin/env -i PATH="/usr/sbin:/usr/bin:/sbin:/bin" "$PYTHON_BIN" "$@"
  else
    "$PYTHON_BIN" "$@"
  fi
}

if [[ "$#" -ne 3 && "$#" -ne 4 ]]; then
  echo "Usage: son-yorum-deploy <40-hex-sha> <archive-sha256> <config-digest> <runner-local-image-id>" >&2
  exit 1
fi

sha="$1"
checksum="$2"
config_digest="$3"
reported_runner_local_id="${4:-$config_digest}"

assert_regular_lib() {
  local file="$1"
  if [[ -L "$file" || ! -f "$file" ]]; then
    echo "Refusing library ${file}." >&2
    exit 1
  fi
}

assert_regular_lib "$ENTRY_LIB"
# The library path is fixed at install time and overridden under test.
# shellcheck disable=SC1090
source "$ENTRY_LIB"
assert_production_sha "$sha"
assert_sha256_hex "$checksum" "an archive checksum that is not 64 lowercase hex characters"
assert_docker_image_id "$config_digest"
# Retained only for metadata/CLI compatibility. It is never trusted as proof
# of either the existing image or the image loaded into this Docker store.
assert_docker_image_id "$reported_runner_local_id"
assert_trusted_script "$ENTRY_LIB"
assert_trusted_script "$INTAKE_PY"
assert_trusted_script "$VALIDATE_PY"
trusted_production_reference="ghcr.io/sevilayerkan/son-yorum:sha-${sha}"

if [[ -L "$AUTH_FILE" || ! -f "$AUTH_FILE" ]]; then
  echo "Deploy authorization is not installed." >&2
  exit 1
fi
if [[ "$installed" != 1 ]]; then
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
  PYTHON_BIN="$(require_system_bin python3)"
  assert_trusted_script "$DEPLOY_SCRIPT" executable
  assert_trusted_script "$ROLLBACK_SCRIPT" executable
  if [[ -L /opt/staging || ! -d /opt/staging ]]; then
    echo "Refusing directory /opt/staging." >&2
    exit 1
  fi
  staging_parent_mode="$(stat -c '%a' /opt/staging)"
  staging_parent_owner="$(stat -c '%u' /opt/staging)"
  if [[ "$staging_parent_owner" != 0 ]]; then
    echo "/opt/staging must be owned by root." >&2
    exit 1
  fi
  if (( (8#$staging_parent_mode & 022) != 0 )); then
    echo "/opt/staging must not be writable by group or others." >&2
    exit 1
  fi
else
  DOCKER_BIN="${SON_YORUM_TEST_DOCKER:?}"
  require_test_path "$DOCKER_BIN"
  GZIP_BIN="$(require_system_bin gzip)"
  PYTHON_BIN="$(require_system_bin python3)"
  assert_trusted_script "$DEPLOY_SCRIPT" executable
fi

if [[ "$installed" == 1 && "$STAGING_DIR" != "/opt/staging/son-yorum" ]]; then
  echo "Staging directory is not the fixed production path." >&2
  exit 1
fi

if [[ -L "$INTAKE_DIR" ]]; then
  echo "Refusing a symlinked intake directory." >&2
  exit 1
fi
mkdir -p "$INTAKE_DIR"
chmod 700 "$INTAKE_DIR"
acquire_deploy_lock

run_python "$INTAKE_PY" sweep \
  --staging "$STAGING_DIR" \
  --max-age-days 3 \
  --protect-name "son-yorum-${sha}.tar.gz" \
  --protect-name "son-yorum-${sha}.tar.gz.sha256"

work="$(run_python "$INTAKE_PY" prepare-work --intake "$INTAKE_DIR")"
if [[ -z "$work" || ! -d "$work" ]]; then
  echo "Could not create the intake directory." >&2
  exit 1
fi
chmod 700 "$work"

intake_meta="$(mktemp)"
if ! run_python "$INTAKE_PY" copy \
  --staging "$STAGING_DIR" \
  --name "son-yorum-${sha}.tar.gz" \
  --dest "$work/archive.tar.gz" \
  --max-bytes "$ARCHIVE_MAX_BYTES" >"$intake_meta"; then
  cat "$intake_meta" >&2
  exit 1
fi
actual="$(sed -n 's/^sha256=//p' "$intake_meta")"
archive_device="$(sed -n 's/^device=//p' "$intake_meta")"
archive_inode="$(sed -n 's/^inode=//p' "$intake_meta")"
archive_mtime_ns="$(sed -n 's/^mtime_ns=//p' "$intake_meta")"
rm -f "$intake_meta"
if [[ ! "$actual" =~ ^[0-9a-f]{64}$ || "$actual" != "$checksum" ]]; then
  echo "Archive checksum does not match. The checksum only detects a corrupted transfer." >&2
  exit 1
fi
if [[ ! "$archive_device" =~ ^[0-9]+$ || ! "$archive_inode" =~ ^[0-9]+$ ]]; then
  echo "Archive intake did not return a file identity." >&2
  exit 1
fi

if ! run_python "$VALIDATE_PY" \
  --archive "$work/archive.tar.gz" \
  --sha "$sha" \
  --config-digest "$config_digest" \
  --allowed-image-reference "$trusted_production_reference" \
  --max-compressed "$ARCHIVE_MAX_BYTES" \
  --max-uncompressed "$ARCHIVE_MAX_UNCOMPRESSED_BYTES"; then
  exit 1
fi

tag="son-yorum:sha-${sha}"
existing_id=""
verified_legacy_id=""
if existing_id="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$tag" 2>/dev/null)"; then
  existing_archive="$work/existing.tar.gz"
  if ! "$DOCKER_BIN" save "$tag" | "$GZIP_BIN" -c >"$existing_archive" || ! run_python "$VALIDATE_PY" \
    --archive "$existing_archive" \
    --sha "$sha" \
    --config-digest "$config_digest" \
    --allowed-image-reference "$trusted_production_reference" \
    --max-compressed "$ARCHIVE_MAX_BYTES" \
    --max-uncompressed "$ARCHIVE_MAX_UNCOMPRESSED_BYTES"; then
    echo "Refusing a local tag that already points at a different image." >&2
    exit 1
  fi
  rm -f -- "$existing_archive"
  verified_legacy_id="$existing_id"
fi

identity_args=(
  persist-config-identity
  --state-dir "$STATE_DIR"
  --sha "$sha"
  --config-digest "$config_digest"
)
if [[ -n "$verified_legacy_id" ]]; then
  identity_args+=(--verified-legacy-image-id "$verified_legacy_id")
fi
if ! run_python "$INTAKE_PY" "${identity_args[@]}"; then
  exit 1
fi

snapshot="${work}/tags"
: >"$snapshot"
record_protected() {
  local name="$1"
  local current=""
  if [[ -z "$name" || "$name" == *$'\n'* || "$name" == *" "* ]]; then
    return 0
  fi
  if [[ ! "$name" =~ ^(son-yorum:sha-[0-9a-f]{40}|postgres:17-alpine|[a-z0-9][a-z0-9._/-]*:(sha-)?[0-9a-f]{40}|[a-z0-9][a-z0-9._/-]*@sha256:[0-9a-f]{64})$ ]]; then
    return 0
  fi
  if grep -F -q -- "${name} " "$snapshot"; then
    return 0
  fi
  if current="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$name" 2>/dev/null)"; then
    if [[ "$current" =~ ^sha256:[0-9a-f]{64}$ ]]; then
      printf '%s %s\n' "$name" "$current" >>"$snapshot"
    fi
  fi
}
record_protected "$tag"
record_protected "postgres:17-alpine"
if [[ -f "$STATE_DIR/release-state" && ! -L "$STATE_DIR/release-state" ]]; then
  while IFS= read -r line || [[ -n "$line" ]]; do
    if [[ "$line" =~ ^(current_image|previous_image)=(.*)$ ]]; then
      recorded_image="${BASH_REMATCH[2]}"
      recorded_image="${recorded_image#\'}"
      recorded_image="${recorded_image%\'}"
      record_protected "$recorded_image"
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
    if [[ ! "$old_id" =~ ^sha256:[0-9a-f]{64}$ ]]; then
      echo "Could not restore ${name}." >&2
      return 1
    fi
    if ! "$DOCKER_BIN" image inspect --format '{{.Id}}' "$old_id" >/dev/null 2>&1; then
      echo "Could not restore ${name}. The recorded image is gone and this command does not recreate it." >&2
      return 1
    fi
    current="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$name" 2>/dev/null || true)"
    if [[ "$current" != "$old_id" ]]; then
      if ! "$DOCKER_BIN" tag "$old_id" "$name" >/dev/null; then
        echo "Could not restore ${name}." >&2
        return 1
      fi
    fi
  done <"$snapshot"
}

drop_unexpected_candidate() {
  local current=""
  local previous=""
  local name=""
  local protected_id=""
  current="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$tag" 2>/dev/null || true)"
  if [[ -z "$current" || ! -f "$snapshot" ]]; then
    if [[ -n "$current" ]]; then
      "$DOCKER_BIN" image rm "$tag" >/dev/null 2>&1 || true
    fi
    return 0
  fi
  while read -r name protected_id; do
    if [[ "$name" == "$tag" ]]; then
      previous="$protected_id"
    fi
    if [[ "$protected_id" == "$current" && "$name" != "$tag" ]]; then
      return 0
    fi
  done <"$snapshot"
  if [[ -n "$previous" && "$current" == "$previous" ]]; then
    return 0
  fi
  "$DOCKER_BIN" image rm "$tag" >/dev/null 2>&1 || true
}

reject_loaded_image() {
  local message="$1"
  echo "$message" >&2
  restore_protected_tags || true
  drop_unexpected_candidate
  exit 1
}

load_status=0
"$GZIP_BIN" -dc -- "$work/archive.tar.gz" | "$DOCKER_BIN" load >"$work/load.txt" || load_status=$?
if [[ "$load_status" -ne 0 ]]; then
  echo "docker load failed." >&2
  restore_protected_tags || true
  drop_unexpected_candidate
  exit 1
fi

load_lines=0
while IFS= read -r line || [[ -n "$line" ]]; do
  [[ -z "$line" ]] && continue
  load_lines=$((load_lines + 1))
  if [[ "$line" != "Loaded image: ${tag}" ]]; then
    reject_loaded_image "Refusing unexpected docker load output."
  fi
done <"$work/load.txt"
if (( load_lines != 1 )); then
  reject_loaded_image "Refusing unexpected docker load output."
fi

loaded_arch="$("$DOCKER_BIN" image inspect --format '{{.Architecture}}' "$tag")"
loaded_os="$("$DOCKER_BIN" image inspect --format '{{.Os}}' "$tag")"
loaded_tags="$("$DOCKER_BIN" image inspect --format '{{json .RepoTags}}' "$tag")"
loaded_archive="$work/loaded.tar.gz"
if ! "$DOCKER_BIN" save "$tag" | "$GZIP_BIN" -c >"$loaded_archive" || ! run_python "$VALIDATE_PY" \
  --archive "$loaded_archive" \
  --sha "$sha" \
  --config-digest "$config_digest" \
  --allowed-image-reference "$trusted_production_reference" \
  --max-compressed "$ARCHIVE_MAX_BYTES" \
  --max-uncompressed "$ARCHIVE_MAX_UNCOMPRESSED_BYTES"; then
  reject_loaded_image "Config digest does not match the loaded image."
fi
rm -f -- "$loaded_archive"
if [[ "$loaded_arch" != "amd64" || "$loaded_os" != "linux" ]]; then
  reject_loaded_image "Refusing an image that is not linux/amd64."
fi
case "$loaded_tags" in
  *"\"${tag}\""*) ;;
  *)
    reject_loaded_image "Loaded image does not have the expected tag."
    ;;
esac

while read -r recorded_name recorded_old; do
  [[ -n "$recorded_name" && -n "$recorded_old" ]] || continue
  recorded_now="$("$DOCKER_BIN" image inspect --format '{{.Id}}' "$recorded_name" 2>/dev/null || true)"
  if [[ "$recorded_name" != "$tag" && "$recorded_now" != "$recorded_old" ]]; then
    reject_loaded_image "docker load moved an existing release tag."
  fi
done <"$snapshot"

cid="$("$DOCKER_BIN" create --pull never "$tag")"
if ! "$DOCKER_BIN" cp "${cid}:/app/RELEASE" "$work/RELEASE"; then
  "$DOCKER_BIN" rm "$cid" >/dev/null 2>&1 || true
  reject_loaded_image "Could not read /app/RELEASE."
fi
"$DOCKER_BIN" rm "$cid" >/dev/null 2>&1 || true
release_text="$(tr -d '\r' <"$work/RELEASE")"
release_text="${release_text%$'\n'}"
if [[ "$release_text" != "$sha" || "$release_text" == *$'\n'* ]]; then
  reject_loaded_image "Image /app/RELEASE does not match the commit SHA."
fi

deploy_status=0
if [[ "$installed" == 1 ]]; then
  /usr/bin/env -i \
    PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
    SON_YORUM_DEPLOY_LOCK_HELD=1 \
    DEPLOY_MODE=offline \
    /opt/apps/son-yorum/deploy/deploy.sh "$tag" || deploy_status=$?
else
  /usr/bin/env -i \
    PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
    SON_YORUM_DEPLOY_LOCK_HELD=1 \
    DEPLOY_MODE=offline \
    "$DEPLOY_SCRIPT" "$tag" || deploy_status=$?
fi
if [[ "$deploy_status" -ne 0 ]]; then
  exit "$deploy_status"
fi

confirm_local_application() {
  local health_body=""
  local release_body=""
  local socket_body=""
  local got=""
  local port="3001"
  if [[ "$installed" != 1 ]]; then
    if [[ "${SON_YORUM_TEST_PROBES:-}" != "1" ]]; then
      return 0
    fi
    health_body="$(cat "$SON_YORUM_TEST_ROOT/probe-health" 2>/dev/null || true)"
    release_body="$(cat "$SON_YORUM_TEST_ROOT/probe-release" 2>/dev/null || true)"
    socket_body="$(cat "$SON_YORUM_TEST_ROOT/probe-socket" 2>/dev/null || true)"
  else
    health_body="$(curl --connect-timeout 3 --max-time 5 --retry 4 --retry-delay 2 --retry-connrefused -fsS "http://127.0.0.1:${port}/health" || true)"
    release_body="$(cat /var/www/son-yorum/current/release.json 2>/dev/null || true)"
    socket_body="$(curl --connect-timeout 3 --max-time 5 --retry 4 --retry-delay 2 --retry-connrefused -fsS -- 'http://127.0.0.1:3001/socket.io/?EIO=4&transport=polling' || true)"
  fi
  [[ "$health_body" == *'"status":"ok"'* ]] || return 1
  got="$(printf '%s\n' "$release_body" | sed -n 's/.*"release"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
  [[ "$got" == "$sha" ]] || return 1
  [[ "$socket_body" == 0\{* && "$socket_body" == *'"sid"'* ]] || return 1
}

recover_failed_release() {
  local status=0
  deploy_result="confirmed-application-failure"
  echo "Confirmed local application failure. Restoring the previous release under the deployment lock." >&2
  if [[ "$installed" == 1 ]]; then
    /usr/bin/env -i \
      PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
      SON_YORUM_DEPLOY_LOCK_HELD=1 \
      DEPLOY_MODE=offline \
      /opt/apps/son-yorum/deploy/rollback.sh || status=$?
  else
    /usr/bin/env -i \
      PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
      SON_YORUM_DEPLOY_LOCK_HELD=1 \
      "$ROLLBACK_SCRIPT" || status=$?
  fi
  if [[ "$status" -ne 0 ]]; then
    echo "ROLLBACK_FAILED. Recovery stayed inside the deployment lock." >&2
    exit 1
  fi
  echo "DEPLOYMENT_FAILED_RECOVERY_OK. The previous release was restored. Exit status is non-zero." >&2
  exit 1
}

if ! confirm_local_application; then
  recover_failed_release
fi

deploy_result="ok"
echo "Loaded ${tag} and deployed it offline." >&2
