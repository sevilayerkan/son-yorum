#!/usr/bin/env bash
# Pushes already-built GHCR tags. A tag that already points at a different
# image is left unchanged. SHA tags are names, not immutable references.
# GHCR_TOKEN is read only to inspect the registry. It is not printed.
set -euo pipefail
umask 077

: "${LOCAL_TAG:?}"
: "${RELEASE_SHA:?}"
: "${GHCR_USER:?}"
: "${GHCR_TOKEN:?}"

if ! command -v jq >/dev/null 2>&1; then
  echo "jq is required to inspect registry responses." >&2
  exit 1
fi

if [[ ! "$RELEASE_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Refusing a commit SHA that is not 40 lowercase hex characters." >&2
  exit 1
fi
if [[ "$LOCAL_TAG" != *":sha-${RELEASE_SHA}" ]]; then
  echo "Local tag does not match the commit SHA." >&2
  exit 1
fi
if [[ "$LOCAL_TAG" == *:latest || "$LOCAL_TAG" != *:* ]]; then
  echo "Refusing a floating tag." >&2
  exit 1
fi

tag_file="${TAG_FILE:-}"
owned_tag_file=""
secret_dir=""
verification_dir=""
cleanup() {
  if [[ -n "$secret_dir" ]]; then
    rm -rf -- "$secret_dir"
  fi
  if [[ -n "$owned_tag_file" ]]; then
    rm -f -- "$owned_tag_file"
  fi
  if [[ -n "$verification_dir" ]]; then
    rm -rf -- "$verification_dir"
  fi
}
trap cleanup EXIT
if [[ -z "$tag_file" ]]; then
  if [[ -z "${REMOTE_TAG:-}" ]]; then
    echo "TAG_FILE or REMOTE_TAG is required." >&2
    exit 1
  fi
  owned_tag_file="$(mktemp)"
  tag_file="$owned_tag_file"
  printf '%s\n' "$REMOTE_TAG" >"$tag_file"
fi

declare -a remotes=()
declare -a repos=()
declare -a tags=()
while IFS= read -r remote || [[ -n "$remote" ]]; do
  [[ -z "$remote" ]] && continue
  if [[ "$remote" == *:latest || "$remote" != ghcr.io/*:* ]]; then
    echo "Refusing a floating or non-GHCR tag." >&2
    exit 1
  fi
  if [[ ! "$remote" =~ ^ghcr\.io/([a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._-]*):([A-Za-z0-9._-]{1,128})$ ]]; then
    echo "Refusing remote tag ${remote}." >&2
    exit 1
  fi
  if [[ "${BASH_REMATCH[2]}" == *..* ]]; then
    echo "Refusing remote tag ${remote}." >&2
    exit 1
  fi
  remotes+=("$remote")
  repos+=("${BASH_REMATCH[1]}")
  tags+=("${BASH_REMATCH[2]}")
done <"$tag_file"

if [[ "${#tags[@]}" -eq 0 ]]; then
  echo "No image tags were provided." >&2
  exit 1
fi

local_id="$(docker image inspect --format '{{.Id}}' "$LOCAL_TAG")"
if [[ ! "$local_id" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "Local image id is not a sha256 digest." >&2
  exit 1
fi

root="$(cd "$(dirname "$0")/../.." && pwd)"
if [[ -n "${ARCHIVE_DIR:-}" ]]; then
  mkdir -p "$ARCHIVE_DIR"
  archive="${ARCHIVE_DIR}/son-yorum-${RELEASE_SHA}.tar.gz"
else
  verification_dir="$(mktemp -d)"
  archive="${verification_dir}/son-yorum-${RELEASE_SHA}.tar.gz"
fi
sum=""
docker save "$LOCAL_TAG" | gzip -c >"$archive"
declare -a archive_reference_args=()
for remote in "${remotes[@]}"; do
  archive_reference_args+=(--allowed-image-reference "$remote")
done
local_config_digest="$(
  python3 "$root/deploy/validate-image-archive.py" \
    --archive "$archive" \
    --sha "$RELEASE_SHA" \
    --print-config-digest \
    --max-compressed 1073741824 \
    --max-uncompressed 4294967296 \
    "${archive_reference_args[@]}"
)"
if [[ ! "$local_config_digest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
  echo "Validated archive did not provide a usable config digest." >&2
  exit 1
fi
if [[ -n "${ARCHIVE_DIR:-}" ]]; then
  (
    cd "$ARCHIVE_DIR"
    sha256sum "son-yorum-${RELEASE_SHA}.tar.gz" >"son-yorum-${RELEASE_SHA}.tar.gz.sha256"
  )
  sum="$(awk 'NR==1 { print $1 }' "${archive}.sha256")"
fi

secret_dir="$(mktemp -d)"

netrc="${secret_dir}/netrc"
printf 'machine ghcr.io login %s password %s\n' "$GHCR_USER" "$GHCR_TOKEN" >"$netrc"
chmod 600 "$netrc"

fetch_token() {
  local repo="$1"
  local out="${secret_dir}/token.json"
  local raw=""
  curl --silent --show-error --max-redirs 0 --netrc-file "$netrc" \
    --output "$out" \
    "https://ghcr.io/token?service=ghcr.io&scope=repository:${repo}:pull"
  if ! raw="$(jq -er '.token | select(type == "string" and length > 0)' "$out" 2>/dev/null)"; then
    echo "Registry token response was not usable." >&2
    return 1
  fi
  if [[ -z "$raw" || "$raw" == *$'\n'* ]]; then
    echo "Registry token response was not usable." >&2
    return 1
  fi
  printf 'header = "Authorization: Bearer %s"\n' "$raw" >"${secret_dir}/curl.cfg"
  chmod 600 "${secret_dir}/curl.cfg"
  rm -f -- "$out"
}

inspect_remote() {
  local repo="$1"
  local tag="$2"
  local headers="${secret_dir}/headers"
  local body="${secret_dir}/body"
  local status=""
  local media_type=""
  local config=""
  local manifest=""
  curl --silent --show-error --max-redirs 0 --config "${secret_dir}/curl.cfg" \
    --dump-header "$headers" --output "$body" \
    -H "Accept: application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json" \
    "https://ghcr.io/v2/${repo}/manifests/${tag}"
  status="$(awk 'BEGIN { code = "" } /^HTTP\// { code = $2 } END { print code }' "$headers" | tr -d '\r')"
  if [[ "$status" == "404" ]]; then
    printf 'missing\n'
    return 0
  fi
  if [[ "$status" != "200" ]]; then
    echo "Registry inspect for ${repo}:${tag} returned ${status:-no-status}." >&2
    return 1
  fi
  if ! media_type="$(jq -er '.mediaType | select(type == "string")' "$body" 2>/dev/null)"; then
    echo "Registry manifest for ${repo}:${tag} was not usable JSON." >&2
    return 1
  fi
  case "$media_type" in
    application/vnd.docker.distribution.manifest.v2+json | application/vnd.oci.image.manifest.v1+json)
      ;;
    application/vnd.docker.distribution.manifest.list.v2+json | application/vnd.oci.image.index.v1+json)
      echo "Refusing a manifest list or index for ${repo}:${tag}." >&2
      return 1
      ;;
    *)
      echo "Refusing an unsupported manifest media type for ${repo}:${tag}." >&2
      return 1
      ;;
  esac
  if ! config="$(jq -er '.config.digest | select(type == "string")' "$body" 2>/dev/null)"; then
    echo "Registry manifest for ${repo}:${tag} did not include digests." >&2
    return 1
  fi
  manifest="$(awk -F ':' '
    tolower($1) == "docker-content-digest" {
      value = substr($0, index($0, ":") + 1)
      gsub(/\r/, "", value)
      gsub(/^[[:space:]]+|[[:space:]]+$/, "", value)
      print value
    }
  ' "$headers")"
  if [[ ! "$config" =~ ^sha256:[0-9a-f]{64}$ || ! "$manifest" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo "Registry manifest for ${repo}:${tag} did not include digests." >&2
    return 1
  fi
  printf 'present %s %s\n' "$config" "$manifest"
}

fetch_token "${repos[0]}"

declare -a actions=()
declare -a digests=()
index=0
for index in "${!tags[@]}"; do
  result="$(inspect_remote "${repos[$index]}" "${tags[$index]}")"
  kind="${result%% *}"
  rest="${result#* }"
  config="${rest%% *}"
  manifest="${rest#* }"
  if [[ "$kind" == "missing" ]]; then
    actions+=("push")
    digests+=("")
  elif [[ "$kind" == "present" && "$config" == "$local_config_digest" ]]; then
    actions+=("keep")
    digests+=("$manifest")
  elif [[ "$kind" == "present" ]]; then
    echo "Identity mismatch: local_config=${local_config_digest} local_docker_id=${local_id} remote_config=${config} remote_manifest=${manifest}." >&2
    echo "Refusing to replace ${repos[$index]}:${tags[$index]} with a different image." >&2
    exit 1
  else
    echo "Unexpected registry inspect result." >&2
    exit 1
  fi
done

for index in "${!tags[@]}"; do
  if [[ "${actions[$index]}" == "push" ]]; then
    docker push "ghcr.io/${repos[$index]}:${tags[$index]}"
  fi
done

for index in "${!tags[@]}"; do
  if [[ "${actions[$index]}" == "push" ]]; then
    result="$(inspect_remote "${repos[$index]}" "${tags[$index]}")"
    kind="${result%% *}"
    rest="${result#* }"
    config="${rest%% *}"
    manifest="${rest#* }"
    if [[ "$kind" == "present" && "$config" == "$local_config_digest" ]]; then
      digests[index]="$manifest"
    else
      echo "Identity mismatch: local_config=${local_config_digest} local_docker_id=${local_id} remote_config=${config:-missing} remote_manifest=${manifest:-missing}." >&2
      echo "Pushed tag ${tags[$index]} does not match the local image." >&2
      exit 1
    fi
  fi
done

sha_digest=""
for index in "${!tags[@]}"; do
  if [[ "${tags[$index]}" == "sha-${RELEASE_SHA}" ]]; then
    sha_digest="${digests[$index]}"
  fi
done
if [[ -z "$sha_digest" ]]; then
  echo "The commit SHA tag was not in the tag list." >&2
  exit 1
fi

if [[ -n "${ARCHIVE_DIR:-}" ]]; then
  jq -n \
    --arg release "$RELEASE_SHA" \
    --arg image_tag "son-yorum:sha-${RELEASE_SHA}" \
    --arg local_image_id "$local_id" \
    --arg config_digest "$local_config_digest" \
    --arg registry_manifest_digest "$sha_digest" \
    --arg archive_sha256 "$sum" \
    '{schema_version: 2, release: $release, image_tag: $image_tag, local_image_id: $local_image_id, config_digest: $config_digest, registry_manifest_digest: $registry_manifest_digest, archive_sha256: $archive_sha256, architecture: "amd64", platform: "linux/amd64"}' \
    >"${ARCHIVE_DIR}/release-meta.json"
fi

if [[ -n "${DIGEST_OUT:-}" ]]; then
  printf '%s\n' "$sha_digest" >"$DIGEST_OUT"
fi
printf 'local_image_id=%s\n' "$local_id"
printf 'config_digest=%s\n' "$local_config_digest"
printf 'registry_manifest_digest=%s\n' "$sha_digest"
