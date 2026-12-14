#!/usr/bin/env bash
# Administrative Compose entry. Reads the active image and mode from release-state.
# Does not deploy. An image assignment in the environment file is ignored.
set -euo pipefail
# shellcheck disable=SC1091
source "$(dirname "$0")/common.sh"

if [[ "$#" -lt 1 ]]; then
  echo "Usage: compose.sh <docker compose arguments>" >&2
  exit 1
fi
unset SON_YORUM_ACTIVE_IMAGE SON_YORUM_PULL_POLICY SON_YORUM_IMAGE
compose "$@"
