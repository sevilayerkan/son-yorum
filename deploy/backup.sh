#!/usr/bin/env bash
# Writes a custom-format pg_dump. Prints only the dump path.
set -euo pipefail
# shellcheck disable=SC1091
source "$(dirname "$0")/common.sh"
require_safe_env

umask 077
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
out="$BACKUP_DIR/son-yorum-$stamp.dump"
tmp="$(mktemp "$BACKUP_DIR/.son-yorum.XXXXXX")"
chmod 600 "$tmp"

cleanup() {
  rm -f "$tmp"
}
trap cleanup EXIT

if ! compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-password >"$tmp"; then
  echo "pg_dump failed." >&2
  exit 1
fi
magic="$(head -c 5 "$tmp" || true)"
if [[ "$magic" != "PGDMP" ]]; then
  echo "pg_dump did not write a custom-format archive." >&2
  exit 1
fi
mv "$tmp" "$out"
trap - EXIT
chmod 600 "$out"

retention="${BACKUP_RETENTION_DAYS:-14}"
if ! [[ "$retention" =~ ^[0-9]+$ ]]; then
  echo "BACKUP_RETENTION_DAYS must be a non-negative integer." >&2
  exit 1
fi
find "$BACKUP_DIR" -type f -name 'son-yorum-*.dump' -mtime "+$retention" -delete

printf '%s\n' "$out"
