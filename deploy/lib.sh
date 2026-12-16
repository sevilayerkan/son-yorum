# shellcheck shell=bash
# Shared deploy helpers. Safe to source. Do not execute this file directly.
# Callers set DEPLOY_MODE, WEB_ROOT, and STATE_DIR before use.

# Environment files and release-state are sourced, so they are trusted
# administrative files. Required ownership is root when the scripts run as
# root, otherwise the invoking user. Required mode is 600 (no group or other
# access). release-state lives in STATE_DIR, which must be mode 700.

assert_deploy_mode() {
  case "${DEPLOY_MODE:-}" in
    registry|offline) ;;
    *)
      echo "DEPLOY_MODE must be registry or offline." >&2
      exit 1
      ;;
  esac
}

assert_trusted_admin_file() {
  local file="$1"
  local label="$2"
  local mode=""
  local owner=""
  local euid=""
  if [[ ! -f "$file" ]]; then
    echo "Missing ${label}: ${file}" >&2
    exit 1
  fi
  if [[ -L "$file" ]]; then
    echo "${label} must be a regular file, not a symlink: ${file}" >&2
    exit 1
  fi
  mode="$(stat -c '%a' "$file")"
  if (( (8#$mode & 077) != 0 )); then
    echo "${label} must be mode 600 and not accessible to group or others: ${file}" >&2
    exit 1
  fi
  owner="$(stat -c '%u' "$file")"
  euid="$(id -u)"
  if [[ "$euid" == "0" ]]; then
    if [[ "$owner" != "0" ]]; then
      echo "${label} must be owned by root: ${file}" >&2
      exit 1
    fi
  elif [[ "$owner" != "$euid" ]]; then
    echo "${label} must be owned by the user running the deploy scripts: ${file}" >&2
    exit 1
  fi
}

assert_not_floating_image() {
  local image="$1"
  local name_part=""
  local tag=""
  if [[ -z "$image" || "$image" == *" "* || "$image" == *$'\n'* || "$image" == *$'\r'* || "$image" == *"\\"* || "$image" == *".."* ]]; then
    echo "Refusing an unsafe image reference." >&2
    exit 1
  fi
  if [[ "$image" == *@sha256:* ]]; then
    return 0
  fi
  name_part="${image##*/}"
  if [[ "$name_part" != *:* ]]; then
    echo "Refusing a floating tag." >&2
    exit 1
  fi
  tag="${name_part##*:}"
  if [[ -z "$tag" || "$tag" == "latest" ]]; then
    echo "Refusing a floating tag." >&2
    exit 1
  fi
}

assert_image_ref_for_mode() {
  local image="$1"
  assert_deploy_mode
  assert_not_floating_image "$image"
  if [[ "$image" == *@* ]]; then
    if [[ "$image" =~ ^[a-z0-9][a-z0-9._/-]*@sha256:[0-9a-f]{64}$ ]]; then
      return 0
    fi
    echo "Refusing an image reference that is not a sha256 digest." >&2
    exit 1
  fi
  if [[ "$DEPLOY_MODE" == "offline" ]]; then
    if [[ "$image" =~ ^[a-z0-9][a-z0-9._/-]*:sha-[0-9a-f]{40}$ ]]; then
      return 0
    fi
    if [[ "$image" =~ ^[a-z0-9][a-z0-9._/-]*:[0-9a-f]{40}$ ]]; then
      return 0
    fi
    echo "Offline mode requires a commit SHA tag (name:sha-<40 hex> or name:<40 hex>) or a sha256 digest. SON_YORUM_ALLOW_LOCAL does not change this." >&2
    exit 1
  fi
  if [[ "$image" == */* && "$image" =~ ^[A-Za-z0-9][A-Za-z0-9._:/-]*$ ]]; then
    return 0
  fi
  if [[ "${SON_YORUM_ALLOW_LOCAL:-}" == "1" ]]; then
    return 0
  fi
  echo "Refusing a local image name. Set SON_YORUM_ALLOW_LOCAL=1 only in a lab." >&2
  exit 1
}

assert_release_id() {
  local id="$1"
  if [[ "$id" =~ ^[0-9a-f]{40}$ ]]; then
    return 0
  fi
  if [[ "${DEPLOY_MODE:-registry}" != "offline" && "$id" == "local" && "${SON_YORUM_ALLOW_LOCAL:-}" == "1" ]]; then
    return 0
  fi
  echo "Refusing release id. Production ids are the full lowercase commit SHA." >&2
  exit 1
}

tag_commit_sha() {
  local image="$1"
  local sha=""
  if [[ "$image" =~ :sha-([0-9a-f]{40})$ ]]; then
    sha="${BASH_REMATCH[1]}"
    printf '%s\n' "$sha"
    return 0
  fi
  if [[ "$image" =~ :([0-9a-f]{40})$ ]]; then
    sha="${BASH_REMATCH[1]}"
    printf '%s\n' "$sha"
    return 0
  fi
  return 1
}

release_id_from_json() {
  local file="$1"
  local id=""
  if [[ ! -f "$file" ]]; then
    echo "Missing release.json." >&2
    exit 1
  fi
  id="$(sed -n 's/.*"release"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$file")"
  if [[ -z "$id" || "$id" == *$'\n'* ]]; then
    echo "release.json does not contain one release id." >&2
    exit 1
  fi
  printf '%s\n' "$id"
}

# Copies a validated web tree into WEB_ROOT/releases/<id> with rename(2).
# An existing directory for the same id is left untouched. The active release
# directory is never deleted.
stage_release_tree() {
  local id="$1"
  local source="$2"
  local json_id=""
  local parent=""
  local dest=""
  local existing=""
  local stage=""
  assert_release_id "$id"
  json_id="$(release_id_from_json "$source/release.json")"
  if [[ "$json_id" != "$id" ]]; then
    echo "The image server release and web release.json do not match." >&2
    exit 1
  fi
  mkdir -p "$WEB_ROOT/releases"
  parent="$(cd "$WEB_ROOT/releases" && pwd -P)"
  dest="${parent}/${id}"
  case "$dest/" in
    "$parent"/*) ;;
    *)
      echo "Refusing a release path outside the releases directory." >&2
      exit 1
      ;;
  esac
  if [[ -e "$dest" ]]; then
    if [[ -f "$dest/release.json" ]]; then
      existing="$(release_id_from_json "$dest/release.json")"
    fi
    if [[ "$existing" == "$id" ]]; then
      printf '%s\n' "$id"
      return 0
    fi
    echo "Refusing to overwrite release directory ${id}." >&2
    exit 1
  fi
  stage="$(mktemp -d "${parent}/.staging.XXXXXX")"
  if ! cp -a "$source/." "$stage/"; then
    rm -rf "$stage"
    echo "Could not stage the frontend release." >&2
    exit 1
  fi
  if ! chmod -R a+rX "$stage"; then
    rm -rf "$stage"
    echo "Could not set frontend release permissions." >&2
    exit 1
  fi
  if [[ -e "$dest" ]]; then
    rm -rf "$stage"
    existing="$(release_id_from_json "$dest/release.json")"
    if [[ "$existing" == "$id" ]]; then
      printf '%s\n' "$id"
      return 0
    fi
    echo "Refusing to overwrite release directory ${id}." >&2
    exit 1
  fi
  if ! mv "$stage" "$dest"; then
    rm -rf "$stage"
    echo "Could not publish the frontend release." >&2
    exit 1
  fi
  printf '%s\n' "$id"
}

# Replaces WEB_ROOT/current with a symlink to target. target must be a real
# directory inside WEB_ROOT/releases. mv -Tf replaces the old symlink in one rename.
activate_frontend_target() {
  local target="$1"
  local releases_dir=""
  local resolved=""
  local tmp=""
  if [[ ! -d "$WEB_ROOT/releases" || ! -d "$target" ]]; then
    echo "Release directory is missing." >&2
    return 1
  fi
  releases_dir="$(cd "$WEB_ROOT/releases" && pwd -P)"
  resolved="$(cd "$target" && pwd -P)"
  case "${resolved}/" in
    "${releases_dir}"/*) ;;
    *)
      echo "Refusing a frontend path outside the releases directory." >&2
      return 1
      ;;
  esac
  if [[ -e "$WEB_ROOT/current" && ! -L "$WEB_ROOT/current" ]]; then
    echo "Refusing to switch releases: current exists and is not a symlink." >&2
    return 1
  fi
  tmp="${WEB_ROOT}/.current.${RANDOM}$$"
  if ! ln -s "$resolved" "$tmp"; then
    rm -f "$tmp"
    echo "Could not create the release symlink." >&2
    return 1
  fi
  if ! mv -Tf "$tmp" "$WEB_ROOT/current"; then
    rm -f "$tmp"
    echo "Could not replace the current symlink." >&2
    return 1
  fi
}

assert_production_sha() {
  local sha="$1"
  if [[ "$sha" =~ ^[0-9a-f]{40}$ ]]; then
    return 0
  fi
  echo "Refusing a commit SHA that is not 40 lowercase hex characters." >&2
  exit 1
}

assert_sha256_hex() {
  local value="$1"
  local label="$2"
  if [[ "$value" =~ ^[0-9a-f]{64}$ ]]; then
    return 0
  fi
  echo "Refusing ${label}." >&2
  exit 1
}

assert_docker_image_id() {
  local value="$1"
  if [[ "$value" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    return 0
  fi
  echo "Refusing an image id that is not sha256 and 64 lowercase hex characters." >&2
  exit 1
}

# A dump path is not enough. The file must be a regular custom-format archive.
assert_backup_archive() {
  local dump="$1"
  local magic=""
  local size=""
  if [[ -z "$dump" || "$dump" == *$'\n'* || "$dump" == *$'\r'* ]]; then
    echo "Pre-deploy backup path is invalid." >&2
    exit 1
  fi
  if [[ -L "$dump" || ! -f "$dump" ]]; then
    echo "Pre-deploy backup is missing." >&2
    exit 1
  fi
  size="$(stat -c '%s' "$dump")"
  if [[ "$size" -lt 5 ]]; then
    echo "Pre-deploy backup is too small to be a custom-format archive." >&2
    exit 1
  fi
  magic="$(head -c 5 -- "$dump" || true)"
  if [[ "$magic" != "PGDMP" ]]; then
    echo "Pre-deploy backup is not a PostgreSQL custom-format archive." >&2
    exit 1
  fi
}

# Bounded local health check. Connection and total time are separate from the retry count.
wait_for_local_health() {
  local attempts="${HEALTH_ATTEMPTS:-30}"
  local interval="${HEALTH_INTERVAL_SECONDS:-2}"
  local connect="${HEALTH_CONNECT_TIMEOUT_SECONDS:-3}"
  local max_time="${HEALTH_MAX_TIME_SECONDS:-5}"
  local port="${APP_PORT:-3001}"
  local url=""
  local body=""
  local i=""
  if ! [[ "$attempts" =~ ^[1-9][0-9]*$ && "$interval" =~ ^[0-9]+$ ]]; then
    echo "Health check timings must be non-negative integers." >&2
    return 1
  fi
  if ! [[ "$connect" =~ ^[1-9][0-9]*$ && "$max_time" =~ ^[1-9][0-9]*$ ]]; then
    echo "Health check timeouts must be positive integers." >&2
    return 1
  fi
  if (( attempts > 120 || connect > 30 || max_time > 60 )); then
    echo "Health check timings exceed the allowed bound." >&2
    return 1
  fi
  if ! [[ "$port" =~ ^[0-9]+$ ]] || (( port < 1 || port > 65535 )); then
    echo "APP_PORT is invalid." >&2
    return 1
  fi
  url="http://127.0.0.1:${port}/health"
  for ((i = 1; i <= attempts; i++)); do
    body="$(curl --connect-timeout "$connect" --max-time "$max_time" -fsS "$url" 2>/dev/null || true)"
    if [[ "$body" == *'"status":"ok"'* ]]; then
      return 0
    fi
    if (( i < attempts )); then
      sleep "$interval"
    fi
  done
  return 1
}

# deploy.sh holds this lock for image load and deployment together.
# rollback.sh acquires it before reading release-state, then execs deploy.sh.
# A second flock in that process would deadlock, so the inherited fd 9 is reused.
acquire_deploy_lock() {
  local lock=""
  if [[ "${SON_YORUM_DEPLOY_LOCK_HELD:-}" == "1" ]]; then
    if [[ -e /proc/self/fd/9 ]]; then
      return 0
    fi
    echo "Deploy lock was marked held but this process does not hold it." >&2
    exit 1
  fi
  mkdir -p "$STATE_DIR"
  if ! chmod 700 "$STATE_DIR"; then
    echo "Could not set ${STATE_DIR} to mode 700." >&2
    exit 1
  fi
  lock="${STATE_DIR}/deploy.lock"
  (umask 077; : >>"$lock")
  chmod 600 "$lock"
  exec 9>"$lock"
  if ! flock -n 9; then
    echo "Another deployment or rollback is running." >&2
    exit 1
  fi
  export SON_YORUM_DEPLOY_LOCK_HELD=1
}

load_release_state() {
  # Callers read these after sourcing the state file.
  # shellcheck disable=SC2034
  current_image=""
  # shellcheck disable=SC2034
  current_release=""
  # shellcheck disable=SC2034
  current_mode=""
  # shellcheck disable=SC2034
  previous_image=""
  # shellcheck disable=SC2034
  previous_release=""
  # shellcheck disable=SC2034
  previous_mode=""
  if [[ ! -f "$STATE_DIR/release-state" ]]; then
    return 0
  fi
  assert_trusted_admin_file "$STATE_DIR/release-state" "release state"
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  # A file written before modes were stored leaves these empty. Callers must
  # not substitute DEPLOY_MODE from the env file for a missing field.
  current_mode="${current_mode:-}"
  previous_mode="${previous_mode:-}"
  if [[ -n "$current_mode" ]]; then
    assert_recorded_mode "$current_mode"
  fi
  if [[ -n "$previous_mode" ]]; then
    assert_recorded_mode "$previous_mode"
  fi
  if [[ -n "$current_image" ]]; then
    assert_not_floating_image "$current_image"
  fi
  if [[ -n "$previous_image" ]]; then
    assert_not_floating_image "$previous_image"
  fi
  if [[ -n "$current_image" && -n "$current_mode" ]]; then
    DEPLOY_MODE="$current_mode" assert_image_ref_for_mode "$current_image"
  fi
  if [[ -n "$previous_image" && -n "$previous_mode" ]]; then
    DEPLOY_MODE="$previous_mode" assert_image_ref_for_mode "$previous_image"
  fi
}

assert_recorded_mode() {
  case "$1" in
    registry|offline) ;;
    *)
      echo "Deployment mode must be registry or offline." >&2
      exit 1
      ;;
  esac
}

pull_policy_for_mode() {
  case "$1" in
    offline) printf '%s\n' never ;;
    registry) printf '%s\n' missing ;;
    *)
      echo "Deployment mode must be registry or offline." >&2
      return 1
      ;;
  esac
}

# Uses the in-process candidate when deploy.sh has exported one.
# Otherwise the active image and mode come only from release-state.
resolve_active_release() {
  local mode=""
  local policy=""
  if [[ -n "${SON_YORUM_ACTIVE_IMAGE:-}" ]]; then
    if [[ -z "${SON_YORUM_PULL_POLICY:-}" ]]; then
      policy="$(pull_policy_for_mode "${DEPLOY_MODE:-registry}")"
      export SON_YORUM_PULL_POLICY="$policy"
    fi
    export SON_YORUM_ACTIVE_IMAGE
    return 0
  fi
  load_release_state
  if [[ -z "$current_image" ]]; then
    echo "No active image is recorded in release-state. The first deployment is deploy.sh <image>." >&2
    exit 1
  fi
  mode="$current_mode"
  if [[ -z "$mode" ]]; then
    if [[ "${LEGACY_DEPLOY_MODE:-}" == "registry" || "${LEGACY_DEPLOY_MODE:-}" == "offline" ]]; then
      mode="$LEGACY_DEPLOY_MODE"
      echo "release-state has no current_mode. Using LEGACY_DEPLOY_MODE=${mode} for this command only." >&2
    else
      echo "release-state has no current_mode. It was written before modes were stored. Set LEGACY_DEPLOY_MODE=registry or LEGACY_DEPLOY_MODE=offline for this command. The env file is not used for this value." >&2
      exit 1
    fi
  fi
  DEPLOY_MODE="$mode"
  export DEPLOY_MODE
  assert_image_ref_for_mode "$current_image"
  policy="$(pull_policy_for_mode "$mode")"
  export SON_YORUM_ACTIVE_IMAGE="$current_image"
  export SON_YORUM_PULL_POLICY="$policy"
}

write_release_state() {
  local image="$1"
  local release="$2"
  local mode="$3"
  local previous_image_value="$4"
  local previous_release_value="$5"
  local previous_mode_value="$6"
  local tmp=""
  local old_umask=""
  assert_recorded_mode "$mode"
  if [[ -n "$previous_mode_value" ]]; then
    assert_recorded_mode "$previous_mode_value"
  fi
  old_umask="$(umask)"
  umask 077
  mkdir -p "$STATE_DIR"
  chmod 700 "$STATE_DIR"
  tmp="$(mktemp "${STATE_DIR}/release-state.XXXXXX")"
  {
    printf 'current_image=%q\n' "$image"
    printf 'current_release=%q\n' "$release"
    printf 'current_mode=%q\n' "$mode"
    printf 'previous_image=%q\n' "$previous_image_value"
    printf 'previous_release=%q\n' "$previous_release_value"
    printf 'previous_mode=%q\n' "$previous_mode_value"
  } >"$tmp"
  chmod 600 "$tmp"
  if ! mv -f "$tmp" "$STATE_DIR/release-state"; then
    rm -f "$tmp"
    echo "Could not replace release-state." >&2
    umask "$old_umask"
    return 1
  fi
  umask "$old_umask"
}

canonicalize_peer() {
  local raw="$1"
  local lower=""
  local mapped=""
  raw="${raw//$'\r'/}"
  raw="${raw//$'\n'/}"
  lower="$(printf '%s' "$raw" | tr '[:upper:]' '[:lower:]')"
  lower="${lower#"${lower%%[![:space:]]*}"}"
  lower="${lower%"${lower##*[![:space:]]}"}"
  if [[ "$lower" =~ ^::ffff:([0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3})$ ]]; then
    mapped="${BASH_REMATCH[1]}"
    printf '%s\n' "$mapped"
    return 0
  fi
  printf '%s\n' "$lower"
}

assert_single_host_address() {
  local value="$1"
  local octet=""
  if [[ -z "$value" || "$value" == *"/"* || "$value" == *" "* || "$value" == *$'\n'* || "$value" == *"*"* ]]; then
    echo "Refusing a peer value that is not a single host address." >&2
    return 1
  fi
  if [[ "$value" =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]]; then
    for octet in "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}" "${BASH_REMATCH[4]}"; do
      if (( octet > 255 )); then
        echo "Refusing an invalid IPv4 peer address." >&2
        return 1
      fi
    done
    return 0
  fi
  if [[ "$value" == *:* && "$value" != *.* && "$value" =~ ^[0-9a-f:]+$ ]]; then
    return 0
  fi
  echo "Refusing an unrecognized peer address." >&2
  return 1
}

# Installed entrypoints set installed=1. The same rules apply to every trusted
# script: not a symlink, not writable by group or others, and on the installed
# path owned by root together with its parent directories.
assert_trusted_script() {
  local file="$1"
  local executable="${2:-}"
  local mode=""
  local owner=""
  local dir=""
  local hops=0
  if [[ -L "$file" || ! -f "$file" ]]; then
    echo "Refusing to execute ${file}." >&2
    exit 1
  fi
  if [[ "$executable" == "executable" && ! -x "$file" ]]; then
    echo "Refusing to execute ${file}." >&2
    exit 1
  fi
  if [[ "${installed:-0}" != 1 ]]; then
    # Fixture files under the test root must still refuse group/other writes.
    # Repository files may appear mode 777 on some bind mounts; production
    # install checks below still apply when installed=1.
    if [[ -n "${SON_YORUM_TEST_ROOT:-}" && "$file" == "${SON_YORUM_TEST_ROOT}/"* ]]; then
      mode="$(stat -c '%a' "$file")"
      if (( (8#$mode & 022) != 0 )); then
        echo "${file} must not be writable by group or others." >&2
        exit 1
      fi
    fi
    return 0
  fi
  mode="$(stat -c '%a' "$file")"
  if (( (8#$mode & 022) != 0 )); then
    echo "${file} must not be writable by group or others." >&2
    exit 1
  fi
  owner="$(stat -c '%u' "$file")"
  if [[ "$(id -u)" == 0 && "$owner" != 0 ]]; then
    echo "${file} must be owned by root." >&2
    exit 1
  fi
  dir="$(dirname "$file")"
  while [[ "$dir" != "/" && "$hops" -lt 4 ]]; do
    if [[ -L "$dir" || ! -d "$dir" ]]; then
      echo "Refusing directory ${dir}." >&2
      exit 1
    fi
    mode="$(stat -c '%a' "$dir")"
    owner="$(stat -c '%u' "$dir")"
    if [[ "$(id -u)" == 0 && "$owner" != 0 ]]; then
      echo "${dir} must be owned by root." >&2
      exit 1
    fi
    if (( (8#$mode & 022) != 0 )); then
      echo "${dir} must not be writable by group or others." >&2
      exit 1
    fi
    dir="$(dirname "$dir")"
    hops=$((hops + 1))
  done
}
