#!/usr/bin/env bash
# Covers the production entrypoint, publish guard, smoke classification, and deploy glue.
# Run on Linux with flock: bash deploy/test/production-cd.test.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SHA_A="$(printf 'a%.0s' {1..40})"
SHA_B="$(printf 'b%.0s' {1..40})"
IMAGE_A="sha256:$(printf '1%.0s' {1..64})"
IMAGE_B="sha256:$(printf '2%.0s' {1..64})"
MANIFEST_A="sha256:$(printf '3%.0s' {1..64})"
SUM_OTHER="$(printf '4%.0s' {1..64})"
DESCRIPTOR_A="sha256:$(printf '5%.0s' {1..64})"
DESCRIPTOR_B="sha256:$(printf '6%.0s' {1..64})"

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

run_fail() {
  local status=0
  set +e
  "$@" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  if [[ "$status" -eq 0 ]]; then
    cat "$WORK/out" "$WORK/err" >&2
    die "command succeeded unexpectedly"
  fi
  printf '%s\n' "$status"
}

new_work() {
  WORK="$(mktemp -d)"
  mkdir -p "$WORK/staging" "$WORK/state" "$WORK/intake" "$WORK/bin"
  chmod 700 "$WORK/staging" "$WORK/state" "$WORK/intake"
  printf 'installed\n' >"$WORK/deploy-authorization"
  chmod 600 "$WORK/deploy-authorization"
  : >"$WORK/docker.log"
  : >"$WORK/receipt"
  export WORK
  export SON_YORUM_ENTRY_TEST=1
  export SON_YORUM_TEST_ROOT="$WORK"
  export SON_YORUM_TEST_DOCKER="$WORK/bin/docker"
  export DOCKER_LOG="$WORK/docker.log"
  export FAKE_DIR="$WORK/fake"
  mkdir -p "$FAKE_DIR"
  export PATH="/usr/bin:/bin"
  unset SON_YORUM_DEPLOY_LOCK_HELD || true
  unset SON_YORUM_TEST_PROBES || true
  unset FAKE_LOAD_FAIL FAKE_LOAD_LINE FAKE_PRELOAD_ID FAKE_MOVE_POSTGRES || true
  unset FAKE_POSTGRES_ID FAKE_POSTGRES_MOVED_ID FAKE_ARCH FAKE_OS FAKE_RELEASE || true
  unset FAKE_DEPLOY_TRANSPORT FAKE_PROBE_TRANSPORT FAKE_SCP_FAIL FAKE_LOCAL_HEALTH || true
  unset FAKE_DEPLOY_RESULT FAKE_DEPLOY_STATUS FAKE_PUBLIC FAKE_UNRELATED || true
  unset SON_YORUM_DEPLOY_AUTHORIZATION COMMIT_SHA ARCHIVE_DIR || true
  unset GCP_PROJECT GCP_ZONE GCP_INSTANCE PUBLIC_BASE UNRELATED_URL || true
}

install_entry_docker() {
  cat >"$WORK/bin/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "${DOCKER_LOG:?}"
cmd="${1:-}"
sub="${2:-}"
target="${*: -1}"
case "$cmd" in
  load)
    cat >/dev/null
    if [[ "${FAKE_MOVE_POSTGRES:-}" == "1" ]]; then
      : >"${FAKE_DIR:?}/postgres-moved"
    fi
    if [[ "${FAKE_LOAD_FAIL:-}" == "1" ]]; then
      echo "load failed" >&2
      exit 1
    fi
    if [[ -n "${FAKE_LOAD_LINE:-}" ]]; then
      printf '%s\n' "$FAKE_LOAD_LINE"
    else
      printf 'Loaded image: son-yorum:sha-%s\n' "${EXPECTED_SHA:?}"
    fi
    : >"${FAKE_DIR:?}/loaded"
    ;;
  save)
    gzip -dc "${FAKE_SAVE_ARCHIVE:?}"
    ;;
  image)
    if [[ "$sub" == "rm" ]]; then
      : >"${FAKE_DIR:?}/removed-tag"
      exit 0
    fi
    if [[ "$sub" == "inspect" ]]; then
      if [[ "$target" == "postgres:17-alpine" ]]; then
        if [[ -f "${FAKE_DIR}/postgres-moved" ]]; then
          printf '%s\n' "${FAKE_POSTGRES_MOVED_ID:?}"
          exit 0
        fi
        if [[ -n "${FAKE_POSTGRES_ID:-}" ]]; then
          printf '%s\n' "$FAKE_POSTGRES_ID"
          exit 0
        fi
        exit 1
      fi
      if [[ "$target" == sha256:* ]]; then
        printf '%s\n' "$target"
        exit 0
      fi
      if [[ ! -f "${FAKE_DIR}/loaded" ]]; then
        if [[ -n "${FAKE_PRELOAD_ID:-}" && "$target" == "son-yorum:sha-${EXPECTED_SHA:?}" ]]; then
          printf '%s\n' "$FAKE_PRELOAD_ID"
          exit 0
        fi
        exit 1
      fi
      if [[ "$*" == *".Id}}"* ]]; then
        printf '%s\n' "${FAKE_IMAGE_ID:?}"
      elif [[ "$*" == *"Architecture"* ]]; then
        printf '%s\n' "${FAKE_ARCH:-amd64}"
      elif [[ "$*" == *".Os}}"* ]]; then
        printf '%s\n' "${FAKE_OS:-linux}"
      elif [[ "$*" == *"RepoTags"* ]]; then
        printf '["son-yorum:sha-%s"]\n' "${EXPECTED_SHA:?}"
      else
        echo "unexpected inspect" >&2
        exit 1
      fi
      exit 0
    fi
    exit 0
    ;;
  create)
    if [[ "$*" != *"--pull never"* ]]; then
      echo "create without --pull never" >&2
      exit 1
    fi
    printf '%s\n' "cid-entry"
    ;;
  cp)
    if [[ "${2:-}" == *":/app/RELEASE" ]]; then
      printf '%s\n' "${FAKE_RELEASE:-$EXPECTED_SHA}" >"${3:?}"
      exit 0
    fi
    echo "unexpected cp" >&2
    exit 1
    ;;
  rm | tag)
    exit 0
    ;;
  *)
    echo "unexpected docker command: $*" >&2
    exit 1
    ;;
esac
EOF
  cat >"$WORK/deploy.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
if [[ ! -s "$WORK/state/config-digests/${SHA_A}" ]]; then
  echo "image identity was not persisted before production mutation" >&2
  exit 1
fi
printf '%s\n' "\$*" > "$WORK/receipt"
printf '%s\n' "\${DEPLOY_MODE:-}" >> "$WORK/receipt"
if [[ "\${DEPLOY_MODE:-}" != "offline" ]]; then
  echo "mode was \${DEPLOY_MODE:-empty}" >&2
  exit 1
fi
if [[ "\${1:-}" != "son-yorum:sha-${SHA_A}" ]]; then
  echo "unexpected image \${1:-}" >&2
  exit 1
fi
exit 0
EOF
  cat >"$WORK/rollback.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
# acquire_deploy_lock reuses fd 9 when SON_YORUM_DEPLOY_LOCK_HELD=1. Do not use
# flock -n on the path: the same process can obtain another Linux flock.
if [[ "\${SON_YORUM_DEPLOY_LOCK_HELD:-}" != "1" || ! -e /proc/self/fd/9 ]]; then
  echo "rollback ran without the deployment lock" >&2
  exit 1
fi
printf '%s\n' "rollback" > "$WORK/rollback-receipt"
exit 0
EOF
  chmod 755 "$WORK/bin/docker" "$WORK/deploy.sh" "$WORK/rollback.sh"
}

write_archive() {
  local arch="${1:-amd64}"
  local layout="${2:-legacy}"
  local salt="${3:-fixture}"
  local mutate="${4:-none}"
  ARCHIVE_IMAGE_ID="$(python3 "$ROOT/deploy/test/build-fixture-archive.py" \
    --output "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --arch "$arch" \
    --layout "$layout" \
    --salt "$salt" \
    --mutate "$mutate")"
  ARCHIVE_SUM="$(sha256sum "$WORK/staging/son-yorum-${SHA_A}.tar.gz" | awk '{ print $1 }')"
  FAKE_SAVE_ARCHIVE="$WORK/staging/son-yorum-${SHA_A}.tar.gz"
  export ARCHIVE_SUM ARCHIVE_IMAGE_ID FAKE_SAVE_ARCHIVE
}

entry_env() {
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="${ARCHIVE_IMAGE_ID:-$IMAGE_A}"
  export FAKE_ARCH="${FAKE_ARCH:-amd64}"
  export FAKE_OS="${FAKE_OS:-linux}"
  export FAKE_RELEASE="${FAKE_RELEASE:-$SHA_A}"
  export FAKE_LOAD_FAIL="${FAKE_LOAD_FAIL:-}"
  export FAKE_LOAD_LINE="${FAKE_LOAD_LINE:-}"
}

run_entry() {
  entry_env
  "$ROOT/deploy/production-entry.sh" "$@" >"$WORK/out" 2>"$WORK/err"
}

assert_no_pull() {
  if grep -Eq '(^|[[:space:]])pull([[:space:]]|$)' "$DOCKER_LOG"; then
    cat "$DOCKER_LOG" >&2
    die "docker pull was invoked"
  fi
}

assert_no_receipt() {
  if [[ -s "$WORK/receipt" ]]; then
    cat "$WORK/receipt" >&2
    die "deploy.sh was invoked"
  fi
}

