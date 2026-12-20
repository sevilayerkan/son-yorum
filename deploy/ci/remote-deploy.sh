#!/usr/bin/env bash
# Uploads one verified archive over IAP and runs the fixed server entrypoint.
# The runner never calls rollback. Confirmed local recovery happens on the
# server, inside the deployment lock, before this command returns.
# Exit 0: deployed. Exit 1: server rejected the deploy or reported a local
# application failure it already tried to recover. Exit 2: public checks
# failed. Exit 3: SSH/IAP transport failed or a probe result was missing.
# Missing output is not treated as an application failure.
set -euo pipefail

if [[ "${SON_YORUM_DEPLOY_AUTHORIZATION:-}" != "installed" ]]; then
  echo "Production deployment is fail-closed until the server entrypoint is installed and SON_YORUM_DEPLOY_AUTHORIZATION=installed is set on the production environment." >&2
  exit 1
fi

: "${COMMIT_SHA:?}"
: "${ARCHIVE_DIR:?}"
: "${GCP_PROJECT:?}"
: "${GCP_ZONE:?}"
: "${GCP_INSTANCE:?}"

if [[ ! "$COMMIT_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Refusing a commit SHA that is not 40 lowercase hex characters." >&2
  exit 1
fi
if [[ ! "$GCP_PROJECT" =~ ^[a-z][a-z0-9-]{4,61}[a-z0-9]$ ]]; then
  echo "Refusing GCP project id." >&2
  exit 1
fi
if [[ ! "$GCP_ZONE" =~ ^[a-z]+-[a-z]+[0-9]+-[a-z]$ ]]; then
  echo "Refusing GCP zone." >&2
  exit 1
fi
if [[ ! "$GCP_INSTANCE" =~ ^[a-z][a-z0-9-]{0,62}$ ]]; then
  echo "Refusing GCP instance name." >&2
  exit 1
fi

public_base="${PUBLIC_BASE:-https://sonyorum.notdepressed.dev}"
unrelated="${UNRELATED_URL:-https://notdepressed.dev}"
root="$(cd "$(dirname "$0")/../.." && pwd)"
archive="${ARCHIVE_DIR}/son-yorum-${COMMIT_SHA}.tar.gz"
checksum_file="${archive}.sha256"
meta="${ARCHIVE_DIR}/release-meta.json"

if [[ -L "$archive" || -L "$checksum_file" || -L "$meta" ]]; then
  echo "Refusing a symlinked deploy artifact." >&2
  exit 1
fi
if [[ ! -f "$archive" || ! -f "$checksum_file" || ! -f "$meta" ]]; then
  echo "Deploy artifact is incomplete." >&2
  exit 1
fi
if [[ "$(stat -c '%s' "$meta")" -gt 4096 ]]; then
  echo "Refusing release metadata that is too large." >&2
  exit 1
fi
(
  cd "$ARCHIVE_DIR"
  sha256sum -c "son-yorum-${COMMIT_SHA}.tar.gz.sha256"
)
sum="$(awk 'NR==1 { print $1 }' "$checksum_file")"
if [[ ! "$sum" =~ ^[0-9a-f]{64}$ ]]; then
  echo "Refusing an archive checksum that is not 64 lowercase hex characters." >&2
  exit 1
fi

if ! command -v jq >/dev/null 2>&1; then
  echo "jq is required to validate release metadata." >&2
  exit 1
fi
meta_schema="$(jq -er '.schema_version // 1' "$meta" 2>/dev/null || true)"
meta_release="$(jq -er '.release | select(type == "string")' "$meta" 2>/dev/null || true)"
meta_sum="$(jq -er '.archive_sha256 | select(type == "string")' "$meta" 2>/dev/null || true)"
if [[ "$meta_schema" == "2" ]]; then
  meta_config="$(jq -er '.config_digest | select(type == "string")' "$meta" 2>/dev/null || true)"
  meta_local_id="$(jq -er '.local_image_id | select(type == "string")' "$meta" 2>/dev/null || true)"
  meta_registry="$(jq -er '.registry_manifest_digest | select(type == "string")' "$meta" 2>/dev/null || true)"
elif [[ "$meta_schema" == "1" ]]; then
  meta_config="$(jq -er '.image_id | select(type == "string")' "$meta" 2>/dev/null || true)"
  meta_local_id="$meta_config"
  meta_registry="$(jq -er '.ghcr_digest // empty' "$meta" 2>/dev/null || true)"
else
  meta_config=""
  meta_local_id=""
  meta_registry=""
fi
if [[ "$meta_release" != "$COMMIT_SHA" || "$meta_sum" != "$sum" || ! "$meta_config" =~ ^sha256:[0-9a-f]{64}$ || ! "$meta_local_id" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "Release metadata does not match the archive." >&2
  exit 1
fi
if [[ "$meta_schema" == "2" && ! "$meta_registry" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "Release metadata does not include a registry manifest digest." >&2
  exit 1
fi

if ! command -v timeout >/dev/null 2>&1; then
  echo "timeout is required so SSH and IAP calls cannot wait forever." >&2
  exit 1
fi

ssh_flags=(
  --ssh-flag=-o
  --ssh-flag=ConnectTimeout=20
  --ssh-flag=-o
  --ssh-flag=ConnectionAttempts=1
  --ssh-flag=-o
  --ssh-flag=ServerAliveInterval=15
  --ssh-flag=-o
  --ssh-flag=ServerAliveCountMax=2
)

run_gcloud_ssh() {
  local timeout_seconds="$1"
  local remote_command="$2"
  timeout "$timeout_seconds" gcloud compute ssh "$GCP_INSTANCE" \
    --project "$GCP_PROJECT" \
    --zone "$GCP_ZONE" \
    --tunnel-through-iap \
    --quiet \
    "${ssh_flags[@]}" \
    --command "$remote_command"
}

socket_probe_remote_command() {
  local url="http://127.0.0.1:3001/socket.io/?EIO=4&transport=polling"
  printf 'curl --connect-timeout 3 --max-time 5 --retry 4 --retry-delay 2 --retry-connrefused -fsS -- %q' "$url"
}

scp_ok=0
scp_attempt=1
while (( scp_attempt <= 2 )); do
  if timeout 180 gcloud compute scp \
    --project "$GCP_PROJECT" \
    --zone "$GCP_ZONE" \
    --tunnel-through-iap \
    --quiet \
    --scp-flag=-o \
    --scp-flag=ConnectTimeout=20 \
    "$archive" "$checksum_file" "$meta" \
    "${GCP_INSTANCE}:/opt/staging/son-yorum/"; then
    scp_ok=1
    break
  fi
  scp_attempt=$((scp_attempt + 1))
done
if [[ "$scp_ok" != 1 ]]; then
  echo "SSH/IAP transport failed while uploading the archive. Production was not rolled back." >&2
  exit 3
fi

probe_dir="$(mktemp -d)"
cleanup() {
  rm -rf -- "$probe_dir"
}
trap cleanup EXIT

deploy_status=0
run_gcloud_ssh 1200 "sudo -- /usr/local/sbin/son-yorum-deploy ${COMMIT_SHA} ${sum} ${meta_config} ${meta_local_id}" \
  >"$probe_dir/deploy.out" 2>"$probe_dir/deploy.err" || deploy_status=$?
deploy_combined="$(cat "$probe_dir/deploy.out" "$probe_dir/deploy.err" 2>/dev/null || true)"
if [[ "$deploy_combined" == *"DEPLOY_RESULT=confirmed-application-failure"* ]]; then
  echo "Confirmed local application failure was recovered inside the server deployment transaction. The runner did not roll back." >&2
  exit 1
fi
if [[ "$deploy_combined" != *"DEPLOY_RESULT=ok"* && "$deploy_combined" != *"DEPLOY_RESULT=rejected"* ]]; then
  echo "SSH/IAP transport failed or the server result marker was missing. Missing output is not proof of an application failure. Production was not rolled back." >&2
  exit 3
fi
if [[ "$deploy_combined" != *"DEPLOY_RESULT=ok"* ]]; then
  echo "The server rejected the deployment. The runner did not roll back." >&2
  exit 1
fi
if [[ "$deploy_status" -ne 0 ]]; then
  echo "The server reported success but the SSH status was ${deploy_status}. The runner did not roll back." >&2
fi

probe_once() {
  local outfile="$1"
  local remote_command="$2"
  local attempt=1
  : >"$outfile"
  while (( attempt <= 3 )); do
    if run_gcloud_ssh 30 "$remote_command" >"$outfile"; then
      if [[ -s "$outfile" ]]; then
        return 0
      fi
    fi
    : >"$outfile"
    attempt=$((attempt + 1))
  done
  return 1
}

probe_once "$probe_dir/health" "curl --connect-timeout 3 --max-time 5 --retry 4 --retry-delay 2 --retry-connrefused -fsS http://127.0.0.1:3001/health" || true
probe_once "$probe_dir/release" "cat /var/www/son-yorum/current/release.json" || true
probe_once "$probe_dir/socket" "$(socket_probe_remote_command)" || true

set +e
bash "$root/deploy/smoke.sh" \
  --expected-sha "$COMMIT_SHA" \
  --public-base "$public_base" \
  --unrelated "$unrelated" \
  --local-health-file "$probe_dir/health" \
  --local-release-file "$probe_dir/release" \
  --local-socket-file "$probe_dir/socket" \
  >"$probe_dir/smoke.txt"
smoke_status=$?
set -e
cat "$probe_dir/smoke.txt"

if [[ "$smoke_status" -eq 1 ]]; then
  echo "A later local probe reported application failure. The runner will not roll back. An administrator can run rollback on the server." >&2
  exit 1
fi
if [[ "$smoke_status" -eq 2 ]]; then
  echo "Public checks failed. The local application was healthy, so production was not rolled back." >&2
  exit 2
fi
if [[ "$smoke_status" -eq 3 ]]; then
  if grep -q '^PUBLIC_HEALTH=ok$' "$probe_dir/smoke.txt" \
    && grep -q '^PUBLIC_FRONTEND=ok$' "$probe_dir/smoke.txt" \
    && grep -q '^PUBLIC_RELEASE=ok$' "$probe_dir/smoke.txt" \
    && grep -q '^SOCKET_IO=ok$' "$probe_dir/smoke.txt"; then
    echo "A local SSH probe result was missing. The server had already confirmed the application and the public checks passed. Missing probe output was not treated as an application failure and production was not rolled back." >&2
    exit 0
  fi
  echo "SSH/IAP probe output was missing. Missing probe output is not proof of an application failure. Production was not rolled back." >&2
  exit 3
fi
if [[ "$smoke_status" -ne 0 ]]; then
  echo "Smoke checks returned ${smoke_status}." >&2
  exit "$smoke_status"
fi
