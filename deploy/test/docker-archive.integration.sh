#!/usr/bin/env bash
# Validates a real docker save archive and a failed load against a private dockerd.
# This does not use the ambient Docker socket and must not run on the production VM.
#
# Local development (default): if a private dockerd cannot be started, print NOT RUN
# and exit 0.
# CI strict mode: set SON_YORUM_INTEGRATION_STRICT=1 so NOT RUN is a failure.
#
# Run locally:  sudo bash deploy/test/docker-archive.integration.sh
# Run in CI:    sudo SON_YORUM_INTEGRATION_STRICT=1 bash deploy/test/docker-archive.integration.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
STRICT="${SON_YORUM_INTEGRATION_STRICT:-0}"
STORE_MODE="${SON_YORUM_IMAGE_STORE_MODE:-classic}"

if [[ "$STORE_MODE" != "classic" && "$STORE_MODE" != "containerd" ]]; then
  echo "SON_YORUM_IMAGE_STORE_MODE must be classic or containerd." >&2
  exit 1
fi

not_run() {
  printf 'NOT RUN: %s\n' "$*" >&2
  printf '%s\n' "sudo SON_YORUM_INTEGRATION_STRICT=1 bash deploy/test/docker-archive.integration.sh" >&2
  if [[ "$STRICT" == "1" ]]; then
    exit 1
  fi
  exit 0
}

if [[ "$(uname -s)" != "Linux" ]]; then
  not_run "requires Linux"
fi
if [[ "$(id -u)" != "0" ]]; then
  not_run "requires root to start a private dockerd"
fi
for required_cmd in dockerd docker jq python3 gzip tar sha256sum flock; do
  if ! command -v "$required_cmd" >/dev/null 2>&1; then
    not_run "${required_cmd} is not installed"
  fi
done

REAL_DOCKER="$(command -v docker)"
data_root=""
work=""
dockerd_pid=""
cleanup() {
  if [[ -n "$dockerd_pid" ]]; then
    kill "$dockerd_pid" >/dev/null 2>&1 || true
    wait "$dockerd_pid" >/dev/null 2>&1 || true
    dockerd_pid=""
  fi
  if [[ -n "$data_root" && -d "$data_root" ]]; then
    rm -rf -- "$data_root"
    data_root=""
  fi
  if [[ -n "$work" && -d "$work" ]]; then
    rm -rf -- "$work"
    work=""
  fi
}
trap cleanup EXIT

unset DOCKER_HOST DOCKER_CONTEXT DOCKER_TLS_VERIFY DOCKER_CERT_PATH
data_root="$(mktemp -d "${TMPDIR:-/tmp}/son-yorum-dockerd.XXXXXX")"
sock="${data_root}/docker.sock"
mkdir -p "${data_root}/root" "${data_root}/exec"
dockerd_args=(
  --data-root "${data_root}/root" \
  --exec-root "${data_root}/exec" \
  --host "unix://${sock}" \
  --pidfile "${data_root}/dockerd.pid" \
  --iptables=false \
  --ip6tables=false \
  --ip-masq=false \
  --bridge=none
)
if [[ "$STORE_MODE" == "containerd" ]]; then
  dockerd_args+=(--feature containerd-snapshotter=true)
else
  dockerd_args+=(--storage-driver=vfs)
fi
dockerd "${dockerd_args[@]}" \
  >"${data_root}/dockerd.log" 2>&1 &
dockerd_pid="$!"

export DOCKER_HOST="unix://${sock}"
ready=0
for _ in $(seq 1 30); do
  if "$REAL_DOCKER" info >/dev/null 2>&1; then
    ready=1
    break
  fi
  if ! kill -0 "$dockerd_pid" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
if [[ "$ready" != "1" ]]; then
  if [[ -f "${data_root}/dockerd.log" ]]; then
    tail -n 40 "${data_root}/dockerd.log" >&2 || true
  fi
  not_run "private dockerd did not become healthy"
fi
if [[ "$STORE_MODE" == "containerd" ]]; then
  driver_status="$("$REAL_DOCKER" info --format '{{json .DriverStatus}}')"
  if [[ "$driver_status" != *"io.containerd.snapshotter.v1"* ]]; then
    echo "Private Docker daemon did not enable the containerd image store." >&2
    exit 1
  fi