test_entry_success() {
  new_work
  install_entry_docker
  write_archive
  printf 'marker\n' >"$WORK/marker"
  cat >"$WORK/staging/evil.sh" <<EOF
#!/usr/bin/env bash
rm -f -- "$WORK/marker"
EOF
  chmod 755 "$WORK/staging/evil.sh"
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID"
  assert_no_pull
  grep -q '^load$' "$DOCKER_LOG" || grep -q '^load ' "$DOCKER_LOG"
  [[ "$(sed -n '1p' "$WORK/receipt")" == "son-yorum:sha-${SHA_A}" ]]
  [[ "$(sed -n '2p' "$WORK/receipt")" == "offline" ]]
  [[ "$(tr -d '\n' <"$WORK/state/config-digests/${SHA_A}")" == "$ARCHIVE_IMAGE_ID" ]]
  [[ ! -e "$WORK/rollback-receipt" ]]
  [[ "$(cat "$WORK/marker")" == "marker" ]]
  grep -q "Loaded son-yorum:sha-${SHA_A}" "$WORK/err"
}

test_entry_production_registry_annotations() {
  new_work
  install_entry_docker
  write_archive amd64 oci production-annotations docker29-production-annotations
  export FAKE_PRELOAD_ID="$DESCRIPTOR_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" "$DESCRIPTOR_A"
  [[ "$(grep -c "^save son-yorum:sha-${SHA_A}$" "$DOCKER_LOG")" == 2 ]]
  [[ "$(sed -n '1p' "$WORK/receipt")" == "son-yorum:sha-${SHA_A}" ]]
  [[ "$(grep -Fc -- "--allowed-image-reference \"\$trusted_production_reference\"" "$ROOT/deploy/production-entry.sh")" == 3 ]]
  grep -Fq "trusted_production_reference=\"ghcr.io/sevilayerkan/son-yorum:sha-\${sha}\"" \
    "$ROOT/deploy/production-entry.sh"

  new_work
  install_entry_docker
  write_archive amd64 oci unrelated-incoming docker29-post-push-annotations
  run_fail "$ROOT/deploy/production-entry.sh" \
    "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "unexpected image reference" "$WORK/err"
  assert_no_receipt

  new_work
  install_entry_docker
  write_archive amd64 oci shared-annotations docker29-production-annotations
  local expected_config="$ARCHIVE_IMAGE_ID"
  python3 "$ROOT/deploy/test/build-fixture-archive.py" \
    --output "$WORK/unrelated-save.tar.gz" \
    --sha "$SHA_A" \
    --layout oci \
    --salt shared-annotations \
    --mutate docker29-post-push-annotations >/dev/null
  export FAKE_SAVE_ARCHIVE="$WORK/unrelated-save.tar.gz"
  export FAKE_PRELOAD_ID="$DESCRIPTOR_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  run_fail "$ROOT/deploy/production-entry.sh" \
    "$SHA_A" "$ARCHIVE_SUM" "$expected_config" "$DESCRIPTOR_A" >/dev/null
  grep -q "unexpected image reference" "$WORK/err"
  grep -q "Refusing a local tag that already points at a different image" "$WORK/err"
  assert_no_receipt

  new_work
  install_entry_docker
  write_archive amd64 oci shared-loaded-annotations docker29-production-annotations
  expected_config="$ARCHIVE_IMAGE_ID"
  python3 "$ROOT/deploy/test/build-fixture-archive.py" \
    --output "$WORK/unrelated-save.tar.gz" \
    --sha "$SHA_A" \
    --layout oci \
    --salt shared-loaded-annotations \
    --mutate docker29-post-push-annotations >/dev/null
  export FAKE_SAVE_ARCHIVE="$WORK/unrelated-save.tar.gz"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  run_fail "$ROOT/deploy/production-entry.sh" \
    "$SHA_A" "$ARCHIVE_SUM" "$expected_config" "$DESCRIPTOR_A" >/dev/null
  grep -q "unexpected image reference" "$WORK/err"
  grep -q "Config digest does not match the loaded image" "$WORK/err"
  assert_no_receipt
}

test_entry_distinct_descriptor_and_config() {
  new_work
  install_entry_docker
  write_archive amd64 oci descriptor-config
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" "$DESCRIPTOR_A"
  [[ "$ARCHIVE_IMAGE_ID" != "$DESCRIPTOR_A" ]]
  [[ "$(tr -d '\n' <"$WORK/state/config-digests/${SHA_A}")" == "$ARCHIVE_IMAGE_ID" ]]
  grep -q '^load$' "$DOCKER_LOG" || grep -q '^load ' "$DOCKER_LOG"
}

test_entry_cross_store_descriptor_change() {
  new_work
  install_entry_docker
  write_archive amd64 oci cross-store
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_B"
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" "$DESCRIPTOR_A"
  [[ "$ARCHIVE_IMAGE_ID" != "$DESCRIPTOR_A" && "$ARCHIVE_IMAGE_ID" != "$DESCRIPTOR_B" ]]
  grep -q "save son-yorum:sha-${SHA_A}" "$DOCKER_LOG"
  [[ "$(tr -d '\n' <"$WORK/state/config-digests/${SHA_A}")" == "$ARCHIVE_IMAGE_ID" ]]
}

test_entry_rejects_reported_id_bypass() {
  new_work
  install_entry_docker
  write_archive amd64 oci expected
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  local expected_config="$ARCHIVE_IMAGE_ID"
  python3 "$ROOT/deploy/test/build-fixture-archive.py" \
    --output "$WORK/wrong-save.tar.gz" \
    --sha "$SHA_A" \
    --layout oci \
    --salt wrong-save >/dev/null
  export FAKE_SAVE_ARCHIVE="$WORK/wrong-save.tar.gz"
  run_fail "$ROOT/deploy/production-entry.sh" \
    "$SHA_A" "$ARCHIVE_SUM" "$expected_config" "$DESCRIPTOR_A" >/dev/null
  grep -q "Config digest does not match the loaded image" "$WORK/err"
  assert_no_receipt

  new_work
  install_entry_docker
  write_archive amd64 oci expected-existing
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  export FAKE_PRELOAD_ID="$DESCRIPTOR_A"
  expected_config="$ARCHIVE_IMAGE_ID"
  python3 "$ROOT/deploy/test/build-fixture-archive.py" \
    --output "$WORK/wrong-existing.tar.gz" \
    --sha "$SHA_A" \
    --layout oci \
    --salt wrong-existing >/dev/null
  export FAKE_SAVE_ARCHIVE="$WORK/wrong-existing.tar.gz"
  run_fail "$ROOT/deploy/production-entry.sh" \
    "$SHA_A" "$ARCHIVE_SUM" "$expected_config" "$DESCRIPTOR_A" >/dev/null
  grep -q "local tag that already points at a different image" "$WORK/err"
  [[ ! -f "$FAKE_DIR/loaded" ]]
  assert_no_receipt
}

test_legacy_migration_requires_verified_link() {
  new_work
  install_entry_docker
  write_archive amd64 oci legacy-unverified
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  mkdir -p "$WORK/state/image-ids"
  chmod 700 "$WORK/state/image-ids"
  printf '%s\n' "$DESCRIPTOR_A" >"$WORK/state/image-ids/${SHA_A}"
  chmod 600 "$WORK/state/image-ids/${SHA_A}"
  run_fail "$ROOT/deploy/production-entry.sh" \
    "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" "$DESCRIPTOR_A" >/dev/null
  grep -q "existing image id" "$WORK/err"
  [[ ! -f "$FAKE_DIR/loaded" ]]

  new_work
  install_entry_docker
  write_archive amd64 oci legacy-verified
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  export FAKE_PRELOAD_ID="$DESCRIPTOR_A"
  mkdir -p "$WORK/state/image-ids"
  chmod 700 "$WORK/state/image-ids"
  printf '%s\n' "$DESCRIPTOR_A" >"$WORK/state/image-ids/${SHA_A}"
  chmod 600 "$WORK/state/image-ids/${SHA_A}"
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" "$DESCRIPTOR_B"
  [[ "$(tr -d '\n' <"$WORK/state/config-digests/${SHA_A}")" == "$ARCHIVE_IMAGE_ID" ]]
}

test_missing_archive() {
  new_work
  install_entry_docker
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$SUM_OTHER" "$IMAGE_A" >/dev/null
  grep -q "Archive is missing." "$WORK/err"
  assert_no_receipt
}

test_corrupt_checksum() {
  new_work
  install_entry_docker
  write_archive
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$SUM_OTHER" "$IMAGE_A" >/dev/null
  grep -q "Archive checksum does not match." "$WORK/err"
  assert_no_receipt
  if [[ -f "$FAKE_DIR/loaded" ]]; then
    die "docker load ran for a corrupt checksum"
  fi
}

test_invalid_sha() {
  new_work
  run_fail "$ROOT/deploy/production-entry.sh" "ABCDEF" "$SUM_OTHER" "$IMAGE_A" >/dev/null
  grep -q "40 lowercase hex" "$WORK/err"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$SUM_OTHER" "$IMAGE_A" "$IMAGE_A" "extra" >/dev/null
  grep -q "Usage:" "$WORK/err"
}

test_image_id_mismatch() {
  new_work
  install_entry_docker
  write_archive
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$IMAGE_B"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >/dev/null
  grep -q "Config digest does not match" "$WORK/err"
  if [[ -f "$FAKE_DIR/loaded" ]]; then
    die "docker load ran before the archive image id matched"
  fi
  assert_no_receipt
}

test_existing_sha_conflict() {
  new_work
  install_entry_docker
  write_archive
  mkdir -p "$WORK/state/image-ids"
  chmod 700 "$WORK/state/image-ids"
  printf '%s\n' "$IMAGE_B" >"$WORK/state/image-ids/${SHA_A}"
  chmod 600 "$WORK/state/image-ids/${SHA_A}"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "existing image id" "$WORK/err"
  if [[ -f "$FAKE_DIR/loaded" ]]; then
    die "docker load ran for a conflicting image id"
  fi
  assert_no_receipt
}

test_symlink_and_hardlink() {
  new_work
  install_entry_docker
  printf 'secret\n' >"$WORK/secret"
  ln -s "$WORK/secret" "$WORK/staging/son-yorum-${SHA_A}.tar.gz"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$SUM_OTHER" "$IMAGE_A" >/dev/null
  grep -q "Refusing a symlink" "$WORK/err"
  [[ "$(cat "$WORK/secret")" == "secret" ]]
  assert_no_receipt
  rm -f "$WORK/staging/son-yorum-${SHA_A}.tar.gz"
  write_archive
  ln "$WORK/staging/son-yorum-${SHA_A}.tar.gz" "$WORK/staging/extra-link"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >/dev/null
  grep -q "hardlinked" "$WORK/err"
  assert_no_receipt
}

test_concurrent_entry() {
  new_work
  install_entry_docker
  write_archive
  exec 7>"$WORK/state/deploy.lock"
  flock -n 7
  local status=0
  set +e
  timeout 10 "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -ne 0 && "$status" -ne 124 ]]
  grep -q "Another deployment or rollback is running." "$WORK/err"
  assert_no_receipt
}

test_authorization_and_repository_copy() {
  new_work
  rm -f "$WORK/deploy-authorization"
  install_entry_docker
  write_archive
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >/dev/null
  grep -q "Deploy authorization is not installed." "$WORK/err"
  assert_no_receipt
  run_fail "$ROOT/deploy/production-entry.sh" >/dev/null
  if [[ -z "${SON_YORUM_ENTRY_TEST:-}" ]]; then
    die "fixture lost test mode"
  fi
  status="$(
    unset SON_YORUM_ENTRY_TEST
    set +e
    "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >"$WORK/out" 2>"$WORK/err"
    printf '%s' "$?"
  )"
  [[ "$status" != "0" ]]
  grep -q "repository copy" "$WORK/err"
}

