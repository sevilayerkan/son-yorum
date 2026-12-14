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
}

install_entry_docker() {
  cat >"$WORK/bin/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "${DOCKER_LOG:?}"
cmd="${1:-}"
sub="${2:-}"
case "$cmd" in
  load)
    cat >/dev/null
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
  image)
    if [[ "$sub" == "inspect" ]]; then
      if [[ ! -f "${FAKE_DIR}/loaded" ]]; then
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
  chmod 755 "$WORK/bin/docker" "$WORK/deploy.sh"
}

write_archive() {
  printf 'image-bytes\n' | gzip -c >"$WORK/staging/son-yorum-${SHA_A}.tar.gz"
  ARCHIVE_SUM="$(sha256sum "$WORK/staging/son-yorum-${SHA_A}.tar.gz" | awk '{ print $1 }')"
  export ARCHIVE_SUM
}

entry_env() {
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$IMAGE_A"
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
  run_entry "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A"
  assert_no_pull
  grep -q '^load$' "$DOCKER_LOG" || grep -q '^load ' "$DOCKER_LOG"
  [[ "$(sed -n '1p' "$WORK/receipt")" == "son-yorum:sha-${SHA_A}" ]]
  [[ "$(sed -n '2p' "$WORK/receipt")" == "offline" ]]
  [[ "$(tr -d '\n' <"$WORK/state/image-ids/${SHA_A}")" == "$IMAGE_A" ]]
  [[ "$(cat "$WORK/marker")" == "marker" ]]
  grep -q "Loaded son-yorum:sha-${SHA_A}" "$WORK/err"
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
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$SUM_OTHER" "$IMAGE_A" "extra" >/dev/null
  grep -q "Usage:" "$WORK/err"
}

test_image_id_mismatch() {
  new_work
  install_entry_docker
  write_archive
  export EXPECTED_SHA="$SHA_A"
  export FAKE_IMAGE_ID="$IMAGE_B"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >/dev/null
  grep -q "Image id does not match the loaded image." "$WORK/err"
  assert_no_receipt
}

test_existing_sha_conflict() {
  new_work
  install_entry_docker
  write_archive
  mkdir -p "$WORK/state/image-ids"
  printf '%s\n' "$IMAGE_B" >"$WORK/state/image-ids/${SHA_A}"
  chmod 600 "$WORK/state/image-ids/${SHA_A}"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >/dev/null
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
  run_fail "$ROOT/deploy/production-rollback.sh" >/dev/null
  grep -q "Deploy authorization is not installed." "$WORK/err"
}

test_release_inside_image_mismatch() {
  new_work
  install_entry_docker
  write_archive
  export EXPECTED_SHA="$SHA_A"
  export FAKE_RELEASE="$SHA_B"
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >/dev/null
  grep -q "/app/RELEASE does not match" "$WORK/err"
  assert_no_receipt
  assert_no_pull
}

test_arch_rejected() {
  new_work
  install_entry_docker
  write_archive
  export EXPECTED_SHA="$SHA_A"
  export FAKE_ARCH=arm64
  run_fail "$ROOT/deploy/production-entry.sh" "$SHA_A" "$ARCHIVE_SUM" "$IMAGE_A" >/dev/null
  grep -q "linux/amd64" "$WORK/err"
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
    printf 'saved-image'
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
  printf '%s\n' '{"token":"registry-token"}' >"$output"
  exit 0
fi
if [[ -f "${FAKE_DIR}/pushed" || "${FAKE_REMOTE:-missing}" == "same" ]]; then
  code="200 OK"
  digest="${FAKE_IMAGE_ID:?}"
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
printf 'HTTP/1.1 %s\r\nDocker-Content-Digest: %s\r\n' "$code" "$manifest" >"$headers"
printf '{"config":{"mediaType":"application/vnd.docker.container.image.v1+json","size":1,"digest":"%s"},"layers":[]}\n' "$digest" >"$output"
EOF
  chmod 755 "$WORK/bin/docker" "$WORK/bin/curl"
  export PATH="$WORK/bin:/usr/bin:/bin"
  export CURL_LOG="$WORK/curl.log"
  : >"$CURL_LOG"
  export FAKE_IMAGE_ID="$IMAGE_A"
  export FAKE_OTHER_ID="$IMAGE_B"
  export FAKE_MANIFEST="$MANIFEST_A"
  export FAKE_REMOTE=missing
}

