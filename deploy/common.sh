# Shared helpers for the production scripts. Do not execute this file directly.

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ENV_FILE="${ENV_FILE:-$ROOT/.env.production}"
WEB_ROOT="${WEB_ROOT:-/var/www/son-yorum}"
STATE_DIR="${STATE_DIR:-/var/lib/son-yorum}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/son-yorum}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

compose() {
  docker compose -f "$ROOT/docker-compose.production.yml" --env-file "$ENV_FILE" "$@"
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
