#!/usr/bin/env bash
# Rejects a deployment that is not a trusted main-branch push of the current tip.
# Usage: assert-production-source.sh EVENT REF SHA HEAD_REF REPOSITORY TIP
set -euo pipefail

event="${1:-}"
ref="${2:-}"
sha="${3:-}"
head_ref="${4:-}"
repository="${5:-}"
tip="${6:-}"

if [[ "$event" != "push" ]]; then
  echo "Refusing event ${event:-<empty>}." >&2
  exit 1
fi
if [[ "$ref" != "refs/heads/main" ]]; then
  echo "Refusing ref ${ref:-<empty>}." >&2
  exit 1
fi
if [[ -n "$head_ref" ]]; then
  echo "Refusing a pull request." >&2
  exit 1
fi
if [[ "$repository" != "sevilayerkan/son-yorum" ]]; then
  echo "Refusing repository ${repository:-<empty>}." >&2
  exit 1
fi
if [[ ! "$sha" =~ ^[0-9a-f]{40}$ || ! "$tip" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Refusing a commit SHA that is not 40 lowercase hex characters." >&2
  exit 1
fi
if [[ "$sha" != "$tip" ]]; then
  echo "Refusing stale commit ${sha}. main is ${tip}." >&2
  exit 1
fi