test_rollback_rejects_arguments() {
  new_work
  run_fail "$ROOT/deploy/production-rollback.sh" "$SHA_A" >/dev/null
  grep -q "does not accept arguments" "$WORK/err"
  rm -f "$WORK/deploy-authorization"
  # Provide a fixture rollback script so trust checks reach authorization.
  printf '%s\n' '#!/usr/bin/env bash' 'exit 0' >"$WORK/rollback.sh"
  chmod 755 "$WORK/rollback.sh"
  run_fail "$ROOT/deploy/production-rollback.sh" >/dev/null
  grep -q "Deploy authorization is not installed." "$WORK/err"
}

test_release_inside_image_mismatch() {
  new_work
  install_entry_docker
  write_archive
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$ARCHIVE_IMAGE_ID"
  export FAKE_RELEASE="$SHA_B"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "/app/RELEASE does not match" "$WORK/err"
  assert_no_receipt
  assert_no_pull
}

test_arch_rejected() {
  new_work
  install_entry_docker
  write_archive arm64
  export EXPECTED_SHA="$SHA_A"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "linux/amd64" "$WORK/err"
  if [[ -f "$FAKE_DIR/loaded" ]]; then
    die "docker load ran for a non-amd64 archive"
  fi
  assert_no_receipt
}

test_stale_source() {
  new_work
  if "$ROOT/deploy/ci/assert-production-source.sh" push refs/heads/main "$SHA_A" "" sevilayerkan/son-yorum "$SHA_B" >"$WORK/out" 2>"$WORK/err"; then
    die "stale commit was accepted"
  fi
  grep -q "Refusing stale commit" "$WORK/err"
  "$ROOT/deploy/ci/assert-production-source.sh" push refs/heads/main "$SHA_A" "" sevilayerkan/son-yorum "$SHA_A"
  if "$ROOT/deploy/ci/assert-production-source.sh" pull_request refs/heads/main "$SHA_A" feature sevilayerkan/son-yorum "$SHA_A" >"$WORK/out" 2>"$WORK/err"; then
    die "a pull request event was accepted"
  fi
  if "$ROOT/deploy/ci/assert-production-source.sh" push refs/heads/main "$SHA_A" "" example/other "$SHA_A" >"$WORK/out" 2>"$WORK/err"; then
    die "another repository was accepted"
  fi
}

install_registry_fakes() {
  new_work
  cat >"$WORK/bin/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "${DOCKER_LOG:?}"
case "${1:-}" in
  image)
    printf '%s\n' "${FAKE_IMAGE_ID:?}"
    ;;
  push)
    : >"${FAKE_DIR:?}/pushed"
    ;;
  save)
    gzip -dc "${FAKE_SAVE_ARCHIVE:?}"
    ;;
  *)
    echo "unexpected docker $*" >&2
    exit 1
    ;;
esac
EOF
  cat >"$WORK/bin/curl" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "${CURL_LOG:?}"
output=""
headers=""
url=""
prev=""
for arg in "$@"; do
  if [[ "$prev" == "--output" ]]; then
    output="$arg"
  elif [[ "$prev" == "--dump-header" ]]; then
    headers="$arg"
  fi
  case "$arg" in
    https://*) url="$arg" ;;
  esac
  prev="$arg"
done
if [[ "$url" == *"/token?"* ]]; then
  if [[ "${FAKE_TOKEN_MODE:-multiline}" == "malformed" ]]; then
    printf '%s\n' '{"token":' >"$output"
  else
    printf '%s\n' '{' '  "token": "registry-token"' '}' >"$output"
  fi
  exit 0
fi
if [[ -f "${FAKE_DIR}/pushed" || "${FAKE_REMOTE:-missing}" == "same" ]]; then
  code="200 OK"
  digest="${FAKE_CONFIG_DIGEST:?}"
  manifest="${FAKE_MANIFEST:?}"
elif [[ "${FAKE_REMOTE:-missing}" == "conflict" ]]; then
  code="200 OK"
  digest="${FAKE_OTHER_ID:?}"
  manifest="${FAKE_MANIFEST:?}"
else
  printf 'HTTP/1.1 404 Not Found\r\n' >"$headers"
  : >"$output"
  exit 0
fi
printf 'HTTP/1.1 %s\r\n' "$code" >"$headers"
if [[ "${FAKE_OMIT_MANIFEST_DIGEST:-0}" != "1" ]]; then
  printf '%s: %s\r\n' "${FAKE_DIGEST_HEADER:-Docker-Content-Digest}" "$manifest" >>"$headers"
fi
case "${FAKE_MANIFEST_KIND:-docker}" in
  docker)
    media_type="application/vnd.docker.distribution.manifest.v2+json"
    ;;
  oci)
    media_type="application/vnd.oci.image.manifest.v1+json"
    ;;
  docker-list)
    printf '%s\n' '{' '  "schemaVersion": 2,' '  "mediaType": "application/vnd.docker.distribution.manifest.list.v2+json",' '  "manifests": []' '}' >"$output"
    exit 0
    ;;
  oci-index)
    printf '%s\n' '{' '  "schemaVersion": 2,' '  "mediaType": "application/vnd.oci.image.index.v1+json",' '  "manifests": []' '}' >"$output"
    exit 0
    ;;
  malformed)
    printf '%s\n' '{"mediaType":' >"$output"
    exit 0
    ;;
  missing-config-digest)
    printf '%s\n' '{' '  "schemaVersion": 2,' '  "mediaType": "application/vnd.docker.distribution.manifest.v2+json",' '  "config": {"size": 1},' '  "layers": []' '}' >"$output"
    exit 0
    ;;
  *)
    echo "unexpected fake manifest kind" >&2
    exit 1
    ;;
esac
printf '%s\n' \
  '{' \
  '  "schemaVersion": 2,' \
  "  \"mediaType\": \"${media_type}\"," \
  '  "config": {' \
  '    "mediaType": "application/vnd.oci.image.config.v1+json",' \
  '    "size": 1,' \
  "    \"digest\": \"${digest}\"" \
  '  },' \
  '  "layers": []' \
  '}' >"$output"
EOF
  chmod 755 "$WORK/bin/docker" "$WORK/bin/curl"
  export PATH="$WORK/bin:/usr/bin:/bin"
  export CURL_LOG="$WORK/curl.log"
  : >"$CURL_LOG"
  export FAKE_IMAGE_ID="$DESCRIPTOR_A"
  export FAKE_OTHER_ID="$IMAGE_B"
  export FAKE_MANIFEST="$MANIFEST_A"
  export FAKE_REMOTE=missing
  export FAKE_MANIFEST_KIND=docker
  export FAKE_DIGEST_HEADER=Docker-Content-Digest
  unset FAKE_OMIT_MANIFEST_DIGEST FAKE_TOKEN_MODE || true
  export FAKE_SAVE_ARCHIVE="$WORK/publish-save.tar.gz"
  PUBLISH_CONFIG_DIGEST="$(python3 "$ROOT/deploy/test/build-fixture-archive.py" \
    --output "$FAKE_SAVE_ARCHIVE" \
    --sha "$SHA_A" \
    --layout oci \
    --salt publish)"
  export PUBLISH_CONFIG_DIGEST FAKE_SAVE_ARCHIVE
  export FAKE_CONFIG_DIGEST="$PUBLISH_CONFIG_DIGEST"
}

publish_env() {
  export LOCAL_TAG="son-yorum:sha-${SHA_A}"
  export RELEASE_SHA="$SHA_A"
  export GHCR_USER="builder"
  export GHCR_TOKEN="super-secret-token"
  export REMOTE_TAG="ghcr.io/sevilayerkan/son-yorum:sha-${SHA_A}"
  unset TAG_FILE ARCHIVE_DIR DIGEST_OUT BUILDX_CONFIG_DIGEST || true
}

