#!/usr/bin/env bash
# Exercises deploy mode, frontend publish, rollback, and the proxy probe.
# Run on Linux with flock: bash deploy/test/deploy-mode.test.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ORIG_PATH="$PATH"
SHA_A="$(printf 'a%.0s' {1..40})"
SHA_B="$(printf 'b%.0s' {1..40})"
SHA_C="$(printf 'c%.0s' {1..40})"
DIGEST="$(printf '1%.0s' {1..64})"
IMG_A="son-yorum:sha-${SHA_A}"
IMG_B="son-yorum:sha-${SHA_B}"
GHCR_A="ghcr.io/example/son-yorum:sha-${SHA_A}"
GHCR_DIGEST="ghcr.io/example/son-yorum@sha256:${DIGEST}"

passed=0
failed=0

die() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}

run_test() {
  local name="$1"
  shift
  printf 'TEST %s\n' "$name"
  if (
    set -euo pipefail
    "$@"
  ); then
    printf 'PASS %s\n' "$name"
    passed=$((passed + 1))
  else
    printf 'FAIL %s\n' "$name" >&2
    failed=$((failed + 1))
  fi
}

assert_no_pull() {
  if [[ -f "${DOCKER_LOG:-}" ]] && grep -Eq '(^|[[:space:]])pull([[:space:]]|$)' "$DOCKER_LOG"; then
    printf 'docker pull was invoked:\n' >&2
    cat "$DOCKER_LOG" >&2
    die "offline path pulled an image"
  fi
}

install_binaries() {
  local real_mv=""
  local real_ln=""
  real_mv="$(PATH=/usr/bin:/bin command -v mv)"
  real_ln="$(PATH=/usr/bin:/bin command -v ln)"
  cat >"${BIN}/mv" <<EOF
#!/usr/bin/env bash
printf '%s\n' "\$*" >> "\${MV_LOG:?}"
if [[ "\${FAIL_ACTIVATE_MV:-}" == "1" && "\$*" == *"-Tf"* ]]; then
  echo "mv activation refused" >&2
  exit 1
fi
if [[ "\${FAIL_RELEASE_STATE_MV:-}" == "1" ]]; then
  for arg in "\$@"; do
    if [[ "\$arg" == */release-state ]]; then
      count_file="\${FAKE_DIR:?}/release-state-mv-count"
      count="\$(cat "\$count_file" 2>/dev/null || echo 0)"
      count=\$((count + 1))
      printf '%s\n' "\$count" > "\$count_file"
      if [[ "\$count" == "1" ]]; then
        echo "mv release-state refused" >&2
        exit 1
      fi
    fi
  done
fi
exec ${real_mv} "\$@"
EOF
  cat >"${BIN}/ln" <<EOF
#!/usr/bin/env bash
printf '%s\n' "\$*" >> "\${LN_LOG:?}"
exec ${real_ln} "\$@"
EOF
  cat >"${BIN}/curl" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${CURL_LOG:?}"
if [[ "${FAKE_HEALTH_BODY:-ok}" == "fail" ]]; then
  exit 1
fi
if [[ -n "${FAKE_HEALTH_FAILS:-}" ]]; then
  hits_file="${FAKE_DIR:?}/health-hits"
  hits="$(cat "$hits_file" 2>/dev/null || echo 0)"
  hits=$((hits + 1))
  printf '%s\n' "$hits" >"$hits_file"
  if [[ "$hits" -le "${FAKE_HEALTH_FAILS}" ]]; then
    exit 1
  fi
fi
printf '%s\n' '{"status":"ok"}'
EOF
  cat >"${BIN}/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "${DOCKER_LOG:?}"

sha_of() {
  local ref="$1"
  if [[ "$ref" =~ sha-([0-9a-f]{40})$ ]]; then
    printf '%s' "${BASH_REMATCH[1]}"
    return 0
  fi
  if [[ "$ref" =~ :([0-9a-f]{40})$ ]]; then
    printf '%s' "${BASH_REMATCH[1]}"
    return 0
  fi
  return 1
}

image_known() {
  grep -Fxq "$1" "${FAKE_DIR}/images"
}

case "${1:-}" in
  pull)
    if [[ "${FAKE_REJECT_PULL:-}" == "1" ]]; then
      echo "pull refused by fake" >&2
      exit 97
    fi
    exit 0
    ;;
  image)
    ref="${!#}"
    if [[ "${2:-}" != "inspect" ]]; then
      echo "unexpected image command" >&2
      exit 1
    fi
    if ! image_known "$ref"; then
      echo "missing ${ref}" >&2
      exit 1
    fi
    if [[ "$*" == *"RepoDigests"* ]]; then
      printf '%s\n' "${FAKE_REPO_DIGEST:-}"
    fi
    exit 0
    ;;
  create)
    ref="${!#}"
    if ! image_known "$ref"; then
      echo "missing ${ref}" >&2
      exit 1
    fi
    printf '%s\n' "$ref" > "${FAKE_DIR}/created-image"
    printf '%s\n' "cid-test"
    exit 0
    ;;
  cp)
    src="${2:-}"
    dest="${3:-}"
    ref="$(cat "${FAKE_DIR}/created-image")"
    rel="${FAKE_RELEASE_OVERRIDE:-}"
    if [[ -z "$rel" ]]; then
      if ! rel="$(sha_of "$ref")"; then
        echo "cannot derive release id" >&2
        exit 1
      fi
    fi
    if [[ "$src" == *":/app/RELEASE" ]]; then
      printf '%s\n' "$rel" > "$dest"
      exit 0
    fi
    if [[ "$src" == *":/app/web" ]]; then
      mkdir -p "$dest"
      printf '%s\n' "{\"release\":\"${rel}\"}" > "$dest/release.json"
      printf 'asset\n' > "$dest/index.html"
      exit 0
    fi
    echo "unexpected cp ${src}" >&2
    exit 1
    ;;
  rm)
    exit 0
    ;;
  inspect)
    if [[ "$*" == *"IPAddress"* ]]; then
      printf '%s\n' "172.30.120.20"
    fi
    exit 0
    ;;
  network)
    if [[ "${2:-}" == "inspect" ]]; then
      if [[ "${FAKE_PROD_NETWORK:-}" == "1" ]]; then
        exit 0
      fi
      exit 1
    fi
    exit 0
    ;;
  run)
    if [[ "$*" == *"--rm"* ]]; then
      if [[ "${FAKE_DIAGNOSTIC_FAIL:-}" == "1" ]]; then
        echo "diagnostic failed" >&2
        exit 1
      fi
      printf '%s\n' "${FAKE_DIAGNOSTIC_PEER:-172.30.120.9}"
      exit 0
    fi
    exit 0
    ;;
  compose)
    printf 'ENV image=%s policy=%s mode=%s\n' "${SON_YORUM_ACTIVE_IMAGE:-}" "${SON_YORUM_PULL_POLICY:-}" "${DEPLOY_MODE:-}" >> "${DOCKER_LOG}"
    if [[ -n "${SON_YORUM_IMAGE:-}" ]]; then
      printf 'STALE %s\n' "${SON_YORUM_IMAGE}" >> "${DOCKER_LOG}"
    fi
    joined="$*"
    if [[ "$joined" == *" pg_dump "* ]]; then
      if [[ "${FAKE_DUMP_FAIL:-}" == "1" ]]; then
        echo "pg_dump failed" >&2
        exit 1
      fi
      if [[ -n "${FAKE_DUMP_BODY:-}" ]]; then
        printf '%s' "${FAKE_DUMP_BODY}"
        exit 0
      fi
      printf 'PGDMPfake'
      exit 0
    fi
    if [[ "$joined" == *" pg_isready "* ]]; then
      exit 0
    fi
    if [[ "$joined" == *"//app/RELEASE"* ]]; then
      if [[ -n "${FAKE_RUNNING_RELEASE:-}" ]]; then
        printf '%s\n' "${FAKE_RUNNING_RELEASE}"
        exit 0
      fi
      running="$(cat "${FAKE_DIR}/running-image" 2>/dev/null || true)"
      if [[ "$running" =~ sha-([0-9a-f]{40}) ]]; then
        printf '%s\n' "${BASH_REMATCH[1]}"
        exit 0
      fi
      if [[ "$running" =~ :([0-9a-f]{40})$ ]]; then
        printf '%s\n' "${BASH_REMATCH[1]}"
        exit 0
      fi
      echo "no running release for ${running}" >&2
      exit 1
    fi
    if [[ "$joined" == *" up "* && "$joined" == *" app"* && "$joined" != *" postgres"* ]]; then
      count_file="${FAKE_DIR}/app-up-count"
      count="$(cat "$count_file" 2>/dev/null || echo 0)"
      count=$((count + 1))
      printf '%s\n' "$count" > "$count_file"
      if [[ "$count" == "1" && "${FAKE_APP_UP_FAIL:-}" == "1" ]]; then
        exit 1
      fi
      if [[ -n "${FAKE_APP_UP_FAIL_ON:-}" && "$count" == "${FAKE_APP_UP_FAIL_ON}" ]]; then
        exit 1
      fi
      printf '%s\n' "${SON_YORUM_ACTIVE_IMAGE:-}" > "${FAKE_DIR}/running-image"
      exit 0
    fi
    exit 0
    ;;
  *)
    echo "unexpected docker command: $*" >&2
    exit 1
    ;;
