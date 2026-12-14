#!/usr/bin/env bash
# Uploads one verified archive over IAP and runs the fixed server entrypoint.
# Public smoke failures do not roll back a locally healthy application.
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

meta_release="$(sed -n 's/.*"release":"\([0-9a-f]\{40\}\)".*/\1/p' "$meta")"
meta_image="$(sed -n 's/.*"image_id":"\(sha256:[0-9a-f]\{64\}\)".*/\1/p' "$meta")"
meta_sum="$(sed -n 's/.*"archive_sha256":"\([0-9a-f]\{64\}\)".*/\1/p' "$meta")"
if [[ "$meta_release" != "$COMMIT_SHA" || "$meta_sum" != "$sum" || ! "$meta_image" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "Release metadata does not match the archive." >&2
  exit 1
fi

gcloud compute scp \
  --project "$GCP_PROJECT" \
  --zone "$GCP_ZONE" \
  --tunnel-through-iap \
  --quiet \
  "$archive" "$checksum_file" "$meta" \
  "${GCP_INSTANCE}:/opt/staging/son-yorum/"

gcloud compute ssh "$GCP_INSTANCE" \
  --project "$GCP_PROJECT" \
  --zone "$GCP_ZONE" \
  --tunnel-through-iap \
  --quiet \
  --command "sudo -- /usr/local/sbin/son-yorum-deploy ${COMMIT_SHA} ${sum} ${meta_image}"

probe_dir="$(mktemp -d)"
cleanup() {
  rm -rf -- "$probe_dir"
}
trap cleanup EXIT

gcloud compute ssh "$GCP_INSTANCE" \
  --project "$GCP_PROJECT" \
  --zone "$GCP_ZONE" \
  --tunnel-through-iap \
  --quiet \
  --command "curl --connect-timeout 3 --max-time 5 --retry 4 --retry-delay 2 --retry-connrefused -fsS http://127.0.0.1:3001/health" \
  >"$probe_dir/health" || true

gcloud compute ssh "$GCP_INSTANCE" \
  --project "$GCP_PROJECT" \
  --zone "$GCP_ZONE" \
  --tunnel-through-iap \
  --quiet \
  --command "cat /var/www/son-yorum/current/release.json" \
  >"$probe_dir/release" || true

gcloud compute ssh "$GCP_INSTANCE" \
  --project "$GCP_PROJECT" \
  --zone "$GCP_ZONE" \
  --tunnel-through-iap \
  --quiet \
  --command "curl --connect-timeout 3 --max-time 5 --retry 4 --retry-delay 2 --retry-connrefused -fsS http://127.0.0.1:3001/socket.io/?EIO=4&transport=polling" \
  >"$probe_dir/socket" || true

set +e
bash "$root/deploy/smoke.sh" \
  --expected-sha "$COMMIT_SHA" \
  --public-base "$public_base" \
  --unrelated "$unrelated" \
  --local-health-file "$probe_dir/health" \
  --local-release-file "$probe_dir/release" \
  --local-socket-file "$probe_dir/socket"
smoke_status=$?
set -e

if [[ "$smoke_status" -eq 1 ]]; then
  echo "Confirmed local application failure. Invoking the fixed rollback command." >&2
  if ! gcloud compute ssh "$GCP_INSTANCE" \
    --project "$GCP_PROJECT" \
    --zone "$GCP_ZONE" \
    --tunnel-through-iap \
    --quiet \
    --command "sudo -- /usr/local/sbin/son-yorum-rollback"; then
    echo "ROLLBACK_FAILED. The fixed rollback command did not succeed." >&2
    exit 1
  fi
  echo "DEPLOYMENT_FAILED_RECOVERY_OK. Smoke checks failed after deploy. Exit status is non-zero." >&2
  exit 1
fi
if [[ "$smoke_status" -eq 2 ]]; then
  echo "Public checks failed. The local application was healthy, so production was not rolled back." >&2
  exit 2
fi
if [[ "$smoke_status" -ne 0 ]]; then
  echo "Smoke checks returned ${smoke_status}." >&2
  exit "$smoke_status"
fi