test_publish_missing_tag() {
  install_registry_fakes
  publish_env
  export ARCHIVE_DIR="$WORK/export"
  export FAKE_REMOTE=missing
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  [[ -f "$FAKE_DIR/pushed" ]]
  grep -q "local_image_id=${DESCRIPTOR_A}" "$WORK/out"
  grep -q "config_digest=${PUBLISH_CONFIG_DIGEST}" "$WORK/out"
  grep -q "registry_manifest_digest=${MANIFEST_A}" "$WORK/out"
  [[ -f "$ARCHIVE_DIR/son-yorum-${SHA_A}.tar.gz" ]]
  [[ -f "$ARCHIVE_DIR/release-meta.json" ]]
  if grep -q "super-secret-token" "$WORK/out" "$ARCHIVE_DIR/release-meta.json" "$CURL_LOG"; then
    die "registry token appeared in output"
  fi
  jq -e --arg value "$SHA_A" '.release == $value and .schema_version == 2' "$ARCHIVE_DIR/release-meta.json" >/dev/null
  jq -e --arg value "$DESCRIPTOR_A" '.local_image_id == $value' "$ARCHIVE_DIR/release-meta.json" >/dev/null
  jq -e --arg value "$PUBLISH_CONFIG_DIGEST" '.config_digest == $value' "$ARCHIVE_DIR/release-meta.json" >/dev/null
  (
    cd "$ARCHIVE_DIR"
    sha256sum -c "son-yorum-${SHA_A}.tar.gz.sha256" >/dev/null
  )
}

test_publish_same_image_skips_push() {
  install_registry_fakes
  publish_env
  export REMOTE_TAG="ghcr.io/sevilayerkan/son-yorum-cd-bug-015-integration:sha-${SHA_A}"
  PUBLISH_CONFIG_DIGEST="$(python3 "$ROOT/deploy/test/build-fixture-archive.py" \
    --output "$FAKE_SAVE_ARCHIVE" \
    --sha "$SHA_A" \
    --layout oci \
    --salt publish-after-push \
    --mutate docker29-post-push-annotations)"
  export PUBLISH_CONFIG_DIGEST
  export FAKE_CONFIG_DIGEST="$PUBLISH_CONFIG_DIGEST"
  export FAKE_REMOTE=same
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  if [[ -f "$FAKE_DIR/pushed" ]]; then
    die "an identical SHA tag was pushed again"
  fi
  grep -q "registry_manifest_digest=${MANIFEST_A}" "$WORK/out"
}

test_publish_multiline_docker_and_oci_manifests() {
  install_registry_fakes
  publish_env
  export FAKE_REMOTE=same
  export FAKE_DIGEST_HEADER=dOcKeR-CoNtEnT-DiGeSt
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  grep -q "registry_manifest_digest=${MANIFEST_A}" "$WORK/out"
  [[ ! -f "$FAKE_DIR/pushed" ]]

  install_registry_fakes
  publish_env
  export FAKE_REMOTE=same
  export FAKE_MANIFEST_KIND=oci
  export FAKE_DIGEST_HEADER=docker-content-digest
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  grep -q "registry_manifest_digest=${MANIFEST_A}" "$WORK/out"
  [[ ! -f "$FAKE_DIR/pushed" ]]
}

test_publish_conflict_does_not_push() {
  install_registry_fakes
  publish_env
  export FAKE_REMOTE=conflict
  run_fail "$ROOT/deploy/ci/push-immutable-tag.sh" >/dev/null
  grep -q "Refusing to replace" "$WORK/err"
  grep -q "local_config=${PUBLISH_CONFIG_DIGEST}" "$WORK/err"
  grep -q "local_docker_id=${DESCRIPTOR_A}" "$WORK/err"
  if grep -q "super-secret-token" "$WORK/err"; then
    die "registry credential appeared in identity diagnostics"
  fi
  if [[ -f "$FAKE_DIR/pushed" ]]; then
    die "a conflicting SHA tag was pushed"
  fi
}

test_publish_ignores_caller_build_metadata() {
  install_registry_fakes
  publish_env
  export ARCHIVE_DIR="$WORK/export"
  export BUILDX_CONFIG_DIGEST="$IMAGE_B"
  export FAKE_REMOTE=same
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  grep -q "config_digest=${PUBLISH_CONFIG_DIGEST}" "$WORK/out"
  [[ ! -f "$FAKE_DIR/pushed" ]]
}

test_publish_verifies_config_without_archive_dir() {
  install_registry_fakes
  publish_env
  export FAKE_REMOTE=same
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  grep -q "config_digest=${PUBLISH_CONFIG_DIGEST}" "$WORK/out"
  [[ ! -f "$FAKE_DIR/pushed" ]]
  [[ -s "$CURL_LOG" ]]
}

test_publish_callers_avoid_build_metadata() {
  for workflow in production.yml release-image.yml ghcr-cd-bug-015-integration.yml; do
    grep -q 'id: build' "$ROOT/.github/workflows/$workflow"
    if grep -Eq 'BUILDX_CONFIG_DIGEST:|containerimage\.config\.digest|fromJSON\(steps\..*\.outputs\.metadata' \
      "$ROOT/.github/workflows/$workflow"; then
      die "${workflow} still depends on Buildx config metadata"
    fi
  done
  local caller_count=""
  caller_count="$(grep -R -E -l 'bash[[:space:]]+deploy/ci/push-immutable-tag.sh' "$ROOT/.github/workflows" | wc -l | tr -d ' ')"
  [[ "$caller_count" == "3" ]]
}

test_labeled_ghcr_identity_workflow_is_isolated() {
  local workflow="$ROOT/.github/workflows/ghcr-cd-bug-015-integration.yml"
  [[ -f "$workflow" ]]
  grep -q '^  pull_request:' "$workflow"
  grep -q '^    types: \[labeled\]$' "$workflow"
  if grep -Eq '^  (push|pull_request_target|schedule|workflow_dispatch):' "$workflow"; then
    die "GHCR identity integration has an unsafe trigger"
  fi
  grep -q '^  contents: read$' "$workflow"
  grep -q '^  packages: write$' "$workflow"
  grep -q "github.event.label.name == 'integration:ghcr-cd-bug-015'" "$workflow"
  grep -q "github.repository == 'sevilayerkan/son-yorum'" "$workflow"
  grep -q "github.repository_owner == 'sevilayerkan'" "$workflow"
  grep -q 'github.event.pull_request.head.repo.full_name == github.repository' "$workflow"
  grep -q "github.event.pull_request.head.ref == 'fix/ci-image-identity'" "$workflow"
  grep -q "github.event.pull_request.base.ref == 'main'" "$workflow"
  grep -q 'TEST_PACKAGE: son-yorum-cd-bug-015-integration' "$workflow"
  grep -q 'visibility == "private"' "$workflow"
  grep -q 'the first immutable push will create it' "$workflow"
  [[ "$(grep -Fc "repository.full_name == \$repo" "$workflow")" == "2" ]]
  grep -q '^      - name: Log in to Docker Hub$' "$workflow"
  grep -Fqx "          username: \${{ secrets.DOCKERHUB_USERNAME }}" "$workflow"
  grep -Fqx "          password: \${{ secrets.DOCKERHUB_TOKEN }}" "$workflow"
  [[ "$(grep -c 'bash deploy/ci/push-immutable-tag.sh' "$workflow")" == "3" ]]
  [[ "$(grep -c -- '--print-config-digest' "$workflow")" == "2" ]]
  [[ "$(grep -c '^          push: false$' "$workflow")" == "2" ]]
  [[ "$(grep -c '^          tags: |$' "$workflow")" == "2" ]]
  if grep -Eq 'pull_request_target|id-token:|gcloud|google-github-actions|--method[[:space:]]+DELETE|:latest' "$workflow"; then
    die "GHCR identity integration has production, deletion, or floating-tag capability"
  fi
}

test_publish_rejects_latest() {
  install_registry_fakes
  publish_env
  export REMOTE_TAG="ghcr.io/sevilayerkan/son-yorum:latest"
  run_fail "$ROOT/deploy/ci/push-immutable-tag.sh" >/dev/null
  grep -q "floating" "$WORK/err"
  if [[ -f "$FAKE_DIR/pushed" ]]; then
    die "latest was pushed"
  fi
}

assert_publish_inspection_rejected() {
  local kind="$1"
  local needle="$2"
  install_registry_fakes
  publish_env
  export FAKE_REMOTE=same
  export FAKE_MANIFEST_KIND="$kind"
  run_fail "$ROOT/deploy/ci/push-immutable-tag.sh" >/dev/null
  grep -q "$needle" "$WORK/err"
  [[ ! -f "$FAKE_DIR/pushed" ]]
}

test_publish_rejects_bad_registry_responses() {
  assert_publish_inspection_rejected malformed "not usable JSON"
  assert_publish_inspection_rejected missing-config-digest "did not include digests"

  install_registry_fakes
  publish_env
  export FAKE_REMOTE=same
  export FAKE_OMIT_MANIFEST_DIGEST=1
  run_fail "$ROOT/deploy/ci/push-immutable-tag.sh" >/dev/null
  grep -q "did not include digests" "$WORK/err"
  [[ ! -f "$FAKE_DIR/pushed" ]]

  assert_publish_inspection_rejected docker-list "manifest list or index"
  assert_publish_inspection_rejected oci-index "manifest list or index"

  install_registry_fakes
  publish_env
  export FAKE_TOKEN_MODE=malformed
  run_fail "$ROOT/deploy/ci/push-immutable-tag.sh" >/dev/null
  grep -q "token response was not usable" "$WORK/err"
  [[ ! -f "$FAKE_DIR/pushed" ]]
}

write_local_smoke() {
  local health="$1"
  printf '%s\n' "$health" >"$WORK/local-health"
  printf '%s\n' "{\"release\":\"${SHA_A}\"}" >"$WORK/local-release"
  printf '%s\n' '0{"sid":"abc","upgrades":[]}' >"$WORK/local-socket"
}