esac
EOF
  chmod 755 "${BIN}/mv" "${BIN}/ln" "${BIN}/curl" "${BIN}/docker"
}

write_env() {
  local mode="$1"
  local image="$2"
  cat >"$ENV_FILE" <<EOF
POSTGRES_USER=son_yorum
POSTGRES_PASSWORD=abcdef0123456789abcdef0123456789
POSTGRES_DB=son_yorum
DATABASE_URL=postgres://son_yorum:abcdef0123456789abcdef0123456789@postgres:5432/son_yorum
SON_YORUM_IMAGE=${image}
SON_YORUM_ACTIVE_IMAGE=stale-active:nope
SON_YORUM_PULL_POLICY=missing
APP_PORT=3001
CORS_ORIGINS=https://sonyorum.notdepressed.dev
TRUSTED_PROXIES=172.30.120.1
ADMIN_TOKEN=
DEPLOY_MODE=${mode}
BACKUP_RETENTION_DAYS=14
EOF
  chmod 600 "$ENV_FILE"
}

set_images() {
  : >"${FAKE_DIR}/images"
  local image=""
  for image in "$@"; do
    printf '%s\n' "$image" >>"${FAKE_DIR}/images"
  done
}

setup_tree() {
  local mode="${1:-offline}"
  WORK="$(mktemp -d)"
  BIN="${WORK}/bin"
  FAKE_DIR="${WORK}/fake"
  WEB_ROOT="${WORK}/web"
  STATE_DIR="${WORK}/state"
  BACKUP_DIR="${WORK}/backups"
  ENV_FILE="${WORK}/env.production"
  DOCKER_LOG="${WORK}/docker.log"
  CURL_LOG="${WORK}/curl.log"
  MV_LOG="${WORK}/mv.log"
  LN_LOG="${WORK}/ln.log"
  mkdir -p "$BIN" "$FAKE_DIR" "$WEB_ROOT/releases" "$STATE_DIR" "$BACKUP_DIR"
  chmod 700 "$STATE_DIR"
  : >"$DOCKER_LOG"
  : >"$CURL_LOG"
  : >"$MV_LOG"
  : >"$LN_LOG"
  export WORK BIN FAKE_DIR WEB_ROOT STATE_DIR BACKUP_DIR ENV_FILE
  export DOCKER_LOG CURL_LOG MV_LOG LN_LOG
  export SKIP_NGINX_RELOAD=1
  export HEALTH_ATTEMPTS=2 HEALTH_INTERVAL_SECONDS=0
  export POSTGRES_READY_ATTEMPTS=3 POSTGRES_READY_INTERVAL_SECONDS=0
  export FAKE_REJECT_PULL=1 FAKE_REPO_DIGEST="" FAKE_RELEASE_OVERRIDE=""
  export FAKE_RUNNING_RELEASE="" FAKE_APP_UP_FAIL="" FAKE_APP_UP_FAIL_ON="" FAKE_HEALTH_BODY=""
  export FAKE_HEALTH_FAILS="" FAKE_DUMP_FAIL="" FAKE_DUMP_BODY=""
  export FAIL_ACTIVATE_MV="" FAIL_RELEASE_STATE_MV=""
  export FAKE_CURL_FAIL="" FAKE_CURL_BODY="" FAKE_DIAGNOSTIC_FAIL="" FAKE_PROD_NETWORK=""
  export SON_YORUM_ALLOW_LOCAL=""
  unset SON_YORUM_IMAGE SON_YORUM_ACTIVE_IMAGE SON_YORUM_PULL_POLICY LEGACY_DEPLOY_MODE || true
  unset SON_YORUM_DEPLOY_LOCK_HELD || true
  install_binaries
  write_env "$mode" "son-yorum:sha-${SHA_C}"
  export PATH="${BIN}:${ORIG_PATH}"
  export DEPLOY_MODE="$mode"
}

