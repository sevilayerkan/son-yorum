#!/usr/bin/env bash
# Classifies production smoke checks.
# Local results are files so the runner can pass VM loopback output without
# treating a public timeout as an application failure.
# Exit 0: application checks passed. An unrelated-site failure stays exit 0.
# Exit 1: a local probe file was present and showed an application failure.
# Exit 2: public checks failed and the local application was healthy.
# Exit 3: a local probe file was missing or empty. That is not an application failure.
set -euo pipefail

usage() {
  echo "Usage: smoke.sh --expected-sha SHA --public-base URL --unrelated URL --local-health-file F --local-release-file F --local-socket-file F" >&2
  exit 1
}

expected=""
public_base=""
unrelated=""
local_health_file=""
local_release_file=""
local_socket_file=""

while [[ "$#" -gt 0 ]]; do
  case "$1" in
    --expected-sha)
      expected="${2:-}"
      shift 2
      ;;
    --public-base)
      public_base="${2:-}"
      shift 2
      ;;
    --unrelated)
      unrelated="${2:-}"
      shift 2
      ;;
    --local-health-file)
      local_health_file="${2:-}"
      shift 2
      ;;
    --local-release-file)
      local_release_file="${2:-}"
      shift 2
      ;;
    --local-socket-file)
      local_socket_file="${2:-}"
      shift 2
      ;;
    *)
      usage
      ;;
  esac
done

if [[ -z "$expected" || -z "$public_base" || -z "$unrelated" || -z "$local_health_file" || -z "$local_release_file" || -z "$local_socket_file" ]]; then
  usage
fi
if [[ ! "$expected" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Refusing a commit SHA that is not 40 lowercase hex characters." >&2
  exit 1
fi

allow_url() {
  case "$1" in
    https://sonyorum.notdepressed.dev | https://sonyorum.notdepressed.dev/*) ;;
    https://notdepressed.dev | https://notdepressed.dev/*) ;;
    *)
      echo "Refusing URL ${1}." >&2
      exit 1
      ;;
  esac
}

allow_url "$public_base"
allow_url "$unrelated"
case "$public_base" in
  https://sonyorum.notdepressed.dev) ;;
  *)
    echo "Refusing public base ${public_base}." >&2
    exit 1
    ;;
esac
case "$unrelated" in
  https://notdepressed.dev | https://notdepressed.dev/) ;;
  *)
    echo "Refusing unrelated URL ${unrelated}." >&2
    exit 1
    ;;
esac

attempts="${SMOKE_ATTEMPTS:-5}"
interval="${SMOKE_INTERVAL_SECONDS:-2}"
connect="${SMOKE_CONNECT_TIMEOUT_SECONDS:-5}"
max_time="${SMOKE_MAX_TIME_SECONDS:-10}"
if ! [[ "$attempts" =~ ^[1-9][0-9]*$ && "$interval" =~ ^[0-9]+$ && "$connect" =~ ^[1-9][0-9]*$ && "$max_time" =~ ^[1-9][0-9]*$ ]]; then
  echo "Smoke timings are invalid." >&2
  exit 1
fi
if (( attempts > 10 || connect > 15 || max_time > 30 )); then
  echo "Smoke timings exceed the allowed bound." >&2
  exit 1
fi

release_of() {
  local file="$1"
  local id=""
  if [[ ! -f "$file" || -L "$file" ]]; then
    return 1
  fi
  id="$(sed -n 's/.*"release"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$file")"
  if [[ -z "$id" || "$id" == *$'\n'* ]]; then
    return 1
  fi
  printf '%s\n' "$id"
}