install_smoke_curl() {
  cat >"$WORK/bin/curl" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
output=""
url=""
prev=""
for arg in "$@"; do
  if [[ "$prev" == "-o" ]]; then
    output="$arg"
  fi
  case "$arg" in
    https://*) url="$arg" ;;
  esac
  prev="$arg"
done
mode="${FAKE_PUBLIC:-ok}"
if [[ "$url" == https://notdepressed.dev/* && "${FAKE_UNRELATED:-ok}" != "ok" ]]; then
  exit 28
fi
if [[ "$mode" == "down" ]]; then
  exit 28
fi
if [[ "$url" == *"/health" ]]; then
  printf '%s' '{"status":"ok"}' >"$output"
elif [[ "$url" == *"/release.json" ]]; then
  if [[ "$mode" == "mismatch" ]]; then
    printf '%s' "{\"release\":\"${SHA_B}\"}" >"$output"
  else
    printf '%s' "{\"release\":\"${SHA_A}\"}" >"$output"
  fi
elif [[ "$url" == *"/socket.io/"* ]]; then
  printf '%s' '0{"sid":"public","upgrades":[]}' >"$output"
else
  printf '%s' '<!doctype html><html><body>Son Yorum production page for the smoke check.</body></html>' >"$output"
fi
printf '200'
EOF
  chmod 755 "$WORK/bin/curl"
  export PATH="$WORK/bin:/usr/bin:/bin"
}

smoke_args() {
  "$ROOT/deploy/smoke.sh" \
    --expected-sha "$SHA_A" \
    --public-base https://sonyorum.notdepressed.dev \
    --unrelated https://notdepressed.dev \
    --local-health-file "$WORK/local-health" \
    --local-release-file "$WORK/local-release" \
    --local-socket-file "$WORK/local-socket"
}

test_smoke_ok_and_unrelated() {
  new_work
  install_smoke_curl
  write_local_smoke '{"status":"ok"}'
  export FAKE_PUBLIC=ok FAKE_UNRELATED=ok SMOKE_ATTEMPTS=1 SMOKE_INTERVAL_SECONDS=0
  smoke_args >"$WORK/out"
  grep -q '^CLASS=ok$' "$WORK/out"
  export FAKE_UNRELATED=down
  smoke_args >"$WORK/out"
  grep -q '^CLASS=unrelated-site-unavailable$' "$WORK/out"
  grep -q '^UNRELATED_SITE=unreachable$' "$WORK/out"
}

test_smoke_external_does_not_look_like_app_failure() {
  new_work
  install_smoke_curl
  write_local_smoke '{"status":"ok"}'
  export FAKE_PUBLIC=down SMOKE_ATTEMPTS=2 SMOKE_INTERVAL_SECONDS=0
  local status=0
  set +e
  smoke_args >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 2 ]]
  grep -q '^CLASS=external-connectivity$' "$WORK/out"
  grep -q '^LOCAL_HEALTH=ok$' "$WORK/out"
  export FAKE_PUBLIC=mismatch
  set +e
  smoke_args >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 2 ]]
  grep -q '^PUBLIC_RELEASE=mismatch$' "$WORK/out"
  grep -q '^CLASS=external-connectivity$' "$WORK/out"
}

test_smoke_confirmed_local_failure() {
  new_work
  install_smoke_curl
  write_local_smoke 'nope'
  export FAKE_PUBLIC=ok SMOKE_ATTEMPTS=1 SMOKE_INTERVAL_SECONDS=0
  local status=0
  set +e
  smoke_args >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 1 ]]
  grep -q '^CLASS=confirmed-application-failure$' "$WORK/out"
}

install_gcloud() {
  cat >"$WORK/bin/gcloud" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "${GCLOUD_LOG:?}"
prev=""
for arg in "$@"; do
  if [[ "$prev" == "--command" ]]; then
    printf '%s\n' "$arg" >> "${GCLOUD_COMMANDS:?}"
  fi
  prev="$arg"
done
if [[ "$*" == *"compute scp"* && "${FAKE_SCP_FAIL:-}" == "1" ]]; then
  exit 1
fi
if [[ "$*" == *son-yorum-deploy* ]]; then
  if [[ "${FAKE_DEPLOY_TRANSPORT:-}" == "1" ]]; then
    exit 255
  fi
  printf '%s\n' "DEPLOY_RESULT=${FAKE_DEPLOY_RESULT:-ok}"
  exit "${FAKE_DEPLOY_STATUS:-0}"
fi
if [[ "${FAKE_PROBE_TRANSPORT:-}" == "1" ]]; then
  if [[ "$*" == *"/health"* || "$*" == *release.json* || "$*" == *socket.io* ]]; then
    exit 255
  fi
fi
if [[ "$*" == *"/health"* ]]; then
  printf '%s' "${FAKE_LOCAL_HEALTH:-{\"status\":\"ok\"}}"
  exit 0
fi
if [[ "$*" == *release.json* ]]; then
  printf '%s' "{\"release\":\"${COMMIT_SHA}\"}"
  exit 0
fi
if [[ "$*" == *socket.io* ]]; then
  printf '%s' '0{"sid":"abc","upgrades":[]}'
  exit 0
fi
exit 0
EOF
  chmod 755 "$WORK/bin/gcloud"
  export GCLOUD_LOG="$WORK/gcloud.log"
  export GCLOUD_COMMANDS="$WORK/gcloud-commands"
  : >"$GCLOUD_LOG"
  : >"$GCLOUD_COMMANDS"
}

write_remote_artifact() {
  local dir="$WORK/artifact"
  mkdir -p "$dir"
  printf 'image-bytes\n' | gzip -c >"$dir/son-yorum-${SHA_A}.tar.gz"
  (
    cd "$dir"
    sha256sum "son-yorum-${SHA_A}.tar.gz" >"son-yorum-${SHA_A}.tar.gz.sha256"
  )
  local sum=""
  sum="$(awk '{ print $1 }' "$dir/son-yorum-${SHA_A}.tar.gz.sha256")"
  printf '%s\n' "{\"schema_version\":2,\"release\":\"${SHA_A}\",\"local_image_id\":\"${DESCRIPTOR_A}\",\"config_digest\":\"${IMAGE_A}\",\"registry_manifest_digest\":\"${MANIFEST_A}\",\"archive_sha256\":\"${sum}\",\"architecture\":\"amd64\"}" \
    >"$dir/release-meta.json"
}

remote_env() {
  export SON_YORUM_DEPLOY_AUTHORIZATION=installed
  export COMMIT_SHA="$SHA_A"
  export ARCHIVE_DIR="$WORK/artifact"
  export GCP_PROJECT="project-0f732c02-8e48-467e-8b9"
  export GCP_ZONE="us-central1-a"
  export GCP_INSTANCE="personal-host-01"
  export PUBLIC_BASE="https://sonyorum.notdepressed.dev"
  export UNRELATED_URL="https://notdepressed.dev"
  export SMOKE_ATTEMPTS=1 SMOKE_INTERVAL_SECONDS=0
  export FAKE_PUBLIC=ok FAKE_UNRELATED=ok
}

test_remote_refuses_without_authorization() {
  new_work
  install_gcloud
  write_remote_artifact
  export PATH="$WORK/bin:/usr/bin:/bin"
  export SON_YORUM_DEPLOY_AUTHORIZATION=pending
  export COMMIT_SHA="$SHA_A"
  export ARCHIVE_DIR="$WORK/artifact"
  export GCP_PROJECT="project-0f732c02-8e48-467e-8b9"
  export GCP_ZONE="us-central1-a"
  export GCP_INSTANCE="personal-host-01"
  run_fail "$ROOT/deploy/ci/remote-deploy.sh" >/dev/null
  grep -q "fail-closed" "$WORK/err"
  [[ ! -s "$GCLOUD_LOG" ]]
}

test_remote_success_and_failures() {
  new_work
  install_gcloud
  install_smoke_curl
  write_remote_artifact
  export PATH="$WORK/bin:/usr/bin:/bin"
  remote_env
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  grep -q "personal-host-01:/opt/staging/son-yorum/" "$GCLOUD_LOG"
  grep -q "sudo -- /usr/local/sbin/son-yorum-deploy ${SHA_A} " "$GCLOUD_LOG"
  grep -q "${IMAGE_A} ${DESCRIPTOR_A}" "$GCLOUD_LOG"
  grep -q "ConnectTimeout=20" "$GCLOUD_LOG"
  if grep -q "son-yorum-rollback" "$GCLOUD_LOG" "$ROOT/deploy/ci/remote-deploy.sh"; then
    die "the runner can still invoke rollback"
  fi

  : >"$GCLOUD_LOG"
  export FAKE_PUBLIC=down
  local status=0
  set +e
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 2 ]]
  grep -q "was not rolled back" "$WORK/err"
  if grep -q "son-yorum-rollback" "$GCLOUD_LOG"; then
    die "an external failure rolled production back"
  fi

  : >"$GCLOUD_LOG"
  export FAKE_PUBLIC=ok
  export FAKE_LOCAL_HEALTH='down'
  set +e
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 1 ]]
  grep -q "will not roll back" "$WORK/err"
  if grep -q "son-yorum-rollback" "$GCLOUD_LOG"; then
    die "a later local probe rolled production back"
  fi

  : >"$GCLOUD_LOG"
  unset FAKE_LOCAL_HEALTH
  export FAKE_DEPLOY_TRANSPORT=1
  set +e
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 3 ]]
  grep -q "not proof of an application failure" "$WORK/err"
  if grep -q "son-yorum-rollback" "$GCLOUD_LOG"; then
    die "a transport failure rolled production back"
  fi
}

test_socket_url_is_one_remote_argument() {
  new_work
  install_gcloud
  install_smoke_curl
  write_remote_artifact
  export PATH="$WORK/bin:/usr/bin:/bin"
  remote_env
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  local command=""
  command="$(grep 'socket.io' "$GCLOUD_COMMANDS" | tail -n 1)"
  [[ -n "$command" ]]
  cat >"$WORK/bin/curl" <<'EOF'
#!/usr/bin/env bash
printf '%s\0' "$@" > "${CURL_ARGV:?}"
EOF
  chmod 755 "$WORK/bin/curl"
  export CURL_ARGV="$WORK/curl-argv"
  bash -c "$command"
  python3 - "$CURL_ARGV" <<'PY'
import pathlib, sys
args = [item.decode() for item in pathlib.Path(sys.argv[1]).read_bytes().split(b"\0") if item]
url = "http://127.0.0.1:3001/socket.io/?EIO=4&transport=polling"
if args.count(url) != 1 or "transport=polling" in args:
    raise SystemExit("socket probe was not one argument: " + repr(args))
PY
}