seed_release() {
  local id="$1"
  local image="$2"
  local previous_image="${3:-}"
  local previous_release="${4:-}"
  local current_mode="${5:-offline}"
  local previous_mode="${6:-}"
  mkdir -p "$WEB_ROOT/releases/$id"
  printf '%s\n' "{\"release\":\"${id}\"}" >"$WEB_ROOT/releases/$id/release.json"
  printf 'old\n' >"$WEB_ROOT/releases/$id/index.html"
  ln -sfn "$WEB_ROOT/releases/$id" "$WEB_ROOT/current"
  if [[ "$current_mode" == "legacy" ]]; then
    cat >"$STATE_DIR/release-state" <<EOF
current_image=${image}
current_release=${id}
previous_image=${previous_image}
previous_release=${previous_release}
EOF
  else
    cat >"$STATE_DIR/release-state" <<EOF
current_image=${image}
current_release=${id}
current_mode=${current_mode}
previous_image=${previous_image}
previous_release=${previous_release}
previous_mode=${previous_mode}
EOF
  fi
  chmod 600 "$STATE_DIR/release-state"
}

run_deploy() {
  local out="${WORK}/deploy.out"
  if ! "$ROOT/deploy/deploy.sh" "$@" >"$out" 2>&1; then
    cat "$out" >&2
    printf 'docker log:\n' >&2
    cat "$DOCKER_LOG" >&2
    die "deploy failed"
  fi
}

run_deploy_fail() {
  local out="${WORK}/deploy.out"
  local status=0
  set +e
  "$ROOT/deploy/deploy.sh" "$@" >"$out" 2>&1
  status=$?
  set -e
  if [[ "$status" == 0 ]]; then
    cat "$out" >&2
    die "deploy succeeded unexpectedly"
  fi
}

assert_consistent_image() {
  local expected="$1"
  local line=""
  if ! grep -q '^ENV ' "$DOCKER_LOG"; then
    die "compose was not invoked"
  fi
  if grep -q '^STALE ' "$DOCKER_LOG"; then
    die "stale SON_YORUM_IMAGE was visible to compose"
  fi
  while IFS= read -r line; do
    [[ "$line" == "ENV image=${expected} policy=never mode=offline" ]] || die "inconsistent image line: ${line}"
  done < <(grep '^ENV ' "$DOCKER_LOG")
}

test_unit_refs() {
  # shellcheck disable=SC1091
  source "$ROOT/deploy/lib.sh"
  [[ "${#SHA_A}" == 40 ]]
  [[ "${#DIGEST}" == 64 ]]
  DEPLOY_MODE=offline
  assert_image_ref_for_mode "$IMG_A"
  assert_image_ref_for_mode "son-yorum:${SHA_A}"
  assert_image_ref_for_mode "son-yorum@sha256:${DIGEST}"
  if (DEPLOY_MODE=offline SON_YORUM_ALLOW_LOCAL=1 assert_image_ref_for_mode "son-yorum:local"); then
    die "offline accepted a lab tag"
  fi
  if (DEPLOY_MODE=offline SON_YORUM_ALLOW_LOCAL=1 assert_image_ref_for_mode "son-yorum:latest"); then
    die "offline accepted latest"
  fi
  if (DEPLOY_MODE=offline assert_image_ref_for_mode "latest"); then
    die "offline accepted latest"
  fi
  if (DEPLOY_MODE=registry assert_image_ref_for_mode "ghcr.io/example/son-yorum:latest"); then
    die "registry accepted latest"
  fi
  if (DEPLOY_MODE=registry assert_image_ref_for_mode "son-yorum:local"); then
    die "registry accepted a local tag without the lab flag"
  fi
  (DEPLOY_MODE=registry SON_YORUM_ALLOW_LOCAL=1 assert_image_ref_for_mode "son-yorum:local")
  (DEPLOY_MODE=registry assert_image_ref_for_mode "$GHCR_A")
  (DEPLOY_MODE=registry assert_image_ref_for_mode "ghcr.io/example/son-yorum:v1.2.3")
  (DEPLOY_MODE=registry assert_image_ref_for_mode "$GHCR_DIGEST")
  assert_release_id "$SHA_A"
  if (DEPLOY_MODE=offline assert_release_id "local"); then
    die "offline accepted release id local"
  fi
  if (DEPLOY_MODE=offline SON_YORUM_ALLOW_LOCAL=1 assert_release_id "local"); then
    die "lab flag changed offline release id rules"
  fi
  if (DEPLOY_MODE=offline assert_release_id "../etc/passwd"); then
    die "path traversal release id accepted"
  fi
  if (DEPLOY_MODE=offline assert_release_id "ABCDEF"); then
    die "short release id accepted"
  fi
  (DEPLOY_MODE=registry SON_YORUM_ALLOW_LOCAL=1 assert_release_id "local")
  [[ "$(canonicalize_peer '::ffff:172.30.120.1')" == "172.30.120.1" ]]
  [[ "$(canonicalize_peer '::FFFF:10.1.2.3')" == "10.1.2.3" ]]
  assert_single_host_address "172.30.120.1"
  if assert_single_host_address "172.30.120.0/24"; then
    die "a subnet was accepted"
  fi
  if assert_single_host_address "::ffff:10.0.0.1"; then
    die "an unnormalized mapped address was accepted"
  fi
}

test_atomic_frontend() {
  setup_tree
  # shellcheck disable=SC1091
  source "$ROOT/deploy/lib.sh"
  DEPLOY_MODE=offline
  local src="${WORK}/src"
  mkdir -p "$src"
  printf '%s\n' "{\"release\":\"${SHA_A}\"}" >"$src/release.json"
  printf 'v1\n' >"$src/index.html"
  [[ "$(stage_release_tree "$SHA_A" "$src")" == "$SHA_A" ]]
  printf 'marker\n' >"$WEB_ROOT/releases/${SHA_A}/marker"
  ln -s "$WEB_ROOT/releases/${SHA_A}" "$WEB_ROOT/current"
  printf 'v2\n' >"$src/index.html"
  [[ "$(stage_release_tree "$SHA_A" "$src")" == "$SHA_A" ]]
  [[ "$(cat "$WEB_ROOT/releases/${SHA_A}/marker")" == "marker" ]]
  [[ "$(cat "$WEB_ROOT/releases/${SHA_A}/index.html")" == "v1" ]]
  [[ -L "$WEB_ROOT/current" ]]
  activate_frontend_target "$WEB_ROOT/releases/${SHA_A}"
  mkdir -p "$WEB_ROOT/releases/${SHA_B}"
  printf '%s\n' "{\"release\":\"${SHA_B}\"}" >"$WEB_ROOT/releases/${SHA_B}/release.json"
  activate_frontend_target "$WEB_ROOT/releases/${SHA_B}"
  [[ -L "$WEB_ROOT/current" ]]
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_B}")" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_A}" ]]
  grep -q -- '-Tf' "$MV_LOG"
  rm "$WEB_ROOT/current"
  mkdir "$WEB_ROOT/current"
  if activate_frontend_target "$WEB_ROOT/releases/${SHA_A}"; then
    die "activation replaced a real directory"
  fi
  [[ -d "$WEB_ROOT/current" ]]
  if (stage_release_tree "../pwned" "$src"); then
    die "stage accepted a traversal id"
  fi
  [[ ! -e "${WORK}/pwned" ]]
}