socket_ok() {
  local file="$1"
  local body=""
  if [[ ! -f "$file" || -L "$file" ]]; then
    return 1
  fi
  body="$(tr -d '\r' <"$file")"
  [[ "$body" == 0\{* && "$body" == *'"sid"'* ]]
}

local_health="missing"
local_release="missing"
local_socket="missing"
if [[ -s "$local_health_file" && ! -L "$local_health_file" ]]; then
  if grep -q '"status":"ok"' "$local_health_file"; then
    local_health="ok"
  else
    local_health="fail"
  fi
fi
if [[ -s "$local_release_file" && ! -L "$local_release_file" ]]; then
  if got="$(release_of "$local_release_file")" && [[ "$got" == "$expected" ]]; then
    local_release="ok"
  else
    local_release="mismatch"
  fi
fi
if [[ -s "$local_socket_file" && ! -L "$local_socket_file" ]]; then
  if socket_ok "$local_socket_file"; then
    local_socket="ok"
  else
    local_socket="fail"
  fi
fi

fetch_class() {
  local url="$1"
  local out="$2"
  local attempt=""
  local code=""
  local status=0
  : >"$out"
  for ((attempt = 1; attempt <= attempts; attempt++)); do
    set +e
    code="$(curl -sS --connect-timeout "$connect" --max-time "$max_time" --max-redirs 0 -o "$out" -w '%{http_code}' "$url" 2>/dev/null)"
    status=$?
    set -e
    if [[ "$status" -eq 0 && "$code" == "200" && -s "$out" ]]; then
      printf 'ok\n'
      return 0
    fi
    if (( attempt < attempts )); then
      sleep "$interval"
    fi
  done
  if [[ "$status" -ne 0 || -z "$code" || "$code" == "000" || "$code" == "502" || "$code" == "503" || "$code" == "504" || "$code" == "520" || "$code" == "521" || "$code" == "522" || "$code" == "523" || "$code" == "524" ]]; then
    printf 'unreachable\n'
    return 0
  fi
  printf 'bad\n'
}

html_ok() {
  local file="$1"
  local size=0
  size="$(wc -c <"$file" | tr -d ' ')"
  if (( size < 64 )); then
    return 1
  fi
  grep -Eiq '<!doctype|<html' "$file"
}

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

public_health="$(fetch_class "${public_base}/health" "$work/health")"
public_frontend="$(fetch_class "${public_base}/" "$work/frontend")"
public_release="$(fetch_class "${public_base}/release.json" "$work/release")"
public_socket="$(fetch_class "${public_base}/socket.io/?EIO=4&transport=polling" "$work/socket")"
unrelated_fetch="$(fetch_class "${unrelated}/" "$work/unrelated")"

public_health_result="bad"
if [[ "$public_health" == "ok" ]] && grep -q '"status":"ok"' "$work/health"; then
  public_health_result="ok"
elif [[ "$public_health" == "unreachable" ]]; then
  public_health_result="unreachable"
fi

public_frontend_result="bad"
if [[ "$public_frontend" == "ok" ]] && html_ok "$work/frontend"; then
  public_frontend_result="ok"
elif [[ "$public_frontend" == "unreachable" ]]; then
  public_frontend_result="unreachable"
fi

public_release_result="bad"
if [[ "$public_release" == "ok" ]]; then
  if got="$(release_of "$work/release")" && [[ "$got" == "$expected" ]]; then
    public_release_result="ok"
  else
    public_release_result="mismatch"
  fi
elif [[ "$public_release" == "unreachable" ]]; then
  public_release_result="unreachable"
fi

public_socket_result="bad"
if [[ "$public_socket" == "ok" ]] && socket_ok "$work/socket"; then
  public_socket_result="ok"
elif [[ "$public_socket" == "unreachable" ]]; then
  public_socket_result="unreachable"
fi

unrelated_result="unreachable"
if [[ "$unrelated_fetch" == "ok" ]]; then
  unrelated_result="ok"
fi

class="ok"
if [[ "$local_health" == "missing" || "$local_release" == "missing" || "$local_socket" == "missing" ]]; then
  class="missing-probe"
elif [[ "$local_health" != "ok" || "$local_release" != "ok" || "$local_socket" != "ok" ]]; then
  class="confirmed-application-failure"
elif [[ "$public_health_result" != "ok" || "$public_frontend_result" != "ok" || "$public_release_result" != "ok" || "$public_socket_result" != "ok" ]]; then
  class="external-connectivity"
elif [[ "$unrelated_result" != "ok" ]]; then
  class="unrelated-site-unavailable"
fi

printf 'LOCAL_HEALTH=%s\n' "$local_health"
printf 'LOCAL_RELEASE=%s\n' "$local_release"
printf 'LOCAL_SOCKET=%s\n' "$local_socket"
printf 'PUBLIC_HEALTH=%s\n' "$public_health_result"
printf 'PUBLIC_FRONTEND=%s\n' "$public_frontend_result"
printf 'PUBLIC_RELEASE=%s\n' "$public_release_result"
printf 'SOCKET_IO=%s\n' "$public_socket_result"
printf 'UNRELATED_SITE=%s\n' "$unrelated_result"
printf 'CLASS=%s\n' "$class"

case "$class" in
  ok | unrelated-site-unavailable) exit 0 ;;
  external-connectivity) exit 2 ;;
  missing-probe) exit 3 ;;
  confirmed-application-failure) exit 1 ;;
  *) exit 1 ;;
esac
