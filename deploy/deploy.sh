#!/usr/bin/env bash
# Manual production deploy. Does not run from GitHub Actions.
# Switching the image does not reverse database migrations.
set -euo pipefail
source "$(dirname "$0")/common.sh"

image="${1:-}"
if [[ -z "$image" ]]; then
  echo "Usage: deploy.sh <image tag or digest>" >&2
  exit 1
fi
if [[ "$image" == "latest" || "$image" == *:latest ]]; then
  echo "Refusing a floating tag." >&2
  exit 1
fi
if [[ "$image" != */* && "${SON_YORUM_ALLOW_LOCAL:-}" != "1" ]]; then
  echo "Refusing a local image name. Set SON_YORUM_ALLOW_LOCAL=1 only in a lab." >&2
  exit 1
fi
require_safe_env
echo "Image rollback will not undo database migrations. The pre-deploy dump is the recovery point." >&2

compose up -d postgres
ready=0
for _ in $(seq 1 30); do
  if compose exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done
if [[ "$ready" != 1 ]]; then
  echo "PostgreSQL did not become ready." >&2
  exit 1
fi

dump="$("$ROOT/deploy/backup.sh")"
echo "Pre-deploy backup: $dump" >&2

if [[ "$image" == */* ]]; then
  docker pull "$image"
else
  docker image inspect "$image" >/dev/null
fi
pinned="$(docker image inspect --format '{{if .RepoDigests}}{{index .RepoDigests 0}}{{else}}{{end}}' "$image")"
if [[ -n "$pinned" ]]; then
  image="$pinned"
fi

web_id="$(SON_YORUM_ALLOW_LOCAL="${SON_YORUM_ALLOW_LOCAL:-}" WEB_ROOT="$WEB_ROOT" "$ROOT/deploy/publish-frontend.sh" "$image")"

previous_image=""
previous_release=""
if [[ -f "$STATE_DIR/release-state" ]]; then
  # shellcheck disable=SC1091
  source "$STATE_DIR/release-state"
  previous_image="${current_image:-}"
  previous_release="${current_release:-}"
fi

export SON_YORUM_IMAGE="$image"
compose stop --timeout 30 app || true
if ! compose up -d --no-deps --force-recreate app; then
  echo "The new process did not start. Database migrations are not reversed." >&2
  exit 1
fi

healthy=0
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${APP_PORT:-3001}/health" | grep -q '"status":"ok"'; then
    healthy=1
    break
  fi
  sleep 2
done
if [[ "$healthy" != 1 ]]; then
  echo "Health check failed. Database migrations are not reversed." >&2
  if [[ -n "$previous_image" && "$previous_image" != "$image" ]]; then
    echo "Starting the previous image again." >&2
    SON_YORUM_IMAGE="$previous_image" compose up -d --no-deps --force-recreate app || true
  fi
  exit 1
fi

if [[ -L "$WEB_ROOT/current" ]]; then
  rm "$WEB_ROOT/current"
elif [[ -e "$WEB_ROOT/current" ]]; then
  echo "Refusing to switch releases: current exists and is not a symlink." >&2
  exit 1
fi
ln -s "$WEB_ROOT/releases/$web_id" "$WEB_ROOT/current"
if [[ ! -L "$WEB_ROOT/current" ]]; then
  echo "Refusing to switch releases: current is not a symlink." >&2
  exit 1
fi
# A leading double slash stays /app inside Linux and is not rewritten by Git Bash.
running="$(compose exec -T app cat //app/RELEASE | tr -d '\r\n')"
published="$(sed -n 's/.*"release"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$WEB_ROOT/current/release.json")"
if [[ "$running" != "$web_id" || "$published" != "$web_id" ]]; then
  echo "Deployed frontend and backend release ids differ." >&2
  exit 1
fi

if [[ "${SKIP_NGINX_RELOAD:-}" != "1" ]]; then
  nginx -t
  systemctl reload nginx
fi

umask 077
mkdir -p "$STATE_DIR"
cat >"$STATE_DIR/release-state" <<EOF
current_image=$(printf '%q' "$image")
current_release=$(printf '%q' "$web_id")
previous_image=$(printf '%q' "$previous_image")
previous_release=$(printf '%q' "$previous_release")
EOF
chmod 600 "$STATE_DIR/release-state"
echo "Running release ${web_id}." >&2
