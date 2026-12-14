#!/usr/bin/env bash
# Prints the TCP peer a host-published loopback port sees inside a container.
# Trust only that host-published address in TRUSTED_PROXIES.
# The application port is published on 127.0.0.1, so a container-to-host-gateway
# probe often fails. That probe and the direct-container probe are diagnostic.
# They are not trusted, and their failure does not fail this measurement.
# This script does not pull images and does not write TRUSTED_PROXIES.
set -euo pipefail
# shellcheck disable=SC1091
source "$(dirname "$0")/lib.sh"

port="${PEER_PROBE_PORT:-3099}"
attempts="${PEER_PROBE_ATTEMPTS:-30}"
if ! [[ "$port" =~ ^[0-9]+$ ]] || (( port < 1 || port > 65535 )); then
  echo "PEER_PROBE_PORT must be a TCP port." >&2
  exit 1
fi
if ! [[ "$attempts" =~ ^[0-9]+$ ]] || (( attempts < 1 )); then
  echo "PEER_PROBE_ATTEMPTS must be a positive integer." >&2
  exit 1
fi
name="son-yorum-peer-probe"
net="son-yorum-peer-measure"
node_image="${PEER_PROBE_NODE_IMAGE:-node:24-bookworm-slim}"
created=0

if ! docker image inspect "$node_image" >/dev/null 2>&1; then
  echo "Node image is not available locally: ${node_image}" >&2
  echo "Set PEER_PROBE_NODE_IMAGE to an image already loaded on this host. This script does not pull." >&2
  exit 1
fi

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  if [[ "$created" == 1 ]]; then
    docker network rm "$net" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

if docker network inspect son-yorum-production_internal >/dev/null 2>&1; then
  net="son-yorum-production_internal"
else
  docker network create --subnet 172.30.120.0/24 --gateway 172.30.120.1 "$net" >/dev/null
  created=1
fi

if ! docker run -d --pull never --name "$name" --network "$net" -p "127.0.0.1:${port}:3099" "$node_image" \
  node -e "require('http').createServer((q,s)=>{s.end(String(q.socket.remoteAddress||'')+'\n');}).listen(3099,'0.0.0.0')" >/dev/null; then
  echo "Could not start the host-published peer probe." >&2
  exit 1
fi

host_raw=""
for _ in $(seq 1 "$attempts"); do
  if host_raw="$(curl -fsS "http://127.0.0.1:${port}/" 2>/dev/null)"; then
    break
  fi
  host_raw=""
  sleep 1
done
if [[ -z "$host_raw" ]]; then
  echo "Host-published peer measurement failed." >&2
  exit 1
fi

host_peer="$(canonicalize_peer "$host_raw")"
if ! assert_single_host_address "$host_peer"; then
  echo "Host-published peer cannot be used as TRUSTED_PROXIES." >&2
  exit 1
fi

via="unavailable"
via_raw=""
if via_raw="$(docker run --rm --pull never --add-host=host.docker.internal:host-gateway "$node_image" \
  node -e "fetch('http://host.docker.internal:${port}/').then((r)=>r.text()).then((t)=>process.stdout.write(t.trim())).catch(()=>process.exit(1))" 2>/dev/null)"; then
  via="$(canonicalize_peer "$via_raw")"
else
  echo "Diagnostic container-via-published probe failed. The published port is 127.0.0.1 only, so the container gateway is not that listener. This probe is not used for TRUSTED_PROXIES." >&2
fi

direct="unavailable"
ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$name" 2>/dev/null || true)"
if [[ "$ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
  direct_raw=""
  if direct_raw="$(docker run --rm --pull never --network "$net" "$node_image" \
    node -e "fetch('http://${ip}:3099').then((r)=>r.text()).then((t)=>process.stdout.write(t.trim())).catch(()=>process.exit(1))" 2>/dev/null)"; then
    direct="$(canonicalize_peer "$direct_raw")"
  else
    echo "Diagnostic direct-container probe failed. It is not used for TRUSTED_PROXIES." >&2
  fi
else
  echo "Diagnostic direct-container probe was skipped. A container address is not used for TRUSTED_PROXIES." >&2
fi

printf 'host-published %s\n' "$host_peer"
printf 'container-via-published %s\n' "$via"
printf 'direct-container %s\n' "$direct"
printf 'Set TRUSTED_PROXIES=%s\n' "$host_peer"
echo "Do not add container-via-published, direct-container, a container address, or a Docker subnet."