test_archive_rejections_and_real_layouts() {
  new_work
  local mutate=""
  local needle=""
  reject_one() {
    mutate="$1"
    needle="$2"
    write_archive amd64 legacy "mut-${mutate}" "$mutate"
    if python3 "$ROOT/deploy/validate-image-archive.py" \
      --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
      --sha "$SHA_A" \
      --image-id "$ARCHIVE_IMAGE_ID" \
      --max-compressed 1073741824 \
      --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
      die "accepted ${mutate}"
    fi
    if ! grep -q "$needle" "$WORK/err"; then
      cat "$WORK/err" >&2
      die "unexpected rejection for ${mutate}"
    fi
  }
  reject_one extra-tag "expected image tag"
  reject_one second-image "exactly one image"
  reject_one traversal "unsafe archive entry"
  reject_one symlink "unsafe archive entry"
  reject_one hardlink "unsafe archive entry"
  reject_one bad-digest "Config digest does not match"
  reject_one remote-layer "remote layer"
  reject_one absolute "unsafe archive entry"
  reject_one parent "parent image"
  reject_one trailing-gzip "trailing data"
  write_archive amd64 legacy tar-padding tar-padding
  python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296
  local derived_config=""
  derived_config="$(python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296)"
  [[ "$derived_config" == "$ARCHIVE_IMAGE_ID" ]]
  write_archive amd64 legacy huge huge-size
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
    die "accepted a huge archive member"
  fi
  if ! grep -Eq "size bound|malformed" "$WORK/err"; then
    cat "$WORK/err" >&2
    die "huge archive was not rejected for size or format"
  fi
  write_archive amd64 legacy gzip-layer gzip-layer
  python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296
  write_archive amd64 oci oci none
  python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296
  derived_config="$(python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296)"
  [[ "$derived_config" == "$ARCHIVE_IMAGE_ID" ]]
  write_archive amd64 oci docker29-dual-tag docker29-config-annotation
  derived_config="$(python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296)"
  [[ "$derived_config" == "$ARCHIVE_IMAGE_ID" ]]
  local post_push_reference="ghcr.io/sevilayerkan/son-yorum-cd-bug-015-integration:sha-${SHA_A}"
  write_archive amd64 oci docker29-post-push docker29-post-push-annotations
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
    die "accepted post-push registry annotations without an exact allowed reference"
  fi
  grep -q "unexpected image reference" "$WORK/err"
  derived_config="$(python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 \
    --allowed-image-reference "$post_push_reference")"
  [[ "$derived_config" == "$ARCHIVE_IMAGE_ID" ]]
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 \
    --allowed-image-reference "ghcr.io/sevilayerkan/other-package:sha-${SHA_A}" \
    >"$WORK/out" 2>"$WORK/err"; then
    die "accepted post-push registry annotations for a different repository"
  fi
  grep -q "unexpected image reference" "$WORK/err"
  write_archive amd64 oci docker29-docker-v2 docker29-docker-media-types
  derived_config="$(python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296)"
  [[ "$derived_config" == "$ARCHIVE_IMAGE_ID" ]]
  for optional_media_type in \
    oci-index-media-type-absent \
    oci-manifest-media-type-absent \
    legacy-sidecar-optional-fields; do
    write_archive amd64 oci "${optional_media_type}" "${optional_media_type}"
    python3 "$ROOT/deploy/validate-image-archive.py" \
      --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
      --sha "$SHA_A" \
      --config-digest "$ARCHIVE_IMAGE_ID" \
      --max-compressed 1073741824 \
      --max-uncompressed 4294967296
  done
  for optional_nested_media_type in \
    attestation-manifest-media-type-absent \
    nested-index-media-type-absent; do
    write_archive amd64 oci-nested "${optional_nested_media_type}" "${optional_nested_media_type}"
    python3 "$ROOT/deploy/validate-image-archive.py" \
      --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
      --sha "$SHA_A" \
      --config-digest "$ARCHIVE_IMAGE_ID" \
      --max-compressed 1073741824 \
      --max-uncompressed 4294967296
  done
  write_archive amd64 oci docker29-dual-tag-bad docker29-config-annotation-mismatch
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
    die "accepted a mismatched Docker 29 config.digest annotation"
  fi
  grep -q "inconsistent image configuration digest" "$WORK/err"
  write_archive amd64 oci-nested docker29 none
  python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --config-digest "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296
  derived_config="$(python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296)"
  [[ "$derived_config" == "$ARCHIVE_IMAGE_ID" ]]
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --config-digest "$IMAGE_B" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
    die "accepted an independently mismatched expected config digest"
  fi
  grep -q "inconsistent image configuration digest" "$WORK/err"
  write_archive amd64 legacy print-bad bad-digest
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
    die "printed a config digest for a cryptographically invalid archive"
  fi
  [[ ! -s "$WORK/out" ]]
  grep -q "Config digest does not match" "$WORK/err"
  reject_oci() {
    mutate="$1"
    needle="$2"
    write_archive amd64 oci-nested "mut-${mutate}" "$mutate"
    if python3 "$ROOT/deploy/validate-image-archive.py" \
      --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
      --sha "$SHA_A" \
      --config-digest "$ARCHIVE_IMAGE_ID" \
      --max-compressed 1073741824 \
      --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
      die "accepted OCI mutation ${mutate}"
    fi
    grep -q "$needle" "$WORK/err"
  }
  reject_oci nested-depth "nested beyond the supported depth"
  reject_oci attestation-reference "not linked to the runnable image"
  reject_oci attestation-platform "invalid platform or config metadata"
  reject_oci attestation-config-digest "attestation config descriptor that references a missing blob"
  reject_oci attestation-config-size "attestation config descriptor whose size does not match its blob"
  reject_oci attestation-layer-digest "attestation layer descriptor that references a missing blob"
  reject_oci attestation-layer-size "attestation layer descriptor whose size does not match its blob"
  reject_oci oci-layer-digest "inconsistent layer descriptors"
  reject_oci oci-layer-size "image layer descriptor whose size does not match its blob"
  reject_oci sidecar-digest "filename does not match its digest"
  reject_oci legacy-sidecar-platform "unexpected platform"
  reject_oci oci-index-media-type-invalid "OCI index with an unsupported mediaType"
  reject_oci oci-manifest-media-type-invalid "OCI image manifest with an inconsistent mediaType"
  reject_oci config-media-type-invalid "image config descriptor with an inconsistent mediaType"
  reject_oci layer-media-type-invalid "inconsistent layer descriptors"
  reject_oci runnable-descriptor-media-type-absent "OCI index descriptor without a mediaType"
  reject_oci runnable-descriptor-media-type-invalid "OCI index descriptor with an unsupported mediaType"
  reject_oci runnable-descriptor-digest-invalid "index descriptor with an invalid digest"
  reject_oci runnable-descriptor-size-invalid "index descriptor with an invalid size"
  reject_oci runnable-descriptor-blob-size "index descriptor whose size does not match its blob"
  write_archive
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 32 \
    --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
    die "compressed limit was ignored"
  fi
  grep -q "size bound" "$WORK/err"
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 32 >"$WORK/out" 2>"$WORK/err"; then
    die "uncompressed limit was ignored"
  fi
  grep -q "size bound" "$WORK/err"
  reject_one truncated-gzip-layer "incomplete gzip\\|malformed"
  write_archive
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$WORK/staging/son-yorum-${SHA_A}.tar.gz" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 \
    --max-retained-metadata 64 >"$WORK/out" 2>"$WORK/err"; then
    die "retained metadata budget was ignored"
  fi
  grep -Eq "retained metadata|size bound" "$WORK/err"
  local truncated="$WORK/truncated-outer.tar.gz"
  write_archive
  head -c 32 "$WORK/staging/son-yorum-${SHA_A}.tar.gz" >"$truncated"
  if python3 "$ROOT/deploy/validate-image-archive.py" \
    --archive "$truncated" \
    --sha "$SHA_A" \
    --image-id "$ARCHIVE_IMAGE_ID" \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 >"$WORK/out" 2>"$WORK/err"; then
    die "truncated outer gzip was accepted"
  fi
  grep -Eq "incomplete gzip|malformed|readable gzip|Could not read" "$WORK/err"
}

test_intake_fifo_does_not_block() {
  new_work
  local dest="$WORK/intake/copied.tar.gz"
  local fifo_name="son-yorum-${SHA_A}.tar.gz"
  local status=0
  rm -f "$WORK/staging/${fifo_name}"
  mkfifo "$WORK/staging/${fifo_name}"
  chmod 600 "$WORK/staging/${fifo_name}" || true
  chmod 700 "$WORK/staging"
  set +e
  # -k forces SIGKILL if the opener is stuck in an uninterruptible FIFO wait.
  timeout -k 2 5 python3 "$ROOT/deploy/intake-archive.py" copy \
    --staging "$WORK/staging" \
    --name "$fifo_name" \
    --dest "$dest" \
    --max-bytes 1073741824 >"$WORK/copy.out" 2>"$WORK/copy.err"
  status=$?
  set -e
  if [[ "$status" -eq 124 || "$status" -eq 137 ]]; then
    die "FIFO intake blocked until timeout"
  fi
  [[ "$status" -ne 0 ]]
  grep -q "not a regular file" "$WORK/copy.err"
  [[ ! -e "$dest" ]]
  # Rejected FIFO intake through the entrypoint must not leave the deploy lock held.
  # Remove the FIFO before write_archive: opening a FIFO for write would block.
  rm -f "$WORK/staging/${fifo_name}"
  install_entry_docker
  write_archive
  local good_sum="$ARCHIVE_SUM"
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$ARCHIVE_IMAGE_ID"
  rm -f "$WORK/staging/${fifo_name}"
  mkfifo "$WORK/staging/${fifo_name}"
  chmod 600 "$WORK/staging/${fifo_name}" || true
  set +e
  timeout -k 2 5 "$ROOT/deploy/production-entry.sh" "$SHA_A" "$good_sum" "$ARCHIVE_IMAGE_ID" \
    >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  if [[ "$status" -eq 124 || "$status" -eq 137 ]]; then
    die "FIFO entrypoint blocked while holding the deploy lock"
  fi
  [[ "$status" -ne 0 ]]
  grep -q "not a regular file" "$WORK/err"
  # A fresh flock must succeed; otherwise the rejected deploy still holds the lock.
  if ! flock -n "$WORK/state/deploy.lock" true; then
    die "deploy lock remained held after FIFO rejection"
  fi
}