test_offline_deploy() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A"
  run_deploy "$IMG_A"
  assert_no_pull
  assert_consistent_image "$IMG_A"
  grep -q -- '--pull never' "$DOCKER_LOG"
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$IMG_A" ]]
  [[ "$current_release" == "$SHA_A" ]]
  [[ "$current_mode" == "offline" ]]
  [[ -z "$previous_image" ]]
  [[ -z "$previous_mode" ]]
  [[ -L "$WEB_ROOT/current" ]]
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  local dump=""
  dump="$(find "$BACKUP_DIR" -type f -name 'son-yorum-*.dump' -print -quit)"
  [[ -n "$dump" ]]
  [[ "$(head -c 5 "$dump")" == "PGDMP" ]]
  local dump_line=""
  local stop_line=""
  dump_line="$(grep -n 'pg_dump' "$DOCKER_LOG" | cut -d: -f1)"
  stop_line="$(grep -n ' stop ' "$DOCKER_LOG" | cut -d: -f1)"
  dump_line="${dump_line%%$'\n'*}"
  stop_line="${stop_line%%$'\n'*}"
  [[ "$dump_line" -lt "$stop_line" ]]
  grep -q -- '-Tf' "$MV_LOG"
  grep -q -- '--connect-timeout' "$CURL_LOG"
  grep -q -- '--max-time' "$CURL_LOG"
}

test_offline_digest() {
  setup_tree offline
  local ref="son-yorum@sha256:${DIGEST}"
  write_env offline "$ref"
  export FAKE_RELEASE_OVERRIDE="$SHA_A"
  export FAKE_RUNNING_RELEASE="$SHA_A"
  set_images "postgres:17-alpine" "$ref"
  run_deploy "$ref"
  assert_no_pull
  assert_consistent_image "$ref"
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$ref" ]]
  [[ "$current_release" == "$SHA_A" ]]
}

test_missing_image() {
  setup_tree offline
  set_images "postgres:17-alpine"
  run_deploy_fail "$IMG_B"
  assert_no_pull
  if find "$BACKUP_DIR" -type f -name 'son-yorum-*.dump' | grep -q .; then
    die "backup ran without a local image"
  fi
  if grep -q 'compose ' "$DOCKER_LOG"; then
    die "compose ran without a local image"
  fi
  grep -q "Refusing to pull" "$WORK/deploy.out"
}

test_missing_postgres_image() {
  setup_tree offline
  set_images "$IMG_A"
  run_deploy_fail "$IMG_A"
  assert_no_pull
  if grep -q 'compose ' "$DOCKER_LOG"; then
    die "compose ran without a local postgres image"
  fi
  if find "$BACKUP_DIR" -type f -name 'son-yorum-*.dump' | grep -q .; then
    die "backup ran without postgres"
  fi
}

test_floating_tag() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A"
  run_deploy_fail "son-yorum:latest"
  run_deploy_fail "latest"
  run_deploy_fail "ghcr.io/example/son-yorum:latest"
  [[ ! -s "$DOCKER_LOG" ]]
  grep -q "Refusing a floating tag." "$WORK/deploy.out"
}

test_invalid_release_id() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_B"
  export FAKE_RELEASE_OVERRIDE="../pwned"
  run_deploy_fail "$IMG_B"
  assert_no_pull
  if grep -q 'compose ' "$DOCKER_LOG"; then
    die "compose ran for an invalid release id"
  fi
  [[ ! -e "${WORK}/pwned" ]]
  [[ ! -e "${WEB_ROOT}/pwned" ]]
  grep -q "Refusing release id." "$WORK/deploy.out"
}

test_repeat_deploy() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  run_deploy "$IMG_A"
  run_deploy "$IMG_B"
  printf 'marker\n' >"$WEB_ROOT/releases/${SHA_B}/marker"
  : >"$DOCKER_LOG"
  run_deploy "$IMG_B"
  assert_no_pull
  [[ "$(cat "$WEB_ROOT/releases/${SHA_B}/marker")" == "marker" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_A}" ]]
  [[ -L "$WEB_ROOT/current" ]]
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_B}")" ]]
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$IMG_B" ]]
  [[ "$current_release" == "$SHA_B" ]]
  [[ "$current_mode" == "offline" ]]
  [[ "$previous_image" == "$IMG_A" ]]
  [[ "$previous_release" == "$SHA_A" ]]
  [[ "$previous_mode" == "offline" ]]
}

test_health_failure_keeps_backup() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  printf 'KEEP\n' >"$BACKUP_DIR/keep-me"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export FAKE_HEALTH_BODY=fail
  run_deploy_fail "$IMG_B"
  assert_no_pull
  [[ "$(cat "$BACKUP_DIR/keep-me")" == "KEEP" ]]
  local dump=""
  dump="$(find "$BACKUP_DIR" -type f -name 'son-yorum-*.dump' -print -quit)"
  [[ -n "$dump" && "$(head -c 5 "$dump")" == "PGDMP" ]]
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
  grep -q "ENV image=${IMG_B} policy=never mode=offline" "$DOCKER_LOG"
  grep -q "Health check failed" "$WORK/deploy.out"
  grep -q "Database migrations are not reversed." "$WORK/deploy.out"
}

test_start_failure() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export FAKE_APP_UP_FAIL=1
  run_deploy_fail "$IMG_B"
  assert_no_pull
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_A}" ]]
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
  if find "$BACKUP_DIR" -type f -name 'son-yorum-*.dump' | grep -q .; then
    :
  else
    die "pre-deploy backup is missing"
  fi
}

