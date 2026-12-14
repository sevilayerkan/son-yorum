#!/usr/bin/env bash
# Restores a custom-format dump into a new database.
# Refuses the production database name. Does not drop or overwrite an existing database.
set -euo pipefail
# shellcheck disable=SC1091
source "$(dirname "$0")/common.sh"
require_safe_env

dump="${1:-}"
target="${2:-}"
if [[ -z "$dump" || -z "$target" ]]; then
  echo "Usage: CONFIRM_RESTORE=restore-into-<database> restore.sh <dump file> <new database>" >&2
  exit 1
fi
if [[ ! -f "$dump" ]]; then
  echo "Dump file not found." >&2
  exit 1
fi
if [[ "$target" == "$POSTGRES_DB" || "$target" == "postgres" || "$target" == "template0" || "$target" == "template1" ]]; then
  echo "Refusing to restore into ${target}." >&2
  exit 1
fi
if ! [[ "$target" =~ ^[a-z_][a-z0-9_]{0,62}$ ]]; then
  echo "Database name must be a short lowercase identifier." >&2
  exit 1
fi
if [[ "${CONFIRM_RESTORE:-}" != "restore-into-${target}" ]]; then
  echo "Set CONFIRM_RESTORE=restore-into-${target} to continue." >&2
  exit 1
fi

exists="$(compose exec -T postgres psql -U "$POSTGRES_USER" -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = '$target'")"
if [[ "$exists" == "1" ]]; then
  echo "Database ${target} already exists. Refusing to write into it." >&2
  exit 1
fi

compose exec -T postgres createdb -U "$POSTGRES_USER" "$target"
if ! compose exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$target" --no-owner --no-privileges --exit-on-error <"$dump"; then
  echo "pg_restore failed. ${target} was created and was not dropped automatically." >&2
  exit 1
fi

echo "Restored into ${target}. Production database ${POSTGRES_DB} was not modified." >&2
compose exec -T postgres psql -U "$POSTGRES_USER" -d "$target" -Atc \
  "SELECT 'rooms', count(*) FROM rooms
   UNION ALL SELECT 'room_events', count(*) FROM room_events
   UNION ALL SELECT 'command_receipts', count(*) FROM command_receipts
   UNION ALL SELECT 'feedback', count(*) FROM feedback
   UNION ALL SELECT 'analytics_rooms', count(*) FROM analytics_rooms
   UNION ALL SELECT 'analytics_games', count(*) FROM analytics_games
   UNION ALL SELECT 'analytics_special_stats', count(*) FROM analytics_special_stats
   UNION ALL SELECT 'analytics_comment_wins', count(*) FROM analytics_comment_wins
   UNION ALL SELECT 'analytics_tweet_stats', count(*) FROM analytics_tweet_stats
   UNION ALL SELECT 'schema_migrations', count(*) FROM schema_migrations
   ORDER BY 1"
