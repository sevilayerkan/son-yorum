#!/usr/bin/env bash
# Restricted rollback entrypoint.
# Install as /usr/local/sbin/son-yorum-rollback (root:root, mode 755).
# It accepts no arguments and only starts the previous release already recorded
# on this machine. It does not restore the database.
set -euo pipefail
umask 077

self="$(readlink -f "$0" 2>/dev/null || printf '%s' "$0")"
if [[ "$self" == "/usr/local/sbin/son-yorum-rollback" ]]; then
  unset SON_YORUM_ENTRY_TEST SON_YORUM_TEST_ROOT SON_YORUM_ALLOW_LOCAL SKIP_NGINX_RELOAD
  unset LD_PRELOAD LD_LIBRARY_PATH PYTHONPATH BASH_ENV ENV
  export PATH="/usr/sbin:/usr/bin:/sbin:/bin"
  installed=1
else
  installed=0
fi

if [[ "$installed" != 1 && "${SON_YORUM_ENTRY_TEST:-}" != "1" ]]; then
  echo "Refusing to run the repository copy. Install it as /usr/local/sbin/son-yorum-rollback." >&2
  exit 1
fi

if [[ "$#" -ne 0 ]]; then
  echo "This command does not accept arguments." >&2
  exit 1
fi

if [[ "$installed" == 1 ]]; then
  AUTH_FILE=/etc/son-yorum/deploy-authorization
  ROLLBACK_SCRIPT=/opt/apps/son-yorum/deploy/rollback.sh
  ENTRY_LIB=/opt/apps/son-yorum/deploy/lib.sh
else
  if [[ -z "${SON_YORUM_TEST_ROOT:-}" || "$SON_YORUM_TEST_ROOT" != /* || "$SON_YORUM_TEST_ROOT" == "/" ]]; then
    echo "Test mode requires an absolute fixture root." >&2
    exit 1
  fi
  AUTH_FILE="${SON_YORUM_TEST_ROOT}/deploy-authorization"
  ROLLBACK_SCRIPT="${SON_YORUM_TEST_ROOT}/rollback.sh"
  ENTRY_LIB="$(cd "$(dirname "$0")" && pwd)/lib.sh"
fi

if [[ -L "$ENTRY_LIB" || ! -f "$ENTRY_LIB" ]]; then
  echo "Refusing library ${ENTRY_LIB}." >&2
  exit 1
fi
# shellcheck disable=SC1090
source "$ENTRY_LIB"

if [[ -L "$AUTH_FILE" || ! -f "$AUTH_FILE" ]]; then
  echo "Deploy authorization is not installed." >&2
  exit 1
fi
assert_trusted_admin_file "$AUTH_FILE" "deploy authorization"
auth_marker="$(tr -d '\r\n' <"$AUTH_FILE")"
if [[ "$auth_marker" != "installed" ]]; then
  echo "Deploy authorization is not installed." >&2
  exit 1
fi

if [[ -L "$ROLLBACK_SCRIPT" || ! -x "$ROLLBACK_SCRIPT" ]]; then
  echo "Refusing to execute ${ROLLBACK_SCRIPT}." >&2
  exit 1
fi

if [[ "$installed" == 1 ]]; then
  exec /usr/bin/env -i \
    PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
    DEPLOY_MODE=offline \
    /opt/apps/son-yorum/deploy/rollback.sh
fi

exec /usr/bin/env -i \
  PATH="/usr/sbin:/usr/bin:/sbin:/bin" \
  "$ROLLBACK_SCRIPT"
