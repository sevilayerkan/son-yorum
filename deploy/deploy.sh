#!/usr/bin/env bash
# Manual production deploy. Does not run from GitHub Actions.
# The running process is stopped before the new one starts. This is not zero-downtime.
# Image rollback does not reverse database migrations. The pre-deploy dump is the recovery point.
set -euo pipefail
# shellcheck disable=SC1091
source "$(dirname "$0")/common.sh"

image="${1:-}"
if [[ -z "$image" ]]; then
  echo "Usage: DEPLOY_MODE=registry|offline deploy.sh <image tag or digest>" >&2
  exit 1
fi

DEPLOY_MODE="${DEPLOY_MODE:-registry}"
export DEPLOY_MODE
assert_deploy_mode
assert_image_ref_for_mode "$image"
acquire_deploy_lock
require_safe_env

echo "Image rollback will not undo database migrations. The pre-deploy dump is the recovery point. This is not a zero-downtime deploy." >&2

load_release_state
rollback_image="${current_image:-}"
rollback_release="${current_release:-}"
rollback_mode="${current_mode:-}"
kept_previous_image="${previous_image:-}"
kept_previous_release="${previous_release:-}"
kept_previous_mode="${previous_mode:-}"

# The candidate must be usable before PostgreSQL is changed or the app is stopped.
# Offline mode never pulls, including postgres:17-alpine. Registry mode still pulls.
if [[ "$DEPLOY_MODE" == "offline" ]]; then
  if ! docker image inspect "$image" >/dev/null 2>&1; then
    echo "Offline mode requires a locally loaded image. Refusing to pull: ${image}" >&2
    exit 1
  fi
  if ! docker image inspect postgres:17-alpine >/dev/null 2>&1; then
    echo "Offline mode requires postgres:17-alpine to be present locally. It will not be pulled." >&2
    exit 1
  fi
else
  if [[ "$image" == */* ]]; then
    docker pull "$image"
  elif ! docker image inspect "$image" >/dev/null 2>&1; then
    echo "Local image was not found: ${image}" >&2
    exit 1
  fi
fi

web_id="$(WEB_ROOT="$WEB_ROOT" "$ROOT/deploy/publish-frontend.sh" "$image")"
assert_release_id "$web_id"

if [[ "$DEPLOY_MODE" == "registry" ]]; then
  pinned="$(docker image inspect --format '{{if .RepoDigests}}{{index .RepoDigests 0}}{{else}}{{end}}' "$image")"
  if [[ -n "$pinned" ]]; then
    image="$pinned"
  fi
fi
export SON_YORUM_ACTIVE_IMAGE="$image"
SON_YORUM_PULL_POLICY="$(pull_policy_for_mode "$DEPLOY_MODE")"
export SON_YORUM_PULL_POLICY

compose up -d postgres
ready=0
postgres_attempts="${POSTGRES_READY_ATTEMPTS:-30}"
postgres_interval="${POSTGRES_READY_INTERVAL_SECONDS:-2}"
for _ in $(seq 1 "$postgres_attempts"); do
  if compose exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep "$postgres_interval"
done
if [[ "$ready" != 1 ]]; then
  echo "PostgreSQL did not become ready." >&2
  exit 1
fi

dump="$("$ROOT/deploy/backup.sh")"
echo "Pre-deploy backup: ${dump}" >&2
if [[ ! -f "$dump" ]]; then
  echo "Pre-deploy backup was not written." >&2
  exit 1
fi

restore_running_app() {
  local mode=""
  local policy=""
  if [[ -z "$rollback_image" ]]; then
    echo "No previously running image is recorded. The database was not restored." >&2
    return 0
  fi
  mode="$rollback_mode"
  if [[ -z "$mode" ]]; then
    echo "The previously running release has no recorded mode. Starting it without pulling." >&2
    mode="offline"
  fi
  policy="$(pull_policy_for_mode "$mode")"
  echo "Starting the previously running image again. Database migrations are not reversed." >&2
  if ! SON_YORUM_ACTIVE_IMAGE="$rollback_image" SON_YORUM_PULL_POLICY="$policy" DEPLOY_MODE="$mode" compose up -d --no-deps --force-recreate app; then
    echo "The previously running image did not start." >&2
    return 1
  fi
}

previous_frontend_target=""
if [[ -L "$WEB_ROOT/current" ]]; then
  previous_frontend_target="$(readlink -f "$WEB_ROOT/current" || true)"
fi

revert_frontend() {
  if [[ -n "$previous_frontend_target" ]]; then
    echo "Restoring the previous frontend release." >&2
    activate_frontend_target "$previous_frontend_target" || true
  fi
}

compose stop --timeout 30 app || true
if ! compose up -d --no-deps --force-recreate app; then
  echo "The new process did not start. Database migrations are not reversed." >&2
  restore_running_app || true
  exit 1
fi

healthy=0
health_attempts="${HEALTH_ATTEMPTS:-30}"
health_interval="${HEALTH_INTERVAL_SECONDS:-2}"
body=""
for _ in $(seq 1 "$health_attempts"); do
  body="$(curl -fsS "http://127.0.0.1:${APP_PORT:-3001}/health" 2>/dev/null || true)"
  if [[ "$body" == *'"status":"ok"'* ]]; then
    healthy=1
    break
  fi
  sleep "$health_interval"
done
if [[ "$healthy" != 1 ]]; then
  echo "Health check failed. Database migrations are not reversed." >&2
  restore_running_app || true
  exit 1
fi

running="$(compose exec -T app cat //app/RELEASE | tr -d '\r\n')"
if [[ "$running" != "$web_id" ]]; then
  echo "Running container release does not match the candidate release." >&2
  restore_running_app || true
  exit 1
fi

if ! activate_frontend_target "$WEB_ROOT/releases/$web_id"; then
  echo "Frontend activation failed. Database migrations are not reversed." >&2
  restore_running_app || true
  exit 1
fi

published="$(release_id_from_json "$WEB_ROOT/current/release.json")"
if [[ "$published" != "$web_id" ]]; then
  echo "Deployed frontend and backend release ids differ." >&2
  if [[ -n "$previous_frontend_target" ]]; then
    revert_frontend
  elif [[ -L "$WEB_ROOT/current" ]]; then
    rm -f "$WEB_ROOT/current"
  fi
  restore_running_app || true
  exit 1
fi

if [[ "${SKIP_NGINX_RELOAD:-}" != "1" ]]; then
  if ! nginx -t || ! systemctl reload nginx; then
    echo "Nginx reload failed. Restoring the previous release. Database migrations are not reversed." >&2
    revert_frontend
    restore_running_app || true
    exit 1
  fi
fi

new_previous_image="$rollback_image"
new_previous_release="$rollback_release"
new_previous_mode="$rollback_mode"
if [[ "$rollback_image" == "$image" && "$rollback_release" == "$web_id" && "$rollback_mode" == "$DEPLOY_MODE" ]]; then
  new_previous_image="$kept_previous_image"
  new_previous_release="$kept_previous_release"
  new_previous_mode="$kept_previous_mode"
fi
write_release_state "$image" "$web_id" "$DEPLOY_MODE" "$new_previous_image" "$new_previous_release" "$new_previous_mode"
echo "Running release ${web_id}." >&2
echo "Recorded ${image} (${DEPLOY_MODE}) in release-state. Use deploy/compose.sh for Compose." >&2