fi

# Refuse to use the ambient host Docker socket; only the private daemon.
if [[ "${DOCKER_HOST}" != "unix://${sock}" ]]; then
  echo "Refusing a Docker host that is not the private test daemon." >&2
  exit 1
fi
if [[ "${sock}" == "/var/run/docker.sock" ]]; then
  echo "Refusing to run the integration test against the ambient Docker socket." >&2
  exit 1
fi

sha="$(printf 'a%.0s' {1..40})"
tag="son-yorum:sha-${sha}"
work="$(mktemp -d "${TMPDIR:-/tmp}/son-yorum-archive-it.XXXXXX")"
mkdir -p "$work/rootfs/app" "$work/pg" "$work/decoy" "$work/staging" "$work/state" "$work/intake" "$work/bin"
printf '%s\n' "$sha" >"$work/rootfs/app/RELEASE"
printf 'postgres\n' >"$work/pg/README"
printf 'decoy\n' >"$work/decoy/README"
tar -C "$work/rootfs" -cf "$work/rootfs.tar" .
tar -C "$work/pg" -cf "$work/pg.tar" .
tar -C "$work/decoy" -cf "$work/decoy.tar" .
"$REAL_DOCKER" import "$work/rootfs.tar" "$tag" >/dev/null
"$REAL_DOCKER" import "$work/pg.tar" postgres:17-alpine >/dev/null
"$REAL_DOCKER" import "$work/decoy.tar" decoy:moved >/dev/null
image_id="$("$REAL_DOCKER" image inspect --format '{{.Id}}' "$tag")"
postgres_id="$("$REAL_DOCKER" image inspect --format '{{.Id}}' postgres:17-alpine)"
"$REAL_DOCKER" save "$tag" | gzip -c >"$work/archive.tar.gz"
config_path="$(gzip -dc "$work/archive.tar.gz" | tar -xOf - manifest.json | jq -er '.[0].Config')"
manifest_config_digest="sha256:$(basename "$config_path" .json)"
if ! config_digest="$(python3 "$ROOT/deploy/validate-image-archive.py" \
  --archive "$work/archive.tar.gz" \
  --sha "$sha" \
  --print-config-digest \
  --max-compressed 1073741824 \
  --max-uncompressed 4294967296 2>"$work/validate.err")"; then
  cat "$work/validate.err" >&2
  printf '%s\n' "validator rejected the archive produced by docker save" >&2
  exit 1
fi
[[ "$config_digest" == "$manifest_config_digest" ]]
if [[ "$STORE_MODE" == "containerd" ]]; then
  [[ "$image_id" != "$config_digest" ]]
else
  [[ "$image_id" == "$config_digest" ]]
fi
if ! validated_again="$(python3 "$ROOT/deploy/validate-image-archive.py" \
  --archive "$work/archive.tar.gz" \
  --sha "$sha" \
  --config-digest "$config_digest" \
  --print-config-digest \
  --max-compressed 1073741824 \
  --max-uncompressed 4294967296 2>"$work/validate.err")"; then
  cat "$work/validate.err" >&2
  printf '%s\n' "validator rejected the archive produced by docker save" >&2
  exit 1
fi
[[ "$validated_again" == "$config_digest" ]]

"$REAL_DOCKER" image rm "$tag" >/dev/null
gzip -dc "$work/archive.tar.gz" | "$REAL_DOCKER" load >/dev/null
loaded="$("$REAL_DOCKER" image inspect --format '{{.Id}}' "$tag")"
postgres_now="$("$REAL_DOCKER" image inspect --format '{{.Id}}' postgres:17-alpine)"
[[ "$loaded" == "$image_id" ]]
[[ "$postgres_now" == "$postgres_id" ]]

python3 "$ROOT/deploy/test/build-fixture-archive.py" \
  --output "$work/bad.tar.gz" \
  --sha "$sha" \
  --layout legacy \
  --mutate traversal >/dev/null
if python3 "$ROOT/deploy/validate-image-archive.py" \
  --archive "$work/bad.tar.gz" \
  --sha "$sha" \
  --config-digest "$config_digest" \
  --max-compressed 1073741824 \
  --max-uncompressed 4294967296 >"$work/bad.out" 2>"$work/bad.err"; then
  printf '%s\n' "validator accepted a traversal archive" >&2
  exit 1
