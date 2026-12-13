#!/usr/bin/env bash
# Starts the previously recorded image and static directory.
# Does not restore the database and does not reverse migrations.
set -euo pipefail
source "$(dirname "$0")/common.sh"

if [[ ! -f "$STATE_DIR/release-state" ]]; then
  echo "No release state is recorded." >&2
  exit 1
fi
# shellcheck disable=SC1091
source "$STATE_DIR/release-state"
if [[ -z "${previous_image:-}" || -z "${previous_release:-}" ]]; then
  echo "No previous release is recorded." >&2
  exit 1
fi
if [[ ! -d "$WEB_ROOT/releases/$previous_release" ]]; then
  echo "Previous static directory is missing." >&2
  exit 1
fi
echo "Rolling back to ${previous_release}. Database migrations applied by the newer image stay applied." >&2
echo "If that schema is incompatible, restore the pre-deploy dump into a new database. Do not point this script at the production database name." >&2
exec "$ROOT/deploy/deploy.sh" "$previous_image"