publish_env() {
  export LOCAL_TAG="son-yorum:sha-${SHA_A}"
  export RELEASE_SHA="$SHA_A"
  export GHCR_USER="builder"
  export GHCR_TOKEN="super-secret-token"
  export REMOTE_TAG="ghcr.io/sevilayerkan/son-yorum:sha-${SHA_A}"
  unset TAG_FILE ARCHIVE_DIR DIGEST_OUT || true
}

test_publish_missing_tag() {
  install_registry_fakes
  publish_env
  export ARCHIVE_DIR="$WORK/export"
  export FAKE_REMOTE=missing
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  [[ -f "$FAKE_DIR/pushed" ]]
  grep -q "image_id=${IMAGE_A}" "$WORK/out"
  grep -q "ghcr_digest=${MANIFEST_A}" "$WORK/out"
  [[ -f "$ARCHIVE_DIR/son-yorum-${SHA_A}.tar.gz" ]]
  [[ -f "$ARCHIVE_DIR/release-meta.json" ]]
  if grep -q "super-secret-token" "$WORK/out" "$ARCHIVE_DIR/release-meta.json" "$CURL_LOG"; then
    die "registry token appeared in output"
  fi
  grep -q "\"release\":\"${SHA_A}\"" "$ARCHIVE_DIR/release-meta.json"
  grep -q "\"image_id\":\"${IMAGE_A}\"" "$ARCHIVE_DIR/release-meta.json"
  (
    cd "$ARCHIVE_DIR"
    sha256sum -c "son-yorum-${SHA_A}.tar.gz.sha256" >/dev/null
  )
}

test_publish_same_image_skips_push() {
  install_registry_fakes
  publish_env
  export FAKE_REMOTE=same
  "$ROOT/deploy/ci/push-immutable-tag.sh" >"$WORK/out" 2>"$WORK/err"
  if [[ -f "$FAKE_DIR/pushed" ]]; then
    die "an identical SHA tag was pushed again"
  fi
  grep -q "ghcr_digest=${MANIFEST_A}" "$WORK/out"
}

test_publish_conflict_does_not_push() {
  install_registry_fakes
  publish_env
  export FAKE_REMOTE=conflict
  run_fail "$ROOT/deploy/ci/push-immutable-tag.sh" >/dev/null
  grep -q "Refusing to replace" "$WORK/err"
  if [[ -f "$FAKE_DIR/pushed" ]]; then
    die "a conflicting SHA tag was pushed"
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
if [[ "$*" == *son-yorum-rollback* ]]; then
  if [[ "${FAKE_ROLLBACK_FAIL:-}" == "1" ]]; then
    exit 1
  fi
  exit 0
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
  : >"$GCLOUD_LOG"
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
  printf '%s\n' "{\"release\":\"${SHA_A}\",\"image_id\":\"${IMAGE_A}\",\"archive_sha256\":\"${sum}\",\"architecture\":\"amd64\"}" \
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
  if grep -q "son-yorum-rollback" "$GCLOUD_LOG"; then
    die "a healthy deploy was rolled back"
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
  grep -q "son-yorum-rollback" "$GCLOUD_LOG"
  grep -q "DEPLOYMENT_FAILED_RECOVERY_OK" "$WORK/err"

  : >"$GCLOUD_LOG"
  export FAKE_ROLLBACK_FAIL=1
  set +e
  "$ROOT/deploy/ci/remote-deploy.sh" >"$WORK/out" 2>"$WORK/err"
  status=$?
  set -e
  [[ "$status" -eq 1 ]]
  grep -q "ROLLBACK_FAILED" "$WORK/err"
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

if ! command -v flock >/dev/null 2>&1; then
  echo "flock is required" >&2
  exit 1
fi

run_test "entrypoint success" test_entry_success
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
run_test "publish conflicting tag" test_publish_conflict_does_not_push
run_test "publish rejects latest" test_publish_rejects_latest
run_test "smoke ok and unrelated site" test_smoke_ok_and_unrelated
run_test "smoke external failure" test_smoke_external_does_not_look_like_app_failure
run_test "smoke confirmed local failure" test_smoke_confirmed_local_failure
run_test "remote deploy stays closed" test_remote_refuses_without_authorization
run_test "remote deploy success and smoke classes" test_remote_success_and_failures
run_test "remote corrupt artifact" test_remote_corrupt_artifact

printf 'Passed %s, failed %s\n' "$passed" "$failed"
[[ "$failed" == 0 ]]