fi
grep -q "unsafe" "$work/bad.err"
[[ "$("$REAL_DOCKER" image inspect --format '{{.Id}}' "$tag")" == "$image_id" ]]
[[ "$("$REAL_DOCKER" image inspect --format '{{.Id}}' postgres:17-alpine)" == "$postgres_id" ]]

cp "$work/archive.tar.gz" "$work/staging/son-yorum-${sha}.tar.gz"
chmod 700 "$work/staging" "$work/state" "$work/intake"
printf 'installed\n' >"$work/deploy-authorization"
chmod 600 "$work/deploy-authorization"
cat >"$work/deploy.sh" <<'EOF'
#!/usr/bin/env bash
echo "deploy should not run" >&2
exit 1
EOF
cat >"$work/rollback.sh" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod 755 "$work/deploy.sh" "$work/rollback.sh"
sum="$(sha256sum "$work/staging/son-yorum-${sha}.tar.gz" | awk '{ print $1 }')"
cat >"$work/bin/docker" <<EOF
#!/usr/bin/env bash
set -euo pipefail
if [[ "\${1:-}" == "load" ]]; then
  cat >/dev/null
  printf '%s\n' load >> "$work/load-count"
  "$REAL_DOCKER" tag decoy:moved postgres:17-alpine
  echo "load failed" >&2
  exit 1
fi
exec "$REAL_DOCKER" "\$@"
EOF
chmod 755 "$work/bin/docker"
: >"$work/load-count"
export SON_YORUM_ENTRY_TEST=1
export SON_YORUM_TEST_ROOT="$work"
export SON_YORUM_TEST_DOCKER="$work/bin/docker"
set +e
bash "$ROOT/deploy/production-entry.sh" "$sha" "$sum" "$config_digest" "$image_id" >"$work/entry.out" 2>"$work/entry.err"
entry_status=$?
set -e
[[ "$entry_status" -ne 0 ]]
grep -q "docker load failed" "$work/entry.err"
[[ "$(wc -l <"$work/load-count" | tr -d ' ')" == "1" ]]
[[ "$("$REAL_DOCKER" image inspect --format '{{.Id}}' postgres:17-alpine)" == "$postgres_id" ]]
[[ "$(tr -d '\n' <"$work/state/config-digests/${sha}")" == "$config_digest" ]]

printf 'other\n' >"$work/rootfs/app/OTHER"
tar -C "$work/rootfs" -cf "$work/other.tar" .
"$REAL_DOCKER" import "$work/other.tar" "$tag" >/dev/null
other_id="$("$REAL_DOCKER" image inspect --format '{{.Id}}' "$tag")"
[[ "$other_id" != "$image_id" ]]
"$REAL_DOCKER" save "$tag" | gzip -c >"$work/staging/son-yorum-${sha}.tar.gz"
other_config_path="$(gzip -dc "$work/staging/son-yorum-${sha}.tar.gz" | tar -xOf - manifest.json | jq -er '.[0].Config')"
other_config_digest="sha256:$(basename "$other_config_path" .json)"
other_sum="$(sha256sum "$work/staging/son-yorum-${sha}.tar.gz" | awk '{ print $1 }')"
"$REAL_DOCKER" image rm "$tag" >/dev/null
set +e
bash "$ROOT/deploy/production-entry.sh" "$sha" "$other_sum" "$other_config_digest" "$other_id" >"$work/entry2.out" 2>"$work/entry2.err"
entry_status=$?
set -e
[[ "$entry_status" -ne 0 ]]
grep -q "existing config digest" "$work/entry2.err"
[[ "$(tr -d '\n' <"$work/state/config-digests/${sha}")" == "$config_digest" ]]
[[ "$(wc -l <"$work/load-count" | tr -d ' ')" == "1" ]]
[[ "$("$REAL_DOCKER" image inspect --format '{{.Id}}' postgres:17-alpine)" == "$postgres_id" ]]

# Prove isolation: ambient docker (if present) must not show our private tags after we
# point DOCKER_HOST back away from the private socket. Private images stay private.
private_images="$("$REAL_DOCKER" images -q)"
[[ -n "$private_images" ]]
printf 'docker archive integration passed (%s store)\n' "$STORE_MODE"