test_integration_strict_not_run_fails() {
  new_work
  local status=0
  set +e
  SON_YORUM_INTEGRATION_STRICT=1 timeout 10 bash "$ROOT/deploy/test/docker-archive.integration.sh" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -ne 0 ]]
  grep -q '^NOT RUN:' "$WORK/err"
}

test_intake_race_mode_and_owner() {
  new_work
  local secret="$WORK/secret-marker"
  local good="$WORK/good.tar.gz"
  local dest="$WORK/intake/copied.tar.gz"
  local swapper=""
  printf 'SECRET_MARKER_RACE_9f3a\n' >"$secret"
  write_archive
  cp "$WORK/staging/son-yorum-${SHA_A}.tar.gz" "$good"
  python3 "$ROOT/deploy/intake-archive.py" copy \
    --staging "$WORK/staging" \
    --name "son-yorum-${SHA_A}.tar.gz" \
    --dest "$dest" \
    --max-bytes 1073741824 >"$WORK/copy.out"
  if grep -q SECRET_MARKER_RACE_9f3a "$dest"; then
    die "same-owner copy contained the secret marker"
  fi
  rm -f "$dest"
  (
    for _ in $(seq 1 60); do
      ln -s "$secret" "$WORK/staging/swap-link"
      mv -f "$WORK/staging/swap-link" "$WORK/staging/son-yorum-${SHA_A}.tar.gz"
      cp "$good" "$WORK/staging/restore.tar.gz"
      mv -f "$WORK/staging/restore.tar.gz" "$WORK/staging/son-yorum-${SHA_A}.tar.gz"
    done
  ) &
  swapper="$!"
  for _ in $(seq 1 40); do
    rm -f "$dest"
    if python3 "$ROOT/deploy/intake-archive.py" copy \
      --staging "$WORK/staging" \
      --name "son-yorum-${SHA_A}.tar.gz" \
      --dest "$dest" \
      --max-bytes 1073741824 >"$WORK/copy.out" 2>"$WORK/copy.err"; then
      if grep -q SECRET_MARKER_RACE_9f3a "$dest"; then
        die "intake copied a swapped secret"
      fi
    elif [[ -f "$dest" ]] && grep -q SECRET_MARKER_RACE_9f3a "$dest"; then
      die "rejected intake left a secret copy"
    fi
  done
  wait "$swapper" || true
  cp "$good" "$WORK/staging/restore.tar.gz"
  mv -f "$WORK/staging/restore.tar.gz" "$WORK/staging/son-yorum-${SHA_A}.tar.gz"
  chmod 755 "$WORK/staging"
  rm -f "$dest"
  if python3 "$ROOT/deploy/intake-archive.py" copy \
    --staging "$WORK/staging" \
    --name "son-yorum-${SHA_A}.tar.gz" \
    --dest "$dest" \
    --max-bytes 1073741824 >"$WORK/copy.out" 2>"$WORK/copy.err"; then
    die "mode 755 staging was accepted"
  fi
  grep -q "mode 700" "$WORK/copy.err"
  chmod 700 "$WORK/staging"
  mkdir -p "$WORK/real-staging"
  chmod 700 "$WORK/real-staging"
  cp "$good" "$WORK/real-staging/son-yorum-${SHA_A}.tar.gz"
  ln -s "$WORK/real-staging" "$WORK/linked-staging"
  if python3 "$ROOT/deploy/intake-archive.py" copy \
    --staging "$WORK/linked-staging" \
    --name "son-yorum-${SHA_A}.tar.gz" \
    --dest "$dest" \
    --max-bytes 1073741824 >"$WORK/copy.out" 2>"$WORK/copy.err"; then
    die "a symlinked staging directory was accepted"
  fi
  grep -q "symlink" "$WORK/copy.err"
  rm -f "$dest"
  if python3 "$ROOT/deploy/intake-archive.py" copy \
    --staging "$WORK/staging" \
    --name "son-yorum-${SHA_A}.tar.gz" \
    --dest "$dest" \
    --max-bytes 8 >"$WORK/copy.out" 2>"$WORK/copy.err"; then
    die "a tiny byte limit was accepted"
  fi
  grep -q "size bound" "$WORK/copy.err"
  [[ ! -f "$dest" ]]
  if [[ "$(id -u)" -eq 0 ]] && id nobody >/dev/null 2>&1; then
    cp "$good" "$WORK/staging/son-yorum-${SHA_A}.tar.gz"
    chown nobody "$WORK/staging/son-yorum-${SHA_A}.tar.gz"
    if python3 "$ROOT/deploy/intake-archive.py" copy \
      --staging "$WORK/staging" \
      --name "son-yorum-${SHA_A}.tar.gz" \
      --dest "$dest" \
      --max-bytes 1073741824 >"$WORK/copy.out" 2>"$WORK/copy.err"; then
      die "cross-owner staging file was accepted"
    fi
    grep -q "unexpected ownership" "$WORK/copy.err"
    chown root "$WORK/staging/son-yorum-${SHA_A}.tar.gz" || true
  fi
}

test_sidecar_symlinks_are_not_read() {
  new_work
  install_entry_docker
  write_archive
  printf 'SECRET_SIDECAR_MARKER\n' >"$WORK/hidden-sidecar"
  ln -s "$WORK/hidden-sidecar" "$WORK/staging/son-yorum-${SHA_A}.tar.gz.sha256"
  ln -s "$WORK/hidden-sidecar" "$WORK/staging/release-meta.json"
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID"
  [[ "$(cat "$WORK/hidden-sidecar")" == "SECRET_SIDECAR_MARKER" ]]
  if grep -q SECRET_SIDECAR_MARKER "$WORK/out" "$WORK/err"; then
    die "a staging sidecar was read"
  fi
}

test_identity_conflict_and_retry() {
  new_work
  install_entry_docker
  write_archive amd64 legacy salt-one
  local first="$ARCHIVE_IMAGE_ID"
  cat >"$WORK/deploy.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
if [[ ! -s "$WORK/state/config-digests/${SHA_A}" ]]; then
  echo "image identity was not persisted before production mutation" >&2
  exit 1
fi
echo "deploy failed after identity persistence" >&2
exit 1
EOF
  chmod 755 "$WORK/deploy.sh"
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$first"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$first" >/dev/null
  [[ "$(tr -d '\n' <"$WORK/state/config-digests/${SHA_A}")" == "$first" ]]
  [[ ! -e "$WORK/rollback-receipt" ]]
  rm -f "$FAKE_DIR/loaded"
  : >"$DOCKER_LOG"
  write_archive amd64 legacy salt-two
  [[ "$ARCHIVE_IMAGE_ID" != "$first" ]]
  export FAKE_IMAGE_ID="$ARCHIVE_IMAGE_ID"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "existing image id" "$WORK/err"
  [[ "$(tr -d '\n' <"$WORK/state/config-digests/${SHA_A}")" == "$first" ]]
  [[ ! -f "$FAKE_DIR/loaded" ]]
  install_entry_docker
  write_archive amd64 legacy salt-one
  [[ "$ARCHIVE_IMAGE_ID" == "$first" ]]
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID"
  [[ "$(tr -d '\n' <"$WORK/state/config-digests/${SHA_A}")" == "$first" ]]
}

test_identity_symlink_and_local_tag() {
  new_work
  install_entry_docker
  write_archive
  mkdir -p "$WORK/state/image-ids"
  chmod 700 "$WORK/state/image-ids"
  printf 'original-identity\n' >"$WORK/secret-id"
  ln -s "$WORK/secret-id" "$WORK/state/image-ids/${SHA_A}"
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$ARCHIVE_IMAGE_ID"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "symlinked image id" "$WORK/err"
  [[ "$(cat "$WORK/secret-id")" == "original-identity" ]]
  [[ ! -f "$FAKE_DIR/loaded" ]]
  rm -f "$WORK/state/image-ids/${SHA_A}"
  export FAKE_PRELOAD_ID="$IMAGE_B"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "local tag" "$WORK/err"
  [[ ! -f "$FAKE_DIR/loaded" ]]
  [[ ! -e "$WORK/state/image-ids/${SHA_A}" ]]
}

test_postgres_restored_when_load_fails() {
  new_work
  install_entry_docker
  write_archive
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$ARCHIVE_IMAGE_ID"
  FAKE_POSTGRES_ID="sha256:$(printf 'a%.0s' {1..64})"
  FAKE_POSTGRES_MOVED_ID="sha256:$(printf 'b%.0s' {1..64})"
  export FAKE_POSTGRES_ID FAKE_POSTGRES_MOVED_ID
  export FAKE_MOVE_POSTGRES=1
  export FAKE_LOAD_FAIL=1
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "docker load failed." "$WORK/err"
  grep -F -q "tag ${FAKE_POSTGRES_ID} postgres:17-alpine" "$DOCKER_LOG"
  assert_no_receipt
  [[ ! -e "$WORK/rollback-receipt" ]]
}