test_release_mismatch() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export FAKE_RUNNING_RELEASE="$SHA_A"
  run_deploy_fail "$IMG_B"
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  grep -q "does not match the candidate release" "$WORK/deploy.out"
}

test_nginx_failure() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  unset SKIP_NGINX_RELOAD
  export NGINX_LOG="${WORK}/nginx.log"
  : >"$NGINX_LOG"
  cat >"${BIN}/nginx" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${NGINX_LOG:?}"
exit 1
EOF
  chmod 755 "${BIN}/nginx"
  run_deploy_fail "$IMG_B"
  [[ -s "$NGINX_LOG" ]]
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_B}" ]]
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
}

test_offline_rollback() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  run_deploy "$IMG_A"
  run_deploy "$IMG_B"
  : >"$DOCKER_LOG"
  if ! timeout 20 "$ROOT/deploy/rollback.sh" >"$WORK/deploy.out" 2>&1; then
    cat "$WORK/deploy.out" >&2
    cat "$DOCKER_LOG" >&2
    die "rollback failed"
  fi
  assert_no_pull
  grep -q -- '--pull never' "$DOCKER_LOG"
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$IMG_A" ]]
  [[ "$current_release" == "$SHA_A" ]]
  [[ "$current_mode" == "offline" ]]
  [[ "$previous_image" == "$IMG_B" ]]
  [[ "$previous_release" == "$SHA_B" ]]
  [[ "$previous_mode" == "offline" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_A}" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_B}" ]]
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  grep -q "does not reverse database migrations" "$WORK/deploy.out"
}

test_rollback_missing_image() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  run_deploy "$IMG_A"
  run_deploy "$IMG_B"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  set_images "postgres:17-alpine" "$IMG_B"
  : >"$DOCKER_LOG"
  local status=0
  set +e
  timeout 20 "$ROOT/deploy/rollback.sh" >"$WORK/deploy.out" 2>&1
  status=$?
  set -e
  [[ "$status" != 0 && "$status" != 124 ]]
  assert_no_pull
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_B}")" ]]
  if grep -q ' stop ' "$DOCKER_LOG"; then
    die "rollback stopped the app without a local image"
  fi
}

test_concurrent_lock() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_B"
  exec 7>"$STATE_DIR/deploy.lock"
  flock -n 7
  local status=0
  set +e
  timeout 10 "$ROOT/deploy/deploy.sh" "$IMG_B" >"$WORK/deploy.out" 2>&1
  status=$?
  set -e
  [[ "$status" != 0 && "$status" != 124 ]]
  grep -q "Another deployment or rollback is running." "$WORK/deploy.out"
  [[ ! -s "$DOCKER_LOG" ]]
}

test_registry_still_pulls() {
  setup_tree registry
  write_env registry "$GHCR_A"
  export DEPLOY_MODE=registry
  export FAKE_REJECT_PULL=""
  export FAKE_REPO_DIGEST="$GHCR_DIGEST"
  export FAKE_RUNNING_RELEASE="$SHA_A"
  set_images "postgres:17-alpine" "$GHCR_A"
  run_deploy "$GHCR_A"
  grep -qx "pull ${GHCR_A}" "$DOCKER_LOG"
  if grep -q -- '--pull never' "$DOCKER_LOG"; then
    die "registry mode passed --pull never"
  fi
  local line=""
  while IFS= read -r line; do
    [[ "$line" == "ENV image=${GHCR_DIGEST} policy=missing mode=registry" ]] || die "registry image line: ${line}"
  done < <(grep '^ENV ' "$DOCKER_LOG")
  if grep -q '^STALE ' "$DOCKER_LOG"; then
    die "stale SON_YORUM_IMAGE was visible to compose"
  fi
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$GHCR_DIGEST" ]]
  [[ "$current_release" == "$SHA_A" ]]
  [[ "$current_mode" == "registry" ]]
}

test_lab_flag_stays_lab_only() {
  setup_tree registry
  write_env registry "son-yorum:local"
  export DEPLOY_MODE=registry
  export SON_YORUM_ALLOW_LOCAL=1
  export FAKE_REJECT_PULL=1
  export FAKE_RELEASE_OVERRIDE=local
  export FAKE_RUNNING_RELEASE=local
  set_images "postgres:17-alpine" "son-yorum:local"
  run_deploy "son-yorum:local"
  assert_no_pull
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_release" == "local" ]]

  setup_tree offline
  export SON_YORUM_ALLOW_LOCAL=1
  export DEPLOY_MODE=offline
  run_deploy_fail "son-yorum:local"
  [[ ! -s "$DOCKER_LOG" ]]
  grep -q "SON_YORUM_ALLOW_LOCAL does not change this." "$WORK/deploy.out"
}

test_untrusted_env_file() {
  local owner=""
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A"
  chmod 644 "$ENV_FILE" || die "fixture setup failed: chmod"
  [[ "$(stat -c '%a' "$ENV_FILE")" == "644" ]] || die "fixture setup failed: mode was not applied"
  run_deploy_fail "$IMG_A"
  [[ ! -s "$DOCKER_LOG" ]]
  grep -q "mode 600" "$WORK/deploy.out"

  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A"
  # A non-root runner cannot chown. sudo -n is only the fixture; deploy.sh stays unprivileged.
  # Check the resulting owner so a refused chown cannot fall through into a successful deploy.
  if [[ "$(id -u)" -eq 0 ]]; then
    chown 65534 "$ENV_FILE" || die "fixture setup failed: chown"
  elif ! sudo -n chown 65534 "$ENV_FILE"; then
    die "fixture setup failed: chown"
  fi
  owner="$(stat -c '%u' "$ENV_FILE")"
  [[ "$owner" == "65534" ]] || die "fixture setup failed: owner is ${owner}"
  run_deploy_fail "$IMG_A"
  [[ ! -s "$DOCKER_LOG" ]]
  if [[ "$(id -u)" -eq 0 ]]; then
    grep -q "owned by root" "$WORK/deploy.out"
  else
    grep -q "owned by the user running the deploy scripts" "$WORK/deploy.out"
  fi
}

test_untrusted_release_state() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  chmod 666 "$STATE_DIR/release-state"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  run_deploy_fail "$IMG_B"
  [[ ! -s "$DOCKER_LOG" ]]
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  grep -q "mode 600" "$WORK/deploy.out"
}

install_probe_curl() {
  cat >"${BIN}/curl" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "${CURL_LOG:?}"
if [[ "${FAKE_CURL_FAIL:-}" == "1" ]]; then
  exit 1
fi
printf '%s\n' "${FAKE_CURL_BODY:-::ffff:172.30.120.1}"
EOF
  chmod 755 "${BIN}/curl"
}

