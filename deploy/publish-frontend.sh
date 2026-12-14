#!/usr/bin/env bash
# Copies /app/web from an image into a versioned directory.
# Prints the release id. Does not change the current symlink and does not pull in offline mode.
set -euo pipefail
# shellcheck disable=SC1091
source "$(dirname "$0")/lib.sh"

image="${1:-}"
if [[ -z "$image" ]]; then
  echo "Usage: publish-frontend.sh <image>" >&2
  exit 1
fi

DEPLOY_MODE="${DEPLOY_MODE:-registry}"
WEB_ROOT="${WEB_ROOT:-/var/www/son-yorum}"
assert_deploy_mode
assert_image_ref_for_mode "$image"

work="$(mktemp -d)"
cid=""
cleanup() {
  if [[ -n "$cid" ]]; then
    docker rm -f "$cid" >/dev/null 2>&1 || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT

if ! docker image inspect "$image" >/dev/null 2>&1; then
  if [[ "$DEPLOY_MODE" == "offline" ]]; then
    echo "Image is not available locally: ${image}" >&2
    exit 1
  fi
fi

if [[ "$DEPLOY_MODE" == "offline" ]]; then
  cid="$(docker create --pull never "$image")"
else
  cid="$(docker create "$image")"
fi
docker cp "$cid:/app/RELEASE" "$work/RELEASE"
docker cp "$cid:/app/web" "$work/web"

id="$(tr -d '\r' <"$work/RELEASE")"
id="${id%$'\n'}"
if [[ "$id" == *$'\n'* ]]; then
  echo "Refusing a release id that spans multiple lines." >&2
  exit 1
fi
assert_release_id "$id"
image_sha=""
if image_sha="$(tag_commit_sha "$image")"; then
  if [[ "$image_sha" != "$id" ]]; then
    echo "Image tag commit and /app/RELEASE do not match." >&2
    exit 1
  fi
fi
json_id="$(release_id_from_json "$work/web/release.json")"
if [[ "$json_id" != "$id" ]]; then
  echo "The image server release and web release.json do not match." >&2
  exit 1
fi
stage_release_tree "$id" "$work/web"