test_recovery_holds_the_deployment_lock() {
  new_work
  install_entry_docker
  write_archive
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$ARCHIVE_IMAGE_ID"
  export SON_YORUM_TEST_PROBES=1
  printf 'nope\n' >"$WORK/probe-health"
  printf '%s\n' '{"release":"nope"}' >"$WORK/probe-release"
  printf 'nope\n' >"$WORK/probe-socket"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "DEPLOYMENT_FAILED_RECOVERY_OK" "$WORK/err"
  [[ "$(cat "$WORK/rollback-receipt")" == "rollback" ]]
  [[ -s "$WORK/state/config-digests/${SHA_A}" ]]
  cat >"$WORK/rollback.sh" <<'EOF'
#!/usr/bin/env bash
exit 1
EOF
  chmod 755 "$WORK/rollback.sh"
  rm -f "$WORK/rollback-receipt"
  # Intake removes the processed staging archive; rebuild the same image id.
  write_archive
  export FAKE_IMAGE_ID="$ARCHIVE_IMAGE_ID"
  rm -f "$FAKE_DIR/loaded"
  : >"$DOCKER_LOG"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "ROLLBACK_FAILED" "$WORK/err"
}

test_group_writable_script_rejected() {
  new_work
  install_entry_docker
  write_archive
  chmod 776 "$WORK/deploy.sh"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID" >/dev/null
  grep -q "must not be writable by group or others" "$WORK/err"
  assert_no_receipt
}

test_staging_cleanup_and_retention() {
  new_work
  install_entry_docker
  write_archive
  local sha_c=""
  local sha_d=""
  sha_c="$(printf 'c%.0s' {1..40})"
  sha_d="$(printf 'd%.0s' {1..40})"
  cp "$WORK/staging/son-yorum-${SHA_A}.tar.gz" "$WORK/staging/son-yorum-${SHA_B}.tar.gz"
  touch -d '5 days ago' "$WORK/staging/son-yorum-${SHA_B}.tar.gz"
  printf 'recent\n' >"$WORK/staging/son-yorum-${sha_c}.tar.gz"
  printf 'notes\n' >"$WORK/staging/notes.txt"
  printf 'SECRET_CLEANUP_MARKER\n' >"$WORK/cleanup-secret"
  ln -s "$WORK/cleanup-secret" "$WORK/staging/son-yorum-${sha_d}.tar.gz.sha256"
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$ARCHIVE_IMAGE_ID"
  [[ ! -e "$WORK/staging/son-yorum-${SHA_B}.tar.gz" ]]
  [[ ! -e "$WORK/staging/son-yorum-${sha_d}.tar.gz.sha256" ]]
  [[ "$(cat "$WORK/cleanup-secret")" == "SECRET_CLEANUP_MARKER" ]]
  [[ "$(cat "$WORK/staging/notes.txt")" == "notes" ]]
  [[ -f "$WORK/staging/son-yorum-${sha_c}.tar.gz" ]]
  [[ ! -e "$WORK/staging/son-yorum-${SHA_A}.tar.gz" ]]
  if grep -R -n "system prune" "$ROOT/deploy" --exclude-dir=test >/dev/null; then
    die "a deploy script prunes Docker"
  fi
  grep -q 'retention-days: 3' "$ROOT/.github/workflows/production.yml"
  grep -q 'retention-days: 1' "$ROOT/.github/workflows/export-image.yml"
  grep -q '/usr/local/sbin/son-yorum-deploy' "$ROOT/deploy/son-yorum-deploy.sudoers.example"
  grep -q '^DEPLOY_USER ALL=(root) NOPASSWD: /usr/local/sbin/son-yorum-deploy$' \
    "$ROOT/deploy/son-yorum-deploy.sudoers.example"
  if grep -q '/usr/local/sbin/son-yorum-deploy ""' "$ROOT/deploy/son-yorum-deploy.sudoers.example"; then
    die "sudoers restricts the entrypoint to zero arguments"
  fi
  if grep -E '^[[:space:]]*[^#].*son-yorum-rollback' "$ROOT/deploy/son-yorum-deploy.sudoers.example"; then
    die "the CI sudoers example still authorizes rollback"
  fi
}

test_smoke_missing_probe() {
  new_work
  install_smoke_curl
  printf '%s\n' '{"status":"ok"}' >"$WORK/real-health"
  ln -s "$WORK/real-health" "$WORK/local-health"
  : >"$WORK/local-release"
  : >"$WORK/local-socket"
  export FAKE_PUBLIC=ok SMOKE_ATTEMPTS=1 SMOKE_INTERVAL_SECONDS=0
  local status=0
  set +e
  smoke_args >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 3 ]]
  grep -q '^CLASS=missing-probe$' "$WORK/out"
}

test_remote_missing_probe_and_upload_failure() {
  new_work
  install_gcloud
  install_smoke_curl
  write_remote_artifact
  export PATH="$WORK/bin:/usr/bin:/bin"
  remote_env
  export FAKE_PROBE_TRANSPORT=1
  local status=0
  set +e
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 0 ]]
  grep -q "not treated as an application failure" "$WORK/err"
  if grep -q "son-yorum-rollback" "$GCLOUD_LOG"; then
    die "a missing probe rolled production back"
  fi
  : >"$GCLOUD_LOG"
  unset FAKE_PROBE_TRANSPORT
  export FAKE_SCP_FAIL=1
  set +e
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 3 ]]
  grep -q "uploading the archive" "$WORK/err"
  if grep -q "son-yorum-rollback" "$GCLOUD_LOG"; then
    die "an upload failure rolled production back"
  fi
}

test_remote_corrupt_artifact() {
  new_work
  install_gcloud
  write_remote_artifact
  export PATH="$WORK/bin:/usr/bin:/bin"
  printf 'tampered\n' >>"$WORK/artifact/son-yorum-${SHA_A}.tar.gz"
  remote_env
  run_fail "$ROOT/deploy/ci/remote-deploy.sh" >/dev/null
  [[ ! -s "$GCLOUD_LOG" ]]
}

test_remote_legacy_metadata() {
  new_work
  install_gcloud
  install_smoke_curl
  write_remote_artifact
  export PATH="$WORK/bin:/usr/bin:/bin"
  jq '{release, image_id: .config_digest, archive_sha256, architecture}' \
    "$WORK/artifact/release-meta.json" >"$WORK/artifact/release-meta.legacy.json"
  mv "$WORK/artifact/release-meta.legacy.json" "$WORK/artifact/release-meta.json"
  remote_env
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  grep -q "${IMAGE_A} ${IMAGE_A}" "$GCLOUD_LOG"
}

for required_cmd in flock jq python3 sha256sum timeout gzip; do
  if ! command -v "$required_cmd" >/dev/null 2>&1; then
    echo "${required_cmd} is required" >&2
    exit 1
  fi
done

run_test "entrypoint success" test_entry_success
run_test "entrypoint production registry annotations" test_entry_production_registry_annotations
run_test "entrypoint distinct descriptor and config" test_entry_distinct_descriptor_and_config
run_test "entrypoint cross-store descriptor change" test_entry_cross_store_descriptor_change
run_test "entrypoint rejects caller-reported id bypass" test_entry_rejects_reported_id_bypass
run_test "legacy migration requires verified linkage" test_legacy_migration_requires_verified_link
run_test "missing archive" test_missing_archive
run_test "corrupt checksum" test_corrupt_checksum
run_test "invalid commit sha" test_invalid_sha
run_test "image id mismatch" test_image_id_mismatch
run_test "existing sha image id" test_existing_sha_conflict
run_test "symlink and hardlink" test_symlink_and_hardlink
run_test "concurrent entrypoint" test_concurrent_entry
run_test "authorization and repository copy" test_authorization_and_repository_copy
run_test "rollback rejects arguments" test_rollback_rejects_arguments
run_test "image release mismatch" test_release_inside_image_mismatch
run_test "architecture rejected" test_arch_rejected
run_test "stale deployment source" test_stale_source
run_test "publish missing tag" test_publish_missing_tag
run_test "publish identical tag" test_publish_same_image_skips_push
run_test "publish multiline Docker and OCI manifests" test_publish_multiline_docker_and_oci_manifests
run_test "publish conflicting tag" test_publish_conflict_does_not_push
run_test "publish ignores caller Buildx metadata" test_publish_ignores_caller_build_metadata
run_test "publish verifies config without archive directory" test_publish_verifies_config_without_archive_dir
run_test "publish callers avoid Buildx metadata" test_publish_callers_avoid_build_metadata
run_test "labeled GHCR identity workflow is isolated" test_labeled_ghcr_identity_workflow_is_isolated
run_test "publish rejects latest" test_publish_rejects_latest
run_test "publish rejects bad registry responses" test_publish_rejects_bad_registry_responses
run_test "smoke ok and unrelated site" test_smoke_ok_and_unrelated
run_test "smoke external failure" test_smoke_external_does_not_look_like_app_failure
run_test "smoke confirmed local failure" test_smoke_confirmed_local_failure
run_test "remote deploy stays closed" test_remote_refuses_without_authorization
run_test "remote deploy success and smoke classes" test_remote_success_and_failures
run_test "remote corrupt artifact" test_remote_corrupt_artifact
run_test "remote legacy metadata" test_remote_legacy_metadata
run_test "socket probe is one argument" test_socket_url_is_one_remote_argument
run_test "archive rejection and layouts" test_archive_rejections_and_real_layouts
run_test "intake fifo does not block" test_intake_fifo_does_not_block
run_test "integration strict not-run fails" test_integration_strict_not_run_fails
run_test "intake race mode and owner" test_intake_race_mode_and_owner
run_test "sidecar symlinks are not read" test_sidecar_symlinks_are_not_read
run_test "identity conflict and retry" test_identity_conflict_and_retry
run_test "identity symlink and local tag" test_identity_symlink_and_local_tag
run_test "postgres restored after failed load" test_postgres_restored_when_load_fails
run_test "recovery holds the deployment lock" test_recovery_holds_the_deployment_lock
run_test "group writable script rejected" test_group_writable_script_rejected
run_test "staging cleanup and retention" test_staging_cleanup_and_retention
run_test "smoke missing probe" test_smoke_missing_probe
run_test "remote missing probe and upload failure" test_remote_missing_probe_and_upload_failure

printf 'Passed %s, failed %s\n' "$passed" "$failed"
[[ "$failed" == 0 ]]