test_proxy_diagnostic_failure() {
  setup_tree offline
  install_probe_curl
  export PEER_PROBE_NODE_IMAGE="node:localtest"
  export FAKE_DIAGNOSTIC_FAIL=1
  set_images "node:localtest"
  local out=""
  out="$("$ROOT/deploy/measure-proxy-peer.sh" 2>"$WORK/probe.err")"
  printf '%s\n' "$out" | grep -qx "host-published 172.30.120.1"
  printf '%s\n' "$out" | grep -qx "container-via-published unavailable"
  printf '%s\n' "$out" | grep -qx "direct-container unavailable"
  printf '%s\n' "$out" | grep -qx "Set TRUSTED_PROXIES=172.30.120.1"
  printf '%s\n' "$out" | grep -q "Do not add"
  if printf '%s\n' "$out" | grep -q "172.30.120.20"; then
    die "container address was printed as a measurement result"
  fi
  if printf '%s\n' "$out" | grep -q "172.30.120.0/24"; then
    die "docker subnet was offered as a peer"
  fi
  grep -q "Diagnostic" "$WORK/probe.err"
  grep -q -- '--pull never' "$DOCKER_LOG"
  grep -q '127.0.0.1:' "$DOCKER_LOG"
  grep -q 'rm -f' "$DOCKER_LOG"
  grep -q 'network rm' "$DOCKER_LOG"
  assert_no_pull
}

test_proxy_cleanup_on_failure() {
  setup_tree offline
  install_probe_curl
  export PEER_PROBE_NODE_IMAGE="node:localtest"
  export FAKE_CURL_FAIL=1
  export PEER_PROBE_ATTEMPTS=1
  set_images "node:localtest"
  local status=0
  set +e
  "$ROOT/deploy/measure-proxy-peer.sh" >"$WORK/probe.out" 2>"$WORK/probe.err"
  status=$?
  set -e
  [[ "$status" != 0 ]]
  grep -q "Host-published peer measurement failed." "$WORK/probe.err"
  grep -q 'rm -f' "$DOCKER_LOG"
  grep -q 'network rm' "$DOCKER_LOG"
  assert_no_pull
}

test_proxy_prefix_rejected() {
  setup_tree offline
  install_probe_curl
  export PEER_PROBE_NODE_IMAGE="node:localtest"
  export FAKE_CURL_BODY="172.30.120.0/24"
  set_images "node:localtest"
  local status=0
  set +e
  "$ROOT/deploy/measure-proxy-peer.sh" >"$WORK/probe.out" 2>"$WORK/probe.err"
  status=$?
  set -e
  [[ "$status" != 0 ]]
  if grep -q "Set TRUSTED_PROXIES=" "$WORK/probe.out"; then
    die "a prefix was accepted as TRUSTED_PROXIES"
  fi
  grep -q 'network rm' "$DOCKER_LOG"
}

test_proxy_keeps_production_network() {
  setup_tree offline
  install_probe_curl
  export PEER_PROBE_NODE_IMAGE="node:localtest"
  export FAKE_PROD_NETWORK=1
  export FAKE_DIAGNOSTIC_FAIL=1
  set_images "node:localtest"
  "$ROOT/deploy/measure-proxy-peer.sh" >"$WORK/probe.out" 2>"$WORK/probe.err"
  if grep -q 'network rm' "$DOCKER_LOG"; then
    die "production network was removed"
  fi
  grep -q 'rm -f' "$DOCKER_LOG"
}

test_proxy_missing_node_image() {
  setup_tree offline
  install_probe_curl
  export PEER_PROBE_NODE_IMAGE="node:missing"
  set_images "node:localtest"
  local status=0
  set +e
  "$ROOT/deploy/measure-proxy-peer.sh" >"$WORK/probe.out" 2>"$WORK/probe.err"
  status=$?
  set -e
  [[ "$status" != 0 ]]
  if grep -q 'network create' "$DOCKER_LOG"; then
    die "probe created a network without a local node image"
  fi
  assert_no_pull
}

test_failed_deploy_uses_recorded_mode() {
  setup_tree offline
  set_images "postgres:17-alpine" "$GHCR_DIGEST" "$IMG_B"
  seed_release "$SHA_A" "$GHCR_DIGEST" "" "" registry
  write_env registry "stale-image:nope"
  export DEPLOY_MODE=offline
  export FAKE_HEALTH_BODY=fail
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  run_deploy_fail "$IMG_B"
  assert_no_pull
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  grep -q "ENV image=${IMG_B} policy=never mode=offline" "$DOCKER_LOG"
  grep -q "ENV image=${GHCR_DIGEST} policy=missing mode=registry" "$DOCKER_LOG"
  recovery="$(grep -B1 "ENV image=${GHCR_DIGEST} policy=missing mode=registry" "$DOCKER_LOG" | head -n 1)"
  if [[ "$recovery" == *"--pull never"* ]]; then
    die "recorded registry release was restarted with --pull never"
  fi
  if grep -q "no recorded mode" "$WORK/deploy.out"; then
    die "a recorded mode was treated as missing"
  fi
  grep -q "Health check failed" "$WORK/deploy.out"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
}

test_mode_persists_across_rollback() {
  local ghcr_b="ghcr.io/example/son-yorum:sha-${SHA_B}"
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$ghcr_b"
  run_deploy "$IMG_A"
  write_env registry "stale-image:nope"
  export DEPLOY_MODE=registry
  export FAKE_REJECT_PULL=""
  export FAKE_REPO_DIGEST="$GHCR_DIGEST"
  export FAKE_RUNNING_RELEASE="$SHA_B"
  run_deploy "$ghcr_b"
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$GHCR_DIGEST" ]]
  [[ "$current_mode" == "registry" ]]
  [[ "$previous_image" == "$IMG_A" ]]
  [[ "$previous_mode" == "offline" ]]
  unset DEPLOY_MODE
  export FAKE_REJECT_PULL=1
  export FAKE_RUNNING_RELEASE=""
  : >"$DOCKER_LOG"
  if ! timeout 20 "$ROOT/deploy/rollback.sh" >"$WORK/deploy.out" 2>&1; then
    cat "$WORK/deploy.out" >&2
    cat "$DOCKER_LOG" >&2
    die "rollback failed"
  fi
  assert_no_pull
  grep -q -- '--pull never' "$DOCKER_LOG"
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$IMG_A" ]]
  [[ "$current_mode" == "offline" ]]
  [[ "$previous_image" == "$GHCR_DIGEST" ]]
  [[ "$previous_mode" == "registry" ]]
  if grep -q '^STALE ' "$DOCKER_LOG"; then
    die "stale SON_YORUM_IMAGE was visible to compose"
  fi
  if grep -q "stale-image:nope" "$DOCKER_LOG"; then
    die "stale env image was used"
  fi
}

