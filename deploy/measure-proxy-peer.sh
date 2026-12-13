#!/usr/bin/env bash
# Prints the TCP peer a host-published port sees inside a container.
# Trust that address in TRUSTED_PROXIES. Do not trust the direct-container address.
set -euo pipefail

port="${PEER_PROBE_PORT:-3099}"
name="son-yorum-peer-probe"
net="son-yorum-peer-measure"
created=0
if docker network inspect son-yorum-production_internal >/dev/null 2>&1; then
  net="son-yorum-production_internal"
else
  docker network create --subnet 172.30.120.0/24 --gateway 172.30.120.1 "$net" >/dev/null
  created=1
fi

cleanup() {
  docker rm -f "$name" >/dev/null 2>&1 || true
  if [[ "$created" == 1 ]]; then
    docker network rm "$net" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

docker run -d --name "$name" --network "$net" -p "127.0.0.1:${port}:3099" node:24-bookworm-slim \
  node -e "require('http').createServer((q,s)=>{s.end(String(q.socket.remoteAddress||'')+'\n');}).listen(3099,'0.0.0.0')" >/dev/null

for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${port}/" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

host_peer="$(curl -fsS "http://127.0.0.1:${port}/" | tr -d '\r\n')"
via_published="$(docker run --rm --add-host=host.docker.internal:host-gateway node:24-bookworm-slim node -e "fetch('http://host.docker.internal:${port}/').then((r)=>r.text()).then((t)=>process.stdout.write(t.trim()))")"
ip="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$name")"
direct="$(docker run --rm --network "$net" node:24-bookworm-slim node -e "fetch('http://${ip}:3099').then((r)=>r.text()).then((t)=>process.stdout.write(t.trim()))")"

printf 'host-published %s\n' "$host_peer"
printf 'container-via-published %s\n' "$via_published"
printf 'direct-container %s\n' "$direct"
echo "Set TRUSTED_PROXIES to the canonical host-published address. ::ffff:a.b.c.d is a.b.c.d. Do not add the direct-container address."
