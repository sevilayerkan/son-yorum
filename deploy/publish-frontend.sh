#!/usr/bin/env bash
# Copies /app/web from an image into a versioned directory.
# Prints the release id. Does not change the current symlink.
set -euo pipefail

image="${1:-}"
if [[ -z "$image" ]]; then
  echo "Usage: publish-frontend.sh <image>" >&2
  exit 1
fi
if [[ "$image" == "latest" || "$image" == *:latest ]]; then
  echo "Refusing a floating tag." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB_ROOT="${WEB_ROOT:-/var/www/son-yorum}"
work="$(mktemp -d)"
cid="$(docker create "$image")"
cleanup() {
  docker rm -f "$cid" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT

mkdir -p "$work"
docker cp "$cid:/app/RELEASE" "$work/RELEASE"
docker cp "$cid:/app/web" "$work/web"
id="$(tr -d '\r\n' <"$work/RELEASE")"
json_id="$(sed -n 's/.*"release"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$work/web/release.json")"
if [[ -z "$id" || "$id" != "$json_id" ]]; then
  echo "The image server release and web release.json do not match." >&2
  exit 1
fi
if [[ "$id" == "local" && "${SON_YORUM_ALLOW_LOCAL:-}" != "1" ]]; then
  echo "Refusing release id local. Build with RELEASE_ID set to a commit SHA for production." >&2
  exit 1
fi

dest="$WEB_ROOT/releases/$id"
rm -rf "$dest"
mkdir -p "$dest"
cp -a "$work/web/." "$dest/"
chmod -R a+rX "$dest"
printf '%s\n' "$id"
