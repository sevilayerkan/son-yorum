#!/usr/bin/env bash
# Production deploy. GitHub Actions does not execute this file.
# The installed entrypoint calls it after the image is loaded on the VM.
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
assert_backup_archive "$dump"
echo "Pre-deploy backup passed the custom-format check." >&2

previous_frontend_target=""
if [[ -L "$WEB_ROOT/current" ]]; then
  previous_frontend_target="$(readlink -f "$WEB_ROOT/current" || true)"
fi

state_snapshot="${STATE_DIR}/.release-state.pre-deploy"
rm -f -- "$state_snapshot"
if [[ -f "$STATE_DIR/release-state" ]]; then
  cp -- "$STATE_DIR/release-state" "$state_snapshot"
  chmod 600 "$state_snapshot"
fi

frontend_activated=0
mutated=0
deploy_handled=0

restore_state_snapshot() {
  local tmp=""
  if [[ -f "$state_snapshot" ]]; then
    if [[ -f "$STATE_DIR/release-state" ]] && cmp -s "$state_snapshot" "$STATE_DIR/release-state"; then
      return 0
    fi
    tmp="$(mktemp "${STATE_DIR}/release-state.restore.XXXXXX")"
    cp -- "$state_snapshot" "$tmp"
    chmod 600 "$tmp"
    if ! mv -f -- "$tmp" "$STATE_DIR/release-state"; then
      rm -f -- "$tmp"
      echo "ROLLBACK_FAILED: pre-deploy release-state could not be restored." >&2
      return 1
    fi
    return 0
  fi
  if [[ -f "$STATE_DIR/release-state" ]]; then
    rm -f -- "$STATE_DIR/release-state"
  fi
}

recover_previous() {
  local mode=""
  local policy=""
  local running=""
  local published=""
  if [[ "$frontend_activated" == 1 ]]; then
    echo "Restoring the previous frontend release." >&2
    if [[ -n "$previous_frontend_target" ]]; then
      if ! activate_frontend_target "$previous_frontend_target"; then
        echo "ROLLBACK_FAILED: previous frontend could not be restored." >&2
        return 1
      fi
    elif [[ -L "$WEB_ROOT/current" ]]; then
      rm -f -- "$WEB_ROOT/current"
    fi
  fi
  if ! restore_state_snapshot; then
    return 1
  fi
  if [[ -z "$rollback_image" ]]; then
    echo "No previously running image is recorded. The database was not restored." >&2
    return 0
  fi
  mode="$rollback_mode"
  if [[ -z "$mode" ]]; then
    echo "The previously running release has no recorded mode. Starting it without pulling." >&2
    mode="offline"
  fi
  if ! policy="$(pull_policy_for_mode "$mode")"; then
    echo "ROLLBACK_FAILED: deployment mode is not usable." >&2
    return 1
  fi
  echo "Starting the previously running image again. Database migrations are not reversed." >&2
  if ! SON_YORUM_ACTIVE_IMAGE="$rollback_image" SON_YORUM_PULL_POLICY="$policy" DEPLOY_MODE="$mode" compose up -d --no-deps --force-recreate app; then
    echo "ROLLBACK_FAILED: the previously running image did not start." >&2
    return 1
  fi
  if ! wait_for_local_health; then
    echo "ROLLBACK_FAILED: restored process failed the health check." >&2
    return 1
  fi
  if ! running="$(compose exec -T app cat //app/RELEASE | tr -d '\r\n')"; then
    echo "ROLLBACK_FAILED: could not read the restored backend release." >&2
    return 1
  fi
  if [[ "$running" != "$rollback_release" ]]; then
    echo "ROLLBACK_FAILED: backend release ${running} does not match ${rollback_release}." >&2
    return 1
  fi
  if ! published="$(release_id_from_json "$WEB_ROOT/current/release.json")"; then
    echo "ROLLBACK_FAILED: restored frontend release id is unreadable." >&2
    return 1
  fi
  if [[ "$published" != "$rollback_release" ]]; then
    echo "ROLLBACK_FAILED: frontend release ${published} does not match ${rollback_release}." >&2
    return 1
  fi
  if [[ -f "$state_snapshot" ]] && ! cmp -s "$state_snapshot" "$STATE_DIR/release-state"; then
    echo "ROLLBACK_FAILED: release-state does not match the pre-deploy snapshot." >&2
    return 1
  fi
  return 0
}

fail_deploy() {
  local reason="$1"
  trap - ERR
  deploy_handled=1
  echo "$reason" >&2
  if [[ "$mutated" != 1 ]]; then
    exit 1
  fi
  echo "Database migrations are not reversed." >&2
  if recover_previous; then
    if [[ -n "$rollback_image" ]]; then
      echo "DEPLOYMENT_FAILED_RECOVERY_OK. The candidate was not deployed. Exit status is non-zero." >&2
    fi
    exit 1
  fi
  echo "ROLLBACK_FAILED. The previous release was not restored. The database was not restored." >&2
  exit 1
}

on_unexpected_deploy_error() {
  local status=$?
  trap - ERR
  if [[ "$deploy_handled" == 1 ]]; then
    exit "$status"
  fi
  deploy_handled=1
  if [[ "$mutated" != 1 ]]; then
    exit "$status"
  fi
  echo "Unexpected failure after the application was changed (status ${status})." >&2
  echo "Database migrations are not reversed." >&2
  if recover_previous; then
    if [[ -n "$rollback_image" ]]; then
      echo "DEPLOYMENT_FAILED_RECOVERY_OK. The candidate was not deployed. Exit status is non-zero." >&2
    fi
    exit 1
  fi
  echo "ROLLBACK_FAILED. The previous release was not restored. The database was not restored." >&2
  exit 1
}

trap on_unexpected_deploy_error ERR
mutated=1

compose stop --timeout 30 app || true
if ! compose up -d --no-deps --force-recreate app; then
  fail_deploy "The new process did not start."
fi

if ! wait_for_local_health; then
  fail_deploy "Health check failed."
fi

running=""
if ! running="$(compose exec -T app cat //app/RELEASE | tr -d '\r\n')"; then
  fail_deploy "Could not read the running container release."
fi
if [[ "$running" != "$web_id" ]]; then
  fail_deploy "Running container release does not match the candidate release."
fi

if ! activate_frontend_target "$WEB_ROOT/releases/$web_id"; then
  fail_deploy "Frontend activation failed."
fi
frontend_activated=1

published=""
if ! published="$(release_id_from_json "$WEB_ROOT/current/release.json")"; then
  fail_deploy "Deployed frontend release id is unreadable."
fi
if [[ "$published" != "$web_id" ]]; then
  fail_deploy "Deployed frontend and backend release ids differ."
fi

if [[ "${SKIP_NGINX_RELOAD:-}" != "1" ]]; then
  if ! nginx -t || ! systemctl reload nginx; then
    fail_deploy "Nginx reload failed. Restoring the previous release."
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
if ! write_release_state "$image" "$web_id" "$DEPLOY_MODE" "$new_previous_image" "$new_previous_release" "$new_previous_mode"; then
  fail_deploy "Release-state persistence failed."
fi

load_release_state
if [[ "$current_image" != "$image" || "$current_release" != "$web_id" || "$current_mode" != "$DEPLOY_MODE" ]]; then
  fail_deploy "release-state does not match the running release."
fi

deploy_handled=1
trap - ERR
rm -f -- "$state_snapshot"
echo "Verified health, backend release, frontend release, and release-state." >&2
echo "Running release ${web_id}." >&2
echo "Recorded ${image} (${DEPLOY_MODE}) in release-state. Use deploy/compose.sh for Compose." >&2
