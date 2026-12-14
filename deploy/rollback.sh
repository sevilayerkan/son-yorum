#!/usr/bin/env bash
# Starts the previously recorded image and static directory.
# Does not restore the database and does not reverse migrations.
# Acquires the deploy lock before reading release-state, then execs deploy.sh
# with that same lock held. deploy.sh must not flock again or this deadlocks.
set -euo pipefail
# shellcheck disable=SC1091
source "$(dirname "$0")/common.sh"

acquire_deploy_lock

if [[ ! -f "$STATE_DIR/release-state" ]]; then
  echo "No release state is recorded." >&2
  exit 1
fi
load_release_state
if [[ -z "${previous_image:-}" || -z "${previous_release:-}" ]]; then
  echo "No previous release is recorded." >&2
  exit 1
fi
if [[ -z "${previous_mode:-}" ]]; then
  if [[ "${LEGACY_DEPLOY_MODE:-}" == "registry" || "${LEGACY_DEPLOY_MODE:-}" == "offline" ]]; then
    echo "release-state has no previous_mode. Using LEGACY_DEPLOY_MODE=${LEGACY_DEPLOY_MODE} for this rollback." >&2
    previous_mode="$LEGACY_DEPLOY_MODE"
  else
    echo "release-state has no previous_mode. It was written before modes were stored. Set LEGACY_DEPLOY_MODE=registry or LEGACY_DEPLOY_MODE=offline. DEPLOY_MODE in the env file is not used." >&2
    exit 1
  fi
fi
DEPLOY_MODE="$previous_mode"
export DEPLOY_MODE
assert_deploy_mode
assert_release_id "$previous_release"
assert_image_ref_for_mode "$previous_image"
if [[ ! -d "$WEB_ROOT/releases/$previous_release" ]]; then
  echo "Previous static directory is missing." >&2
  exit 1
fi
echo "Rolling back to ${previous_release}. Database migrations applied by the newer image stay applied." >&2
echo "Image rollback does not reverse database migrations. If that schema is incompatible, restore the pre-deploy dump into a new database. Do not point this script at the production database name." >&2
exec env SON_YORUM_DEPLOY_LOCK_HELD=1 DEPLOY_MODE="$previous_mode" "$ROOT/deploy/deploy.sh" "$previous_image"