test_stale_env_and_compose_wrapper() {
  if grep -q 'SON_YORUM_IMAGE' "$ROOT/docker-compose.production.yml"; then
    die "compose file still interpolates SON_YORUM_IMAGE"
  fi
  grep -q 'SON_YORUM_ACTIVE_IMAGE:?' "$ROOT/docker-compose.production.yml"
  if grep -Eq '^SON_YORUM_IMAGE=' "$ROOT/deploy/env.production.example"; then
    die "template still persists an image reference"
  fi
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A"
  local status=0
  set +e
  "$ROOT/deploy/compose.sh" ps >"$WORK/compose.out" 2>&1
  status=$?
  set -e
  [[ "$status" != 0 ]]
  grep -q "No active image is recorded" "$WORK/compose.out"
  [[ ! -s "$DOCKER_LOG" ]]
  run_deploy "$IMG_A"
  write_env registry "stale-image:nope"
  unset DEPLOY_MODE
  : >"$DOCKER_LOG"
  "$ROOT/deploy/compose.sh" ps >"$WORK/compose.out" 2>&1
  assert_no_pull
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
  if grep -q "stale-image:nope\|stale-active:nope" "$DOCKER_LOG"; then
    die "compose wrapper used the env file image"
  fi
  if grep -q '^STALE ' "$DOCKER_LOG"; then
    die "stale SON_YORUM_IMAGE was visible to compose"
  fi
}

test_legacy_release_state() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A" "" "" legacy
  write_env registry "stale-image:nope"
  export DEPLOY_MODE=registry
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  local status=0
  set +e
  "$ROOT/deploy/compose.sh" ps >"$WORK/compose.out" 2>&1
  status=$?
  set -e
  [[ "$status" != 0 ]]
  grep -q "no current_mode" "$WORK/compose.out"
  [[ ! -s "$DOCKER_LOG" ]]
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  if ! LEGACY_DEPLOY_MODE=offline "$ROOT/deploy/backup.sh" >"$WORK/backup.out" 2>"$WORK/backup.err"; then
    cat "$WORK/backup.err" >&2
    die "legacy backup failed"
  fi
  assert_no_pull
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
  grep -q "LEGACY_DEPLOY_MODE=offline" "$WORK/backup.err"
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  : >"$DOCKER_LOG"
  export FAKE_HEALTH_BODY=fail
  export DEPLOY_MODE=offline
  run_deploy_fail "$IMG_B"
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  grep -q "no recorded mode" "$WORK/deploy.out"
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
  seed_release "$SHA_B" "$IMG_B" "$IMG_A" "$SHA_A" legacy
  mkdir -p "$WEB_ROOT/releases/$SHA_A"
  printf '%s\n' "{\"release\":\"${SHA_A}\"}" >"$WEB_ROOT/releases/${SHA_A}/release.json"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export DEPLOY_MODE=registry
  set +e
  timeout 20 "$ROOT/deploy/rollback.sh" >"$WORK/rollback.out" 2>&1
  status=$?
  set -e
  [[ "$status" != 0 && "$status" != 124 ]]
  grep -q "no previous_mode" "$WORK/rollback.out"
  grep -q "env file is not used" "$WORK/rollback.out"
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  unset DEPLOY_MODE
  export FAKE_HEALTH_BODY=""
  export FAKE_RUNNING_RELEASE=""
  : >"$DOCKER_LOG"
  if ! timeout 20 env LEGACY_DEPLOY_MODE=offline "$ROOT/deploy/rollback.sh" >"$WORK/rollback.out" 2>&1; then
    cat "$WORK/rollback.out" >&2
    cat "$DOCKER_LOG" >&2
    die "legacy rollback failed"
  fi
  assert_no_pull
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$IMG_A" ]]
  [[ "$current_mode" == "offline" ]]
  [[ "$previous_image" == "$IMG_B" ]]
  [[ -z "$previous_mode" ]]
}

test_backup_archive_rejects_corrupt() {
  local dump=""
  # shellcheck disable=SC1091
  source "$ROOT/deploy/lib.sh"
  dump="${TMPDIR:-/tmp}/son-yorum-backup-$$.dump"
  printf 'PGDMP' >"$dump"
  assert_backup_archive "$dump"
  printf 'XXXX' >"$dump"
  if (assert_backup_archive "$dump"); then
    rm -f -- "$dump"
    die "corrupt backup was accepted"
  fi
  printf 'PG' >"$dump"
  if (assert_backup_archive "$dump"); then
    rm -f -- "$dump"
    die "short backup was accepted"
  fi
  rm -f -- "$dump"
  if (assert_backup_archive "${dump}-missing"); then
    die "missing backup was accepted"
  fi
}

test_backup_failure_before_stop() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  export FAKE_DUMP_FAIL=1
  run_deploy_fail "$IMG_B"
  if grep -q ' stop ' "$DOCKER_LOG"; then
    die "application was stopped after a backup failure"
  fi
  grep -q "pg_dump failed" "$WORK/deploy.out"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
}

test_corrupt_backup_before_stop() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  export FAKE_DUMP_BODY=NOT_A_DUMP
  run_deploy_fail "$IMG_B"
  if grep -q ' stop ' "$DOCKER_LOG"; then
    die "application was stopped after a corrupt backup"
  fi
  grep -q "custom-format archive" "$WORK/deploy.out"
}

test_recovery_after_health_failure() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export FAKE_HEALTH_FAILS=2
  run_deploy_fail "$IMG_B"
  assert_no_pull
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ -d "$WEB_ROOT/releases/${SHA_A}" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_B}" ]]
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  grep -q "Health check failed" "$WORK/deploy.out"
  grep -q "DEPLOYMENT_FAILED_RECOVERY_OK" "$WORK/deploy.out"
  grep -q "Database migrations are not reversed." "$WORK/deploy.out"
  if grep -q "ROLLBACK_FAILED" "$WORK/deploy.out"; then
    die "successful recovery was reported as a failed rollback"
  fi
  # shellcheck disable=SC1090,SC1091
  source "$STATE_DIR/release-state"
  [[ "$current_image" == "$IMG_A" ]]
  [[ "$current_release" == "$SHA_A" ]]
}

