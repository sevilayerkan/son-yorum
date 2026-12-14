# Shared helpers for the production scripts. Do not execute this file directly.
# shellcheck shell=bash

# shellcheck disable=SC1091
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1
ENV_FILE="${ENV_FILE:-$ROOT/.env.production}"
WEB_ROOT="${WEB_ROOT:-/var/www/son-yorum}"
STATE_DIR="${STATE_DIR:-/var/lib/son-yorum}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/son-yorum}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

# .env.production is sourced. It is a trusted administrative file: owner root
# (or the deploy user) and mode 600. See docs/DEPLOYMENT_GUIDE.md.
assert_trusted_admin_file "$ENV_FILE" "environment file"

# An explicit environment variable wins over the file so one invocation can
# select the candidate mode, the candidate image, or a one-shot legacy mode.
# Child scripts such as backup.sh source this file again and must keep that
# in-process image. SON_YORUM_IMAGE in the file is not a source of truth.
_saved_mode_set=0
_saved_image_set=0
_saved_pull_set=0
_saved_legacy_set=0
_saved_mode=""
_saved_image=""
_saved_pull=""
_saved_legacy=""
if [[ -n "${DEPLOY_MODE+x}" ]]; then
  _saved_mode_set=1
  _saved_mode="$DEPLOY_MODE"
fi
if [[ -n "${SON_YORUM_ACTIVE_IMAGE+x}" ]]; then
  _saved_image_set=1
  _saved_image="$SON_YORUM_ACTIVE_IMAGE"
fi
if [[ -n "${SON_YORUM_PULL_POLICY+x}" ]]; then
  _saved_pull_set=1
  _saved_pull="$SON_YORUM_PULL_POLICY"
fi
if [[ -n "${LEGACY_DEPLOY_MODE+x}" ]]; then
  _saved_legacy_set=1
  _saved_legacy="$LEGACY_DEPLOY_MODE"
fi

set -a
# shellcheck disable=SC1090,SC1091
source "$ENV_FILE"
set +a

if [[ "$_saved_mode_set" == 1 ]]; then
  DEPLOY_MODE="$_saved_mode"
fi
if [[ "$_saved_image_set" == 1 ]]; then
  SON_YORUM_ACTIVE_IMAGE="$_saved_image"
else
  unset SON_YORUM_ACTIVE_IMAGE
fi
if [[ "$_saved_pull_set" == 1 ]]; then
  SON_YORUM_PULL_POLICY="$_saved_pull"
else
  unset SON_YORUM_PULL_POLICY
fi
if [[ "$_saved_legacy_set" == 1 ]]; then
  LEGACY_DEPLOY_MODE="$_saved_legacy"
else
  unset LEGACY_DEPLOY_MODE
fi
unset SON_YORUM_IMAGE
unset _saved_mode_set _saved_image_set _saved_pull_set _saved_legacy_set
unset _saved_mode _saved_image _saved_pull _saved_legacy

DEPLOY_MODE="${DEPLOY_MODE:-registry}"
export DEPLOY_MODE
if [[ -n "${SON_YORUM_ACTIVE_IMAGE+x}" ]]; then
  export SON_YORUM_ACTIVE_IMAGE
fi
if [[ -n "${SON_YORUM_PULL_POLICY+x}" ]]; then
  export SON_YORUM_PULL_POLICY
fi
if [[ -n "${LEGACY_DEPLOY_MODE+x}" ]]; then
  export LEGACY_DEPLOY_MODE
fi

compose() {
  local cmd=""
  if [[ "$#" -lt 1 ]]; then
    echo "compose requires a command." >&2
    exit 1
  fi
  resolve_active_release
  cmd="$1"
  shift
  if [[ "$SON_YORUM_PULL_POLICY" == "never" ]]; then
    if [[ "$cmd" == "pull" ]]; then
      echo "Refusing to pull images in offline mode." >&2
      exit 1
    fi
    if [[ "$cmd" == "up" || "$cmd" == "create" || "$cmd" == "run" ]]; then
      docker compose -f "$ROOT/docker-compose.production.yml" --env-file "$ENV_FILE" "$cmd" --pull never "$@"
      return
    fi
  fi
  docker compose -f "$ROOT/docker-compose.production.yml" --env-file "$ENV_FILE" "$cmd" "$@"
}

require_safe_env() {
  if [[ -z "${POSTGRES_PASSWORD:-}" || "$POSTGRES_PASSWORD" == "change-me-local-only" || "$POSTGRES_PASSWORD" == "replace-me" ]]; then
    echo "Refusing the example database password." >&2
    exit 1
  fi
  case "${DATABASE_URL:-}" in
    *change-me-local-only*|*localhost*|*127.0.0.1*)
      echo "DATABASE_URL must target the internal postgres service, not a local development address." >&2
      exit 1
      ;;
  esac
  case "${DATABASE_URL:-}" in
    *"@postgres:5432/"*) ;;
    *)
      echo "DATABASE_URL must contain @postgres:5432/." >&2
      exit 1
      ;;
  esac
  if [[ -z "${TRUSTED_PROXIES:-}" ]]; then
    echo "TRUSTED_PROXIES is empty. Run deploy/measure-proxy-peer.sh first." >&2
    exit 1
  fi
  case ",${TRUSTED_PROXIES}," in
    *,127.0.0.1,*|*,::1,*)
      if [[ "${CONFIRM_TRUSTED_PROXIES:-}" != "measured" ]]; then
        echo "TRUSTED_PROXIES contains a loopback address. Keep it only when measure-proxy-peer.sh printed that address, then set CONFIRM_TRUSTED_PROXIES=measured." >&2
        exit 1
      fi
      ;;
  esac
  if [[ -n "${ADMIN_TOKEN:-}" && "${#ADMIN_TOKEN}" -lt 32 ]]; then
    echo "ADMIN_TOKEN must be at least 32 characters or be empty." >&2
    exit 1
  fi
}
