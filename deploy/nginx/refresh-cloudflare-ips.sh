#!/usr/bin/env bash
# Rewrites the Cloudflare real-ip and geo snippets from Cloudflare's published lists.
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
v4="$(curl -fsSL https://www.cloudflare.com/ips-v4)"
v6="$(curl -fsSL https://www.cloudflare.com/ips-v6)"
stamp="$(date -u +%Y-%m-%d)"
realip="$dir/snippets/son-yorum-cloudflare-realip.conf"
geo="$dir/snippets/son-yorum-cloudflare-geo.conf"

{
  printf '# Fetched %s from https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6.\n' "$stamp"
  echo "# CF-Connecting-IP is trusted only when the TCP peer is in these ranges."
  printf '%s\n%s\n' "$v4" "$v6" | sed '/^$/d; s#.*#set_real_ip_from &;#'
  echo "real_ip_header CF-Connecting-IP;"
  echo "real_ip_recursive off;"
} >"$realip"

{
  printf '# Fetched %s from https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6.\n' "$stamp"
  printf '%s\n%s\n' "$v4" "$v6" | sed '/^$/d; s#.*#& 1;#'
} >"$geo"