test_failed_rollback() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export FAKE_HEALTH_BODY=fail
  export FAKE_APP_UP_FAIL_ON=2
  run_deploy_fail "$IMG_B"
  grep -q "ROLLBACK_FAILED" "$WORK/deploy.out"
  if grep -q "DEPLOYMENT_FAILED_RECOVERY_OK" "$WORK/deploy.out"; then
    die "failed rollback was reported as recovery"
  fi
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
}

test_release_state_write_failure() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export FAIL_RELEASE_STATE_MV=1
  run_deploy_fail "$IMG_B"
  grep -q "Release-state persistence failed." "$WORK/deploy.out"
  grep -q "DEPLOYMENT_FAILED_RECOVERY_OK" "$WORK/deploy.out"
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_A}" ]]
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
}

test_frontend_activation_failure() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_A" "$IMG_A"
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  export FAIL_ACTIVATE_MV=1
  run_deploy_fail "$IMG_B"
  grep -q "Frontend activation failed." "$WORK/deploy.out"
  grep -q "DEPLOYMENT_FAILED_RECOVERY_OK" "$WORK/deploy.out"
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  [[ "$(readlink -f "$WEB_ROOT/current")" == "$(readlink -f "$WEB_ROOT/releases/${SHA_A}")" ]]
  [[ -d "$WEB_ROOT/releases/${SHA_B}" ]]
}

test_rollback_respects_lock() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A" "$IMG_B"
  seed_release "$SHA_B" "$IMG_B" "$IMG_A" "$SHA_A" offline offline
  mkdir -p "$WEB_ROOT/releases/$SHA_A"
  printf '%s\n' "{\"release\":\"${SHA_A}\"}" >"$WEB_ROOT/releases/${SHA_A}/release.json"
  exec 8>"$STATE_DIR/deploy.lock"
  flock -n 8
  local status=0
  set +e
  timeout 10 "$ROOT/deploy/rollback.sh" >"$WORK/deploy.out" 2>&1
  status=$?
  set -e
  [[ "$status" != 0 && "$status" != 124 ]]
  grep -q "Another deployment or rollback is running." "$WORK/deploy.out"
  [[ ! -s "$DOCKER_LOG" ]]
}

test_reentrant_lock() {
  setup_tree offline
  # shellcheck disable=SC1091
  source "$ROOT/deploy/lib.sh"
  acquire_deploy_lock
  acquire_deploy_lock
  [[ -e /proc/self/fd/9 ]]
}

test_backup_and_restore_use_release_state() {
  setup_tree offline
  set_images "postgres:17-alpine" "$IMG_A"
  run_deploy "$IMG_A"
  write_env registry "stale-image:nope"
  unset DEPLOY_MODE
  cp "$STATE_DIR/release-state" "$WORK/state.before"
  : >"$DOCKER_LOG"
  local dump=""
  if ! dump="$("$ROOT/deploy/backup.sh" 2>"$WORK/backup.err")"; then
    cat "$WORK/backup.err" >&2
    die "backup failed"
  fi
  [[ -f "$dump" ]]
  [[ "$(head -c 5 "$dump")" == "PGDMP" ]]
  assert_no_pull
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
  if grep -q "stale-image:nope\|stale-active:nope" "$DOCKER_LOG"; then
    die "backup used the env file image"
  fi
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
  : >"$DOCKER_LOG"
  if ! CONFIRM_RESTORE=restore-into-son_yorum_restore_drill \
    "$ROOT/deploy/restore.sh" "$dump" son_yorum_restore_drill >"$WORK/restore.out" 2>"$WORK/restore.err"; then
    cat "$WORK/restore.out" "$WORK/restore.err" >&2
    die "restore failed"
  fi
  grep -q "Restored into son_yorum_restore_drill" "$WORK/restore.out"
  assert_no_pull
  grep -q "ENV image=${IMG_A} policy=never mode=offline" "$DOCKER_LOG"
  if grep -q "stale-image:nope\|stale-active:nope" "$DOCKER_LOG"; then
    die "restore used the env file image"
  fi
  cmp "$STATE_DIR/release-state" "$WORK/state.before"
}

if ! command -v flock >/dev/null 2>&1; then
  echo "flock is required" >&2
  exit 1
fi

run_test "unit refs and addresses" test_unit_refs
run_test "atomic frontend publish" test_atomic_frontend
run_test "first offline deploy" test_offline_deploy
run_test "offline digest" test_offline_digest
run_test "missing local image" test_missing_image
run_test "missing postgres image" test_missing_postgres_image
run_test "floating tag" test_floating_tag
run_test "invalid release id" test_invalid_release_id
run_test "repeat deploy" test_repeat_deploy
run_test "health failure keeps backup" test_health_failure_keeps_backup
run_test "start failure" test_start_failure
run_test "release mismatch" test_release_mismatch
run_test "nginx failure" test_nginx_failure
run_test "offline rollback" test_offline_rollback
run_test "rollback missing image" test_rollback_missing_image
run_test "concurrent lock" test_concurrent_lock
run_test "registry still pulls" test_registry_still_pulls
run_test "lab flag stays lab only" test_lab_flag_stays_lab_only
run_test "untrusted env file" test_untrusted_env_file
run_test "untrusted release state" test_untrusted_release_state
run_test "proxy diagnostic failure" test_proxy_diagnostic_failure
run_test "proxy cleanup on failure" test_proxy_cleanup_on_failure
run_test "proxy prefix rejected" test_proxy_prefix_rejected
run_test "proxy keeps production network" test_proxy_keeps_production_network
run_test "proxy missing node image" test_proxy_missing_node_image
run_test "failed deploy uses recorded mode" test_failed_deploy_uses_recorded_mode
run_test "mode persists across rollback" test_mode_persists_across_rollback
run_test "stale env and compose wrapper" test_stale_env_and_compose_wrapper
run_test "legacy release state" test_legacy_release_state
run_test "backup archive integrity" test_backup_archive_rejects_corrupt
run_test "backup failure before stop" test_backup_failure_before_stop
run_test "corrupt backup before stop" test_corrupt_backup_before_stop
run_test "recovery after health failure" test_recovery_after_health_failure
run_test "failed rollback" test_failed_rollback
run_test "release-state write failure" test_release_state_write_failure
run_test "frontend activation failure" test_frontend_activation_failure
run_test "rollback respects lock" test_rollback_respects_lock
run_test "reentrant deploy lock" test_reentrant_lock
run_test "backup and restore use release state" test_backup_and_restore_use_release_state

printf 'Passed %s, failed %s\n' "$passed" "$failed"
[[ "$failed" == 0 ]]
