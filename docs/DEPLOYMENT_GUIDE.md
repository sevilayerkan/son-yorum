# Deployment

This guide prepares a private beta of Son Yorum on one Ubuntu 24.04 VM. It does not provision that VM, buy a certificate, or change Cloudflare.

The repository now contains a production workflow. That workflow builds one image, publishes the commit SHA tag to GHCR, and exports the same image. The deploy job stays fail-closed until an administrator finishes the Phase B installation in this guide and sets `SON_YORUM_DEPLOY_AUTHORIZATION=installed` on the `production` environment. Writing `environment: production` in the workflow does not turn on required reviewers. This document does not claim that a production deploy has run, and the Phase A change did not connect to the VM.

Three states stay separate:

- **Repository.** The image definition, Compose file, Nginx templates, backup scripts, GHCR workflows, and the fail-closed production workflow are in this repository.
- **Local verification.** A Docker stack on a developer machine, plus the Linux fixture tests for the deploy scripts. Results are in the verification record at the end of this file and in `PROJECT_STATUS.md`. A Windows Docker Desktop result is not an Ubuntu result.
- **Cloud.** The VM already runs PostgreSQL, the application, Nginx, and another site. Those were not changed by the Phase A implementation. The production job does not authenticate to Google Cloud until the authorization variable is set.

The initial machine size is an `e2-medium` (2 vCPU, 4 GB memory). An `e2-micro` is a later experiment. Container stats from a laptop do not show that the micro size is enough.

The VM will also serve two other static sites. This application does not own ports 80 and 443. Its Nginx file is one more `server_name`.

## Architecture

```text
Browser
  -> Cloudflare proxy (orange cloud)
  -> host Nginx on 443, alongside the other sites
  -> 127.0.0.1:3001
  -> one app container (Node 24, tini, user node)
  -> postgres:5432 on the Compose network only
```

One Node process owns rooms, timers, and sockets. A second replica is not a supported deploy. PostgreSQL 17 keeps rooms, events, command receipts, feedback, and analytics. The static client is built into the same image as the server and is copied out to a versioned host directory. Nginx serves that directory and proxies `/health`, `/feedback`, `/admin/api/`, and `/socket.io/`.

The image listens on all interfaces inside the container. Compose publishes that port on the host loopback only. PostgreSQL has no published port.

`TRUSTED_PROXIES` is the address the app actually sees for a connection that arrived through the published port. Compose publishes that port on `127.0.0.1` only. Do not copy `127.0.0.1` from a diagram. Run `deploy/measure-proxy-peer.sh` on the machine that will run Nginx and set `TRUSTED_PROXIES` to the `host-published` value only. The script turns an IPv4-mapped address `::ffff:a.b.c.d` into `a.b.c.d`. A container-to-host-gateway connection often fails because the listener is loopback-only. That failure is diagnostic and does not fail the measurement. `container-via-published`, `direct-container`, any container address, and a Docker subnet are not trusted. The script does not pull images. If `node:24-bookworm-slim` is not already loaded, set `PEER_PROBE_NODE_IMAGE` to a Node image that is.

Nginx turns `CF-Connecting-IP` into `$remote_addr` only when the TCP peer is in the Cloudflare ranges shipped in `deploy/nginx/snippets/`. It then sets `X-Forwarded-For` to that address, replacing whatever the client sent. The Node process trusts only `TRUSTED_PROXIES`, so a spoofed forwarding header from any other peer is ignored.

## Required configuration

Development keeps using `.env` and `docker compose up`. Production uses a different file and a different Compose file.

On the VM:

```bash
sudo install -d -o root -g root -m 755 /opt/apps /opt/apps/son-yorum
sudo install -o root -g root -m 600 /dev/null /opt/apps/son-yorum/.env.production
sudo editor /opt/apps/son-yorum/.env.production
```

Start from `deploy/env.production.example`. `deploy/deploy.sh` refuses `change-me-local-only` and `replace-me`.

| Variable | Role |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Database role. The password must be URL-safe (`openssl rand -hex 24`). |
| `DATABASE_URL` | `postgres://USER:PASSWORD@postgres:5432/DATABASE`. The host name is the Compose service, not localhost. |
| `DEPLOY_MODE` | Mode for the next `deploy.sh` only. `registry` (default) or `offline`. Offline never pulls, including PostgreSQL. The running mode is `current_mode` in `release-state`. |
| `CORS_ORIGINS` | `https://sonyorum.notdepressed.dev` |
| `TRUSTED_PROXIES` | The measured host-published peer. |
| `ADMIN_TOKEN` | Optional. Empty disables `/admin`. At least 32 characters (`openssl rand -hex 32`). |
| `APP_PORT` | Host loopback port. Default `3001`. |
| `BACKUP_RETENTION_DAYS` | Default 14. This is the dump file lifetime, not the analytics lifetime. |
| `ANALYTICS_RETENTION_DAYS` | Default 365. Closed analytics rooms older than this are deleted from `closed_at`. Open rooms stay. Set the variable to override the default. |

`VITE_GA_MEASUREMENT_ID` and `VITE_CF_WEB_ANALYTICS_TOKEN` are not runtime variables. They are optional public build inputs. Leave them unset. The image then ships with analytics off.

## Docker and Compose

The development file is still `docker-compose.yml`. It only starts PostgreSQL and still publishes `127.0.0.1:5432`.

Production:

```bash
docker build -t son-yorum:local --build-arg RELEASE_ID=local .
docker compose -f docker-compose.production.yml --env-file .env.production up -d
docker compose -f docker-compose.production.yml --env-file .env.production ps
```

`RELEASE_ID=local` is for a lab image. `deploy/deploy.sh` accepts it only when `SON_YORUM_ALLOW_LOCAL=1`. A production build uses the commit SHA. The workflow passes that SHA. Do not pass `DATABASE_URL`, `ADMIN_TOKEN`, `POSTGRES_PASSWORD`, or `TRUSTED_PROXIES` as build arguments.

Public analytics, when you choose to enable them later:

```bash
docker build -t son-yorum:lab \
  --build-arg RELEASE_ID="$(git rev-parse HEAD)" \
  --build-arg VITE_GA_MEASUREMENT_ID="G-XXXXXXXXXX" \
  --build-arg VITE_CF_BEACON="<public beacon token>" .
```

`VITE_CF_BEACON` is the Dockerfile name for the public Cloudflare beacon token. It is written into the static bundle and is not a server secret. BuildKit flags an argument whose name contains `token`, so the argument uses this shorter name. The GitHub variable keeps the name `VITE_CF_WEB_ANALYTICS_TOKEN`.

The image runs `tini` as PID 1 and Node as the `node` user. `SIGTERM` runs the existing graceful shutdown: room queues drain, sockets close, then the pool ends. Compose waits 30 seconds.

Publish the static files from the same image:

```bash
sudo mkdir -p /var/www/son-yorum
WEB_ROOT=/var/www/son-yorum deploy/publish-frontend.sh ghcr.io/<owner>/<repo>@sha256:<digest>
```

The script copies `/app/web` into a staging directory under `releases/` and renames it into `releases/<release-id>/` on that filesystem. It refuses the copy when `/app/RELEASE` and `release.json` differ, or when the id is not a full commit SHA. Publishing the same id again does not delete or overwrite that directory, including the directory Nginx is serving. `deploy/deploy.sh` points `/var/www/son-yorum/current` at that directory only after `/health` returns `{"status":"ok"}`, using a temporary symlink and `mv -Tf`. Nginx's root is the symlink, so the files and the process come from one image.

## GHCR workflow

`.github/workflows/ci.yml` keeps the same quality gates: frozen install, format, lint, typecheck, test, and build. It also shellchecks the deploy scripts. A pull request runs it directly. A push to `main` runs it through `production.yml`, so that push is not tested twice. The release and export workflows still call it.

`.github/workflows/release-image.yml` runs only on a manual dispatch or on a `v*.*.*` tag. It does not run on pull requests and it does not deploy. The quality job runs first. The publish job then pushes to `ghcr.io/<owner>/<repo>` with `contents: read` and `packages: write`.

Tags:

- `sha-<full commit sha>` on every publish
- the git tag, when the run is a tag push
- the dispatch input, when it matches `v1.2.3`

A floating `latest` tag is not pushed. A `sha-<commit>` tag is a name, not an immutable registry reference. The publish step inspects GHCR before it pushes. A missing tag is pushed. A tag whose manifest config digest matches the cryptographically validated local archive config digest is left in place. A tag that already points at a different image is refused, and no tag from that run is pushed. Enable immutable tags on the GHCR package as an extra control. The workflow does not depend on that package setting. Registry deploys still record the digest they pulled. Offline deploys record the loaded `sha-<commit>` tag, because `docker load` does not keep a registry digest. The local image id and the GHCR manifest digest are different values. Both are recorded when the production workflow publishes.

Optional analytics values are GitHub Actions repository variables, not secrets. They can appear in the build log and in the JavaScript bundle. Do not put a database password, `ADMIN_TOKEN`, or a GA4 API secret in those variables.

`.github/workflows/production.yml` is the workflow that copies an archive to the VM. It runs only for a push to `main` in `sevilayerkan/son-yorum`, and only after the steps in the next section. Pull requests do not receive `id-token: write` or the production environment.

`.github/workflows/export-image.yml` remains a separate manual workflow. It runs only from the `main` branch, runs the same quality checks, builds `linux/amd64`, and uploads a `docker save` gzip archive plus a SHA-256 checksum. The artifact is kept for one day. The image tag is `son-yorum:sha-<full commit sha>` and `RELEASE_ID` is that same sha. It does not log in to GHCR, authenticate to Google Cloud, or deploy. It does not overwrite a production SHA release by itself. The versioned release workflow uses the same GHCR guard and does not upload an archive.

## Production continuous delivery

`ci.yml` no longer starts on a push to `main`. A pull request still runs it directly. A push to `main` runs it once, as the `quality` job of `production.yml`. The manual export and the versioned release still call the same reusable workflow, so those dispatches run CI for that run only.

### Workflow responsibilities

| Job | When it runs | What it does |
| --- | --- | --- |
| `quality` | Trusted `main` push, after the workflow starts | Calls `ci.yml`. Contents read only. |
| `publish` | After `quality`, and only for a non-fork push of `refs/heads/main` in `sevilayerkan/son-yorum` | Builds one `linux/amd64` image, publishes `sha-<commit>`, exports that image. |
| `deploy` | After `publish`, with the same ref check, on the `production` environment | Fails closed until authorization is recorded, then copies the archive over IAP and calls the fixed server command. |

The publish job uses concurrency group `ghcr-son-yorum-<commit>` and does not cancel an in-progress publish of that SHA. The versioned release workflow uses the same group. The deploy job uses `production-son-yorum` and does not cancel an in-progress production deployment. A newer push can replace a deployment that is still waiting. An active deployment is left running. At the start of the deploy steps, the job compares `github.sha` with the current `refs/heads/main` tip from `git ls-remote`. An approved run whose commit is no longer `main` exits before it authenticates to Google Cloud.

The image is built once with the Docker driver, `push: false`, `load: true`, `provenance: false`, and `sbom: false`. Build arguments are `RELEASE_ID` (the full commit SHA), `IMAGE_SOURCE`, `VITE_GA_MEASUREMENT_ID`, and `VITE_CF_BEACON` from `vars.VITE_CF_WEB_ANALYTICS_TOKEN`. The loaded tag is `son-yorum:sha-<commit>`. The same image is tagged for GHCR and pushed only through `deploy/ci/push-immutable-tag.sh`. The script derives the config digest from a bounded, cryptographically validated `docker save` archive even when no deploy artifact is requested; it does not depend on optional Buildx metadata or a Docker image ID. For production it writes `release-meta.json` schema 2 with the release, local Docker ID, config digest, registry manifest digest, archive checksum, and `linux/amd64`. The artifact name is `son-yorum-<commit>` and it is kept for 3 days. The upload fails if any of the three files is missing. There is no `latest` tag.

A second build of the same commit can produce a different image id. The guard then refuses the push. Publish a new commit. Do not delete the existing SHA tag to force a replacement.

### Permissions

| Workflow or job | Trigger | `contents` | `packages` | `id-token` | Environment |
| --- | --- | --- | --- | --- | --- |
| `ci.yml` | `pull_request`, `workflow_call` | read | none | none | none |
| `production.yml` `quality` | push to `main`, via the caller | read | none | none | none |
| `production.yml` `publish` | that push, after quality, repository and fork checks | read | write | none | none |
| `production.yml` `deploy` | after publish, same checks | read | none | write | `production` |
| `release-image.yml` publish | manual dispatch or `v*.*.*` tag | read | write | none | none |
| `export-image.yml` | manual dispatch from `main` | read | none | none | none |

`packages: write` is the job permission used with `GITHUB_TOKEN` for GHCR. The token is not printed. Registry inspect uses a mode 600 netrc file. Pull request workflows do not use the `production` environment and do not request `id-token: write`.

### GitHub environment

Create the environment in the repository settings before the first push of this workflow. GitHub can create an environment automatically the first time a job names it, and that automatic environment has no required reviewers.

On the environment named `production`:

- Required reviewers: at least one person who can reject a deploy. This is a setting in the environment UI. The workflow file cannot enable it.
- Deployment branches: `main` only.
- Leave `SON_YORUM_DEPLOY_AUTHORIZATION` unset until the server entrypoint, sudoers file, staging directory, and authorization file are installed and the rejection checks below have been run.
- Set these environment variables, not secrets. Do not print them in an issue or a log:
  - `GCP_WORKLOAD_IDENTITY_PROVIDER` — the workload identity provider resource restricted for Son Yorum production. This repository does not contain that resource name.
  - `GCP_SERVICE_ACCOUNT` — the dedicated Son Yorum deployment service account email that WIF allows for the approved production environment. This repository does not contain that email and does not create the account.
  - `GCP_PROJECT_ID` — optional. The workflow uses `project-0f732c02-8e48-467e-8b9` when it is empty.
  - `GCP_ZONE` — optional. The workflow uses `us-central1-a` when it is empty.
  - `GCP_INSTANCE` — optional. The workflow uses `personal-host-01` when it is empty.
- Set `SON_YORUM_DEPLOY_AUTHORIZATION` to the single value `installed` only after the server checks pass. It is not a secret. It is a fail-closed switch. The deploy job exits before `google-github-actions/auth` when the value is anything else.

`VITE_GA_MEASUREMENT_ID` and `VITE_CF_WEB_ANALYTICS_TOKEN` stay repository variables. They are public build inputs.

### Workload identity and IAP

The VM has no public IPv4 and no Cloud NAT. GitHub and GHCR are not reachable from the VM, so the VM does not pull the new image. The GitHub-hosted runner authenticates with workload identity federation, then uses `gcloud compute scp` and `gcloud compute ssh` with `--tunnel-through-iap`.

The only remote privileged command the runner may invoke is:

```text
sudo -- /usr/local/sbin/son-yorum-deploy <40-hex-sha> <archive-sha256> <config-digest> <runner-local-image-id>
```

Manual rollback stays on the administrator path:

```text
sudo -- /usr/local/sbin/son-yorum-rollback
```

The CI sudoers example does not authorize rollback. Confirmed local application failure is recovered inside `son-yorum-deploy`, under the same deployment lock, before that command returns. The runner never rolls back an unrelated or newer deployment. Remote smoke checks after a successful deploy also do not call rollback.

The runner also reads loopback health, `/var/www/son-yorum/current/release.json`, and the loopback Socket.IO polling handshake. The Socket.IO URL is passed as one remote shell argument so the `&` in the query string is not interpreted by the remote shell. Those reads are not deploy commands. The workflow does not install sudoers, does not write the authorization file, and does not change IAM, firewall, DNS, or Nginx configuration.

WIF in this repository is limited to what the workflow asks for: a `main` push, `id-token: write` on the deploy job only, and no service account key. Phase B requires a dedicated Son Yorum deployment service account and WIF restrictions that bind authentication to the approved `production` environment. The provider's existing attribute condition is not changed by this repository. If that condition is wider than a `main` push into the approved environment, narrow it in Google Cloud before setting the authorization variable. This implementation did not read or edit IAM or WIF.

### Restricted server entrypoint

Install these files by hand. Do not point sudo at the repository copies. `SON_YORUM_ENTRY_TEST=1` is ignored when the executed path is the installed path. Updating only the entrypoint binary is not enough: every trusted script the entrypoint calls must be refreshed from the same reviewed tree and must stay root-owned and not group-writable, including parent directories.

| Installed path | Source | Mode |
| --- | --- | --- |
| `/usr/local/sbin/son-yorum-deploy` | `deploy/production-entry.sh` | `root:root`, `755` |
| `/usr/local/sbin/son-yorum-rollback` | `deploy/production-rollback.sh` | `root:root`, `755` |
| `/etc/son-yorum/deploy-authorization` | one line, `installed` | `root:root`, `600`, not a symlink |
| `/opt/staging` | parent directory | `root:root`, not group/other-writable |
| `/opt/staging/son-yorum` | empty directory owned by the IAP account | `700` |
| `/opt/apps/son-yorum/deploy/lib.sh` | reviewed tree | root-owned, not group-writable |
| `/opt/apps/son-yorum/deploy/deploy.sh` | reviewed tree | root-owned, executable, not group-writable |
| `/opt/apps/son-yorum/deploy/rollback.sh` | reviewed tree | root-owned, executable, not group-writable |
| `/opt/apps/son-yorum/deploy/intake-archive.py` | reviewed tree | root-owned, not group-writable |
| `/opt/apps/son-yorum/deploy/validate-image-archive.py` | reviewed tree | root-owned, not group-writable |
| `/var/lib/son-yorum` and `intake/` | state and root-controlled intake | `root:root`, `700` |

The entrypoint accepts only a lowercase 40-character commit SHA, a lowercase 64-character archive checksum, a config digest, and a runner-local Docker ID, both of the form `sha256:` plus 64 lowercase hex characters. The fourth value is retained for release-metadata and CLI compatibility only; it is never accepted as proof of the existing or loaded server image. Paths are fixed. It reads `son-yorum-<sha>.tar.gz` from `/opt/staging/son-yorum`. It does not execute a script from that directory. It does not extract an archive into a privileged directory. It does not need the uploaded checksum or metadata files once the arguments are validated; those sidecars are cleaned up without being opened for content.

Intake uses Python 3 file descriptors. The staging directory and archive are opened without following symlinks. The opened descriptor is checked with `fstat` for regular-file type, ownership matching the staging directory, link count 1, and size. Bytes are copied into root-controlled `/var/lib/son-yorum/intake` with a hard byte limit. The 1 GiB compressed and 4 GiB uncompressed bounds are limits, not measured image sizes. The checksum argument shows the bytes survived the copy. It does not show who built them.

Before `docker load`, `validate-image-archive.py` inspects the gzip `docker save` archive. It requires exactly one image tagged `son-yorum:sha-<sha>`, refuses unexpected tags, additional images, parent references, remote layers, unsafe members, malformed manifests, and configuration digests whose filename, descriptor, and content hash disagree. When an expected config digest is supplied, the independently derived digest must match it. OCI indexes, attestation links, descriptor hashes and sizes, config and layer references, and their consistency with Docker `manifest.json` are checked within the same bounded archive pass. Size bounds apply to compressed and uncompressed content. Primary acceptance does not depend on parsing `docker load` output. After a failed or unexpected load, protected current and previous release tags and `postgres:17-alpine` are restored when their previous image ids are still present. A partial load that removed those images cannot be reconstructed from the archive alone.

Local SHA tags are exported and independently config-validated before load. The loaded tag is exported and independently config-validated again; a caller-reported runner ID never skips either check. The validated SHA-to-config identity is written atomically under `config-digests/` before production mutation. A legacy `image-ids/` value migrates only when it is the config digest itself or matches the independently verified existing server image ID. An unlinked legacy descriptor fails closed for administrator review. An interrupted or failed deploy does not allow a different config digest to replace that record for the same SHA.

The same deploy lock covers intake, archive validation, image load, `deploy.sh`, and confirmed local recovery. The entrypoint calls `deploy.sh` with a sanitized environment, `DEPLOY_MODE=offline`, and the fixed tag. After `deploy.sh` returns, the entrypoint confirms loopback health, local `release.json`, and the Socket.IO polling handshake. If that confirmation fails, it runs `rollback.sh` while still holding the lock and exits non-zero with `DEPLOY_RESULT=confirmed-application-failure`. Temporary intake files are removed when the path is still under the intake directory. Staging artifacts for the processed SHA are unlinked after processing. Other staging files older than 3 days are swept with a bounded unlink count. Symlinked staging names are removed. Non-artifact files are left alone. Deploy scripts do not run `docker system prune`.

`deploy/son-yorum-deploy.sudoers.example` is an example. Replace `DEPLOY_USER` with the IAP account, check it with `visudo -cf`, and install it as root. Do not install it from CI. The command specification intentionally ends at `/usr/local/sbin/son-yorum-deploy` without the sudoers empty-argument marker `""`; this permits the validated four entrypoint arguments while granting no other executable. The account is not in the `docker` group and is not granted a shell, unrestricted sudo, rollback, or arbitrary Docker commands.

The remaining trust boundary: an approved image runs the application and receives the database credentials from the root-owned env file. A bad commit that a reviewer approves can use those credentials. The checksum and the SHA tag do not prevent that. They prevent a corrupted upload and a silent replacement of a recorded image id.

### Phase B installation

Run this on the VM as an administrator, from a reviewed checkout. Do not run it from GitHub Actions. Replace `DEPLOY_USER` with the OS Login account the workflow uses. This repository does not name that account. Phase B also requires a dedicated Son Yorum deployment service account in GCP and WIF restrictions that bind that account to the approved production environment. Do not reuse a broad host or personal-project identity for production deploys. This repository does not create or edit that service account or the WIF provider.

```bash
sudo install -o root -g root -m 755 deploy/production-entry.sh /usr/local/sbin/son-yorum-deploy
sudo install -o root -g root -m 755 deploy/production-rollback.sh /usr/local/sbin/son-yorum-rollback
sudo install -o root -g root -m 644 deploy/lib.sh /opt/apps/son-yorum/deploy/lib.sh
sudo install -o root -g root -m 755 deploy/deploy.sh /opt/apps/son-yorum/deploy/deploy.sh
sudo install -o root -g root -m 755 deploy/rollback.sh /opt/apps/son-yorum/deploy/rollback.sh
sudo install -o root -g root -m 644 deploy/intake-archive.py /opt/apps/son-yorum/deploy/intake-archive.py
sudo install -o root -g root -m 644 deploy/validate-image-archive.py /opt/apps/son-yorum/deploy/validate-image-archive.py
sudo install -d -o root -g root -m 755 /etc/son-yorum /opt/staging
sudo install -d -o root -g root -m 700 /var/lib/son-yorum /var/lib/son-yorum/intake /var/lib/son-yorum/image-ids /var/lib/son-yorum/config-digests
sudo install -d -o DEPLOY_USER -g DEPLOY_USER -m 700 /opt/staging/son-yorum
printf '%s\n' installed | sudo tee /etc/son-yorum/deploy-authorization >/dev/null
sudo chown root:root /etc/son-yorum/deploy-authorization
sudo chmod 600 /etc/son-yorum/deploy-authorization
```

Whenever those trusted scripts change in a reviewed release, reinstall every modified file above, not only the `/usr/local/sbin` entrypoints. Confirm ownership and modes after install.

Edit a copy of `deploy/son-yorum-deploy.sudoers.example` so every `DEPLOY_USER` token is that account. Then:

```bash
sudo visudo -cf /tmp/son-yorum-deploy.sudoers
sudo install -o root -g root -m 440 /tmp/son-yorum-deploy.sudoers /etc/sudoers.d/son-yorum-deploy
rm -f /tmp/son-yorum-deploy.sudoers
```

Confirm the installed commands reject bad input and that sudo does not offer a shell or rollback to the CI account. Use a 40-character hex string and a `sha256:` image id only as arguments that must be rejected. Do not pass a real archive.

```bash
/usr/local/sbin/son-yorum-deploy
sudo -u DEPLOY_USER sudo -n /bin/bash
sudo -u DEPLOY_USER sudo -n /usr/local/sbin/son-yorum-deploy not-a-sha aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa sha256:1111111111111111111111111111111111111111111111111111111111111111 sha256:2222222222222222222222222222222222222222222222222222222222222222
sudo -u DEPLOY_USER sudo -n /usr/local/sbin/son-yorum-rollback
sudo -u DEPLOY_USER sudo -n /usr/local/sbin/son-yorum-rollback --help
```

The first command is missing arguments and must exit 1. The shell command must be refused by sudo. The SHA command must be refused by the entrypoint before it loads an image. Both rollback commands must be refused by sudo for the CI account. An administrator can still run `/usr/local/sbin/son-yorum-rollback` directly. Also confirm `/opt/apps/son-yorum/deploy/production-entry.sh` prints `Refusing to run the repository copy` when executed directly.

Leave `SON_YORUM_DEPLOY_AUTHORIZATION` unset until those commands behave as described. After that, set the WIF variables for the dedicated deployment service account, then set the authorization variable. The next push to `main` can reach the VM. Review that run in the `production` environment before approving it.

### Approval and deploy

1. A push to `main` runs quality, then builds and exports one image.
2. The deploy job waits for the `production` environment.
3. A reviewer approves that run, or rejects it. Rejecting it does not change the VM.
4. The job checks the authorization variable, then checks that the commit is still the tip of `main`.
5. It downloads the artifact, checks the checksum and metadata, and copies the three files to `/opt/staging/son-yorum` over IAP.
6. It runs the fixed sudo command. The entrypoint loads the image and calls `deploy.sh` in offline mode.
7. Smoke checks run. See the classification below.

Manual offline deploy remains available:

```bash
sudo /opt/apps/son-yorum/deploy/deploy.sh "son-yorum:sha-<sha>"
```

That command is for an administrator on the VM. The CI account cannot run it through the sudoers example.

### Smoke classification

`deploy/smoke.sh` checks local health, local `release.json`, the local Socket.IO polling body, public `https://sonyorum.notdepressed.dev/health`, the public HTML page, public `release.json`, the public Socket.IO polling handshake, and `https://notdepressed.dev`. Public URLs are allowlisted. The local probes in the workflow assume the app is on `127.0.0.1:3001`. Missing or empty local probe files are not treated as proof that the application failed.

`deploy/ci/remote-deploy.sh` exit codes:

| Exit | Meaning |
| --- | --- |
| 0 | Deployed. Public checks passed, or a missing local probe was ignored because the server already confirmed the application and public checks passed. |
| 1 | The server rejected the deploy, or reported a confirmed local application failure it already tried to recover, or a later present local probe showed failure. The runner does not call rollback. |
| 2 | Public checks failed while local application probes were healthy. |
| 3 | SSH/IAP transport failed, or a required probe result was missing without enough public proof of health. Missing output is not an application failure and does not roll back. |

| Class | Exit | What the deploy job does |
| --- | --- | --- |
| `ok` | 0 | Leaves the new release in place. |
| `unrelated-site-unavailable` | 0 | The application checks passed and `notdepressed.dev` did not. The job does not fail and does not roll back. |
| `external-connectivity` | 2 | Local health, release, and socket matched, and a public check failed. The job fails and does not roll back. |
| `missing-probe` | 3 | A local probe file was missing or empty. That is transport or collection failure, not confirmed application failure. |
| `confirmed-application-failure` | 1 | A present local probe showed failure. The runner does not roll back. Server-side confirmation during deploy already attempted recovery under the lock when that path ran. |

A public `release.json` that does not match, while the local file matches, is an external failure. That can be a cache. It is not treated as a broken application. Server-side recovery after a confirmed local failure prints `DEPLOYMENT_FAILED_RECOVERY_OK` when the in-lock rollback succeeds, and the entrypoint still exits 1. If that recovery itself fails, the entrypoint prints `ROLLBACK_FAILED`.

### Recovery and rollback

`deploy.sh` takes a PostgreSQL custom-format dump and checks that the file is regular, is at least 5 bytes, and begins with `PGDMP` before it stops the application. The previous frontend target and a copy of `release-state` are saved before that stop. The previous image is not deleted. The previous frontend directory is not deleted. PostgreSQL backups are retained according to `BACKUP_RETENTION_DAYS` and are not removed by staging cleanup.

After the application has been stopped, a failed start, health check, release id check, frontend activation, Nginx reload, or release-state write restores the previous frontend when it had changed, restores the release-state snapshot, and starts the previous image without pulling when the recorded mode is offline. Health, the backend `/app/RELEASE`, the frontend `release.json`, and the restored release-state are checked again. `DEPLOYMENT_FAILED_RECOVERY_OK` still exits 1. `ROLLBACK_FAILED` means that restoration did not succeed. The database is not restored in either case.

`rollback.sh` takes the same lock before it reads `release-state`, then executes `deploy.sh` with the lock already held. A second lock is not taken, so the process does not deadlock. Another deploy or rollback exits while the lock is held. The lock uses `/proc/self/fd/9` and is a Linux behavior.

Health checks use `--connect-timeout` and `--max-time`. The default is 30 attempts, 3 seconds to connect, and 5 seconds per request. The script refuses more than 120 attempts, a connect timeout above 30 seconds, or a request timeout above 60 seconds.

Nginx reload runs `nginx -t` first and then reloads the host Nginx process. This deploy does not edit the other site's configuration. A reload still applies to every site on that process. A failed reload restores the previous Son Yorum release. It does not restore the other site, because this deploy did not change that site's files.

An interrupted shell after the application stop is handled by the error trap while the shell is still running. `SIGKILL`, a power loss, or a killed SSH session is not handled. The pre-deploy dump remains on disk. Restore it only into a new database name, then point the env file at that name. Migrations are forward only. An older image can fail its health check on a schema the new image already committed. There is no automatic database restore and no zero-downtime deploy.

### Artifact retention and cost

Safe retention policy:

- GitHub production artifact: 3 days.
- Manual export artifact: 1 day.
- Staging uploads on the VM: processed SHA files are removed after intake; other matching artifact names older than 3 days are swept. Failed or interrupted transfers are covered by that same age bound.
- Docker images: keep the current and previous release images recorded in `release-state`. Do not run `docker system prune` from these scripts.
- Frontend directories: keep the current symlink target and the previous release directory. Deploy does not delete them as part of cleanup.
- PostgreSQL backups: keep according to `BACKUP_RETENTION_DAYS`. Staging cleanup does not touch backup dumps.
- Image identity records under `/var/lib/son-yorum/image-ids/` are retained so a SHA cannot silently change image id.

This pipeline does not add a bucket, a Cloud NAT, a public IPv4 address, or a self-hosted runner. GitHub's current billing for a public repository's Actions minutes and artifact storage is not restated here. The gzip image is the large object. Do not publish a floating tag to save a copy.

### Known limits of this pipeline

- The workflow file does not enable required reviewers. An environment created automatically on the first run has none.
- The checksum is transfer integrity. The approved image still executes application code with the production database credentials.
- Rebuilding the same commit can fail closed when the new image id differs from the persisted identity.
- Archive validation reduces what reaches `docker load`, but `docker load` can still mutate the local image store if it runs. Protected current/previous release tags and `postgres:17-alpine` are restored when their previous image ids remain available. Other local tags are not tracked.
- A failed load that deleted the only copy of a protected image cannot recreate that image from these scripts.
- Missing SSH probe output is classified as transport failure, not application failure. A later runner-side local failure after the server already returned success does not roll back, because that rollback could target an unrelated or newer deployment.
- Smoke probes assume port 3001.
- The archive limits are 1 GiB compressed and 4 GiB uncompressed.
- Host Nginx reload is process-wide.
- A killed deploy after the application stop is not repaired by the error trap.
- Phase B still depends on administrator-installed sudoers, trusted scripts, a dedicated deployment service account, and WIF binding that this repository does not configure.
- The other site on the VM must keep working. This pipeline does not change its Nginx file. A bad Nginx reload can still affect it, which is why `nginx -t` runs first and a failed reload restores the previous Son Yorum release.

## Offline image mode

Use this mode when the VM has no route to GitHub or GHCR. Docker Hub can still supply `postgres:17-alpine` and a Node image once. After those images are present, deploy does not pull them again.

`DEPLOY_MODE` defaults to `registry`. `offline` is not implied by `SON_YORUM_ALLOW_LOCAL`. That variable remains a lab switch for an image tagged `local`.

The offline image reference is the tag produced by `docker load`: `son-yorum:sha-<40 lowercase hex>`, a tag that is the 40 hex commit, or a `sha256` digest. `latest` and any untagged name are refused. A tag that contains the commit must match `/app/RELEASE`. A digest reference is stored as that digest, and `/app/RELEASE` is still the commit SHA. `deploy.sh` checks that the app image and `postgres:17-alpine` already exist and publishes the frontend before it starts PostgreSQL or writes the backup. It does not run `docker pull`, and Compose is invoked with `--pull never`.

`deploy.sh` passes the candidate image to Compose for that process. After success, `/var/lib/son-yorum/release-state` is the only persisted copy of the active image, the previous image, and both deployment modes. `.env.production` does not store an image reference. A leftover `SON_YORUM_IMAGE` line is ignored. Rollback reads `previous_image` and `previous_mode` from `release-state` and calls `deploy.sh` again. It does not use `DEPLOY_MODE` from the env file and it does not contact a registry when the recorded mode is offline. Keep the previous image loaded. The script does not delete images or the previous frontend directory.

A `release-state` file written before modes were stored has no `current_mode` or `previous_mode`. Backup, restore, `deploy/compose.sh`, and rollback then refuse to guess. Pass `LEGACY_DEPLOY_MODE=registry` or `LEGACY_DEPLOY_MODE=offline` on that command. The next successful deploy records the mode. Do not put `LEGACY_DEPLOY_MODE` in the env file.

`.env.production` and `release-state` are sourced. They are trusted administrative files. On the VM both are owned by root, mode 600. `/var/lib/son-yorum` is mode 700. The scripts refuse a file that is writable or readable by group or others, a symlink, or a file owned by another user. A root run requires root ownership.

`deploy.sh` and `rollback.sh` share one `flock` on `/var/lib/son-yorum/deploy.lock`. `rollback.sh` takes that lock before it reads `release-state`, then executes `deploy.sh` in the same process. `deploy.sh` sees the open lock and does not lock again. A second deploy or rollback exits instead of waiting. The running process is stopped before the new one listens. This is not a zero-downtime deploy. Image rollback does not reverse database migrations. The pre-deploy dump remains on disk if the new process fails health checks, fails to start, or fails the release check. The dump is accepted only when it is a regular file of at least 5 bytes and begins with `PGDMP`. `release-state` is replaced only after the new process is healthy and the frontend symlink matches it. A failure after the application has been stopped restores the previous release when that restoration succeeds, and still exits non-zero. `ROLLBACK_FAILED` means the previous release was not restored. The database is not restored automatically.

Copy the archive to the VM with IAP SCP. GitHub is not used from the VM.

```bash
sha256sum -c son-yorum-<sha>.tar.gz.sha256
gzip -dc son-yorum-<sha>.tar.gz | docker load
docker image inspect "son-yorum:sha-<sha>"
docker image inspect postgres:17-alpine
```

Set `DEPLOY_MODE=offline` in `.env.production`, then:

```bash
sudo /opt/apps/son-yorum/deploy/deploy.sh "son-yorum:sha-<sha>"
```

Rollback, with the same env file:

```bash
sudo /opt/apps/son-yorum/deploy/rollback.sh
```

If the previous image cannot boot on the migrated schema, restore the pre-deploy dump into a new database and point the env file at that database. Do not restore over the production database name.

## Ubuntu setup

Target: Ubuntu 24.04 LTS, Docker Engine, and the Docker Compose plugin. Nginx and Certbot come from Ubuntu so they can serve the other sites on the same ports.

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl nginx certbot
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu noble stable" | sudo tee /etc/apt/sources.list.d/docker.list
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
sudo nginx -v
```

Ubuntu 24.04's Nginx is 1.24. The site file uses `listen 443 ssl http2;` for that version. Confirm `ngx_http_realip_module` and `ngx_http_geo_module` are in `nginx -V`. The stock `nginx` package includes both.

Install the tree as root. The account that uploads files must not own the directory root executes.

```bash
sudo install -d -o deploy -g deploy -m 700 /var/lib/son-yorum-incoming
```

That account copies the archive and a checkout into `/var/lib/son-yorum-incoming` only. It is not in the `docker` group and it cannot write `/opt/apps/son-yorum`. Root then installs the files it will execute:

```bash
sudo install -d -o root -g root -m 755 /opt/apps /opt/apps/son-yorum
sudo cp -a /var/lib/son-yorum-incoming/son-yorum/. /opt/apps/son-yorum/
sudo chown -R root:root /opt/apps/son-yorum
sudo find /opt/apps/son-yorum -type d -exec chmod 755 {} +
sudo find /opt/apps/son-yorum -type f -exec chmod 644 {} +
sudo chmod 755 /opt/apps/son-yorum/deploy/*.sh
sudo install -d -o root -g root -m 700 /var/lib/son-yorum /var/backups/son-yorum
sudo install -d -o root -g root -m 755 /var/www/son-yorum
if [[ ! -e /opt/apps/son-yorum/.env.production ]]; then
  sudo install -o root -g root -m 600 /dev/null /opt/apps/son-yorum/.env.production
fi
sudo chown root:root /opt/apps/son-yorum/.env.production
sudo chmod 600 /opt/apps/son-yorum/.env.production
```

Do not clone the repository as the upload account directly into `/opt/apps/son-yorum`. Create `.env.production` from the example. Do not put an image reference in it. Do not install a host Node for the game. The process lives in the image.

Log in to GHCR once, with a token that can pull packages, when `DEPLOY_MODE=registry`:

```bash
docker login ghcr.io
```

Skip that login when `DEPLOY_MODE=offline`. This VM shape has no route to GHCR. Load `postgres:17-alpine` from Docker Hub, or from a saved archive, before the first offline deploy.

Then measure the peer and deploy. The first deploy also creates the Docker volume `son-yorum-production_postgres-data`.

## Nginx and Certbot

Certificates do not exist on a new VM. Start with the bootstrap file only.

```bash
sudo mkdir -p /var/www/certbot /var/www/son-yorum /etc/nginx/snippets
sudo cp deploy/nginx/snippets/* /etc/nginx/snippets/
sudo cp deploy/nginx/sonyorum.bootstrap.conf /etc/nginx/sites-available/sonyorum.notdepressed.dev
sudo ln -s /etc/nginx/sites-available/sonyorum.notdepressed.dev /etc/nginx/sites-enabled/sonyorum.notdepressed.dev
sudo nginx -t && sudo systemctl reload nginx
```

The bootstrap server answers `/.well-known/acme-challenge/` and returns 404 for everything else. It is not the default server, so the other sites keep their own `server_name`.

Issue the certificate after the DNS name points at the VM:

```bash
sudo certbot certonly --webroot -w /var/www/certbot -d sonyorum.notdepressed.dev
```

Confirm the files exist:

```bash
sudo test -f /etc/letsencrypt/live/sonyorum.notdepressed.dev/fullchain.pem && echo cert-present
```

Switch to the HTTPS file. Disable the bootstrap file first so two servers do not both claim port 80.

```bash
sudo rm /etc/nginx/sites-enabled/sonyorum.notdepressed.dev
sudo cp deploy/nginx/sonyorum.https.conf /etc/nginx/sites-available/sonyorum.notdepressed.dev
sudo ln -s /etc/nginx/sites-available/sonyorum.notdepressed.dev /etc/nginx/sites-enabled/sonyorum.notdepressed.dev
sudo nginx -t && sudo systemctl reload nginx
```

Load `https://sonyorum.notdepressed.dev` and confirm the certificate name. Only after that response succeeds, enable HSTS. The shipped `son-yorum-optional-hsts.conf` is empty, and every location includes it, so the header is absent until you replace that file:

```bash
sudo cp /etc/nginx/snippets/son-yorum-hsts.conf /etc/nginx/snippets/son-yorum-optional-hsts.conf
sudo nginx -t && sudo systemctl reload nginx
```

The header is `Strict-Transport-Security: max-age=15552000`. It does not set `includeSubDomains` or `preload`.

Renewal check:

```bash
sudo certbot renew --dry-run
```

Install a deploy hook so a real renewal reloads Nginx:

```bash
sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh >/dev/null <<'EOF'
#!/bin/sh
systemctl reload nginx
EOF
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
```

`certbot renew --dry-run` does not run deploy hooks. After the first real renewal, confirm Nginx still serves the new certificate.

The HTTPS server returns 403 unless the TCP peer is in the Cloudflare ranges. Direct requests to the origin IP fail that check on purpose. Let's Encrypt HTTP-01 stays on port 80, which does not use that check. With the Cloudflare proxy enabled, the HTTP-01 request reaches the origin from a Cloudflare address.

Refresh the ranges when Cloudflare publishes a new list:

```bash
deploy/nginx/refresh-cloudflare-ips.sh
sudo cp deploy/nginx/snippets/son-yorum-cloudflare-*.conf /etc/nginx/snippets/
sudo nginx -t && sudo systemctl reload nginx
```

The lists in the repository were fetched on 12 December 2026 from `https://www.cloudflare.com/ips-v4` and `https://www.cloudflare.com/ips-v6`.

Socket.IO's default ping interval is 25 seconds. The proxy read timeout is 75 seconds so a quiet socket is not cut between pings. `/assets/` is cached as immutable. HTML, `/health`, `/feedback`, `/admin/api/`, `/release.json`, and `/socket.io/` are not.

## Cloudflare

Create an `A` record for `sonyorum.notdepressed.dev` to the VM address and proxy it (orange cloud). Set SSL/TLS to **Full (strict)** after the origin certificate exists. Flexible mode sends users HTTPS and talks to the origin over HTTP; do not use it.

Confirm WebSockets are enabled for the zone. Add cache rules:

- Cache `/assets/*`.
- Bypass `/socket.io/*`, `/admin/*`, `/health`, `/feedback`, and HTML.

Leave automatic Web Analytics injection off. The app loads the beacon itself, only on public pages, and never on `/room` or a URL that contains `code=`. Bot Fight Mode and "I'm Under Attack" can break the socket. Exclude `/socket.io/` or keep those features off for this host until a real game connects through the proxy.

The HTTPS vhost rejects peers that are not in the Cloudflare ranges. That is the origin lock for this site. It does not apply to the other sites' `server_name`s.

## Firewall

On the VPC firewall:

- Allow TCP 22 from the administrator's address only.
- Allow TCP 80 and 443 from the internet while the other two sites are not behind Cloudflare. Restricting 80 and 443 to Cloudflare ranges would block visitors to those sites.
- Do not allow TCP 3001 or 5432 from anywhere.

If every site on the VM later sits behind Cloudflare, the 80/443 rules can be narrowed to the same published ranges. Until then, the Son Yorum vhost's 403 is what rejects a direct connection to this host name.

Docker on Ubuntu inserts its own iptables rules. A port published on `0.0.0.0` can bypass UFW. This Compose file publishes `127.0.0.1` only, and it does not publish PostgreSQL. Do not add a public port mapping to debug the database.

UFW can still allow 22, 80, and 443. It is not a substitute for the loopback bind.

## Secret management

`.env.production` is mode 600, owned by root, and is not committed. `.env.example` and `deploy/env.production.example` contain placeholders only. `release-state` is the same kind of file: root, mode 600, not a symlink. Both are sourced by the deploy scripts.

The install tree and the state directory have to stay root-owned as well. An unprivileged account must not own these directories or have group or world write on them:

| Path | Owner | Mode |
| --- | --- | --- |
| `/opt/apps`, `/opt/apps/son-yorum` | root | 755 |
| `/opt/apps/son-yorum/deploy/*.sh`, `docker-compose.production.yml` | root | 755 for scripts, 644 for the Compose file |
| `/opt/apps/son-yorum/.env.production` | root | 600 |
| `/var/lib/son-yorum` | root | 700 |
| `/var/lib/son-yorum/release-state` | root | 600 |
| `/var/backups/son-yorum` | root | 700 |

`/var/www/son-yorum` is world-traversable so Nginx can read the published files. The account that copies archives to the VM does not need write access there; root runs `deploy.sh`. The scripts reject a sourced env or release-state file that is not mode 600, is a symlink, or is not owned by root when they run as root. They do not walk parent directories, and they do not check the script tree or the Compose file. Those stay safe only when the directories above are root-owned and not writable by the unprivileged account.

The database URL and `ADMIN_TOKEN` are container environment, so `docker inspect` on the host shows them to root. That is the single-VM model. They are not image layers, GitHub secrets, or build arguments.

`GITHUB_TOKEN` in the release workflow is the registry credential. GitHub masks it. The workflow has no production SSH key.

Rotating the database password means `ALTER USER` inside PostgreSQL, then editing `DATABASE_URL`, then recreating the app container. Rotating `ADMIN_TOKEN` is an env edit and an app recreate. Existing admin sessions end when the process restarts because they are in memory.

## Backup and restore

`deploy/backup.sh` runs `pg_dump --format=custom` inside the PostgreSQL container over the local socket. It does not put the password on the command line and it does not print it. The archive is mode 600 under `/var/backups/son-yorum/` (override with `BACKUP_DIR`). Files older than `BACKUP_RETENTION_DAYS` are deleted. The script prints the new path and nothing else.

The dump includes the whole application database: `rooms`, `room_events`, `command_receipts`, `feedback`, `analytics_rooms`, `analytics_games`, `analytics_special_stats`, `analytics_comment_wins`, `analytics_tweet_stats`, and `schema_migrations`.

`deploy/backup.cron.example` is a root cron line for 03:15 UTC. The commented `scp` line copies the newest dump to a machine you already administer. It does not create a bucket or a disk.

Restore refuses `POSTGRES_DB`, `postgres`, `template0`, and `template1`. It also refuses a database that already exists. It does not drop the production database.

```bash
CONFIRM_RESTORE=restore-into-son_yorum_restore_drill \
  deploy/restore.sh /var/backups/son-yorum/son-yorum-<stamp>.dump son_yorum_restore_drill
```

The script prints row counts only. It does not print feedback text, emails, or snapshots.

Disaster recovery keeps the broken database in place:

1. Stop the app: `sudo /opt/apps/son-yorum/deploy/compose.sh stop app`
2. Restore into a new name, as above.
3. Point `POSTGRES_DB` and `DATABASE_URL` at that new name and start the app.

Renaming databases so the original name is reused is a manual `ALTER DATABASE` you type while the app is stopped. The scripts do not do it.

A backup command is not evidence that the dump can be read. The verification record has to include a restore into an isolated database and a comparison of room, analytics, and feedback rows.

## Deployment and rollback

`DEPLOY_MODE=registry` is the default. `deploy/deploy.sh <image>` on the VM:

1. Checks the env file, refuses a floating tag, and takes the deploy lock.
2. Confirms the candidate image. Registry mode pulls it. Offline mode requires it to be loaded already and does not pull PostgreSQL either.
3. Reads `/app/RELEASE` and `release.json`. The release id is a full lowercase commit SHA, or `local` only for a lab image. The files are staged and renamed into `releases/<id>/`. An existing directory for that id is left in place. The live directory is not deleted.
4. In registry mode, records the registry digest when the image has one.
5. Starts PostgreSQL if needed.
6. Writes a pre-deploy dump and checks the custom-format header before the app is stopped. A missing or corrupt dump stops the deploy. The dump file stays in place if later steps fail.
7. Records the previous frontend target and copies `release-state` to `.release-state.pre-deploy`. Then stops the app with SIGTERM and a 30 second grace period, and starts the new container. Migrations run before the process listens. Each migration is one transaction. There is no down migration. The site is down for that stop and start.
8. Requires `GET /health` on the loopback port to return `{"status":"ok"}`. The request has a connect timeout and a total timeout, and the retry count is bounded.
9. Checks `/app/RELEASE`, then replaces `current` with `mv -Tf` of a temporary symlink.
10. Reloads Nginx unless `SKIP_NGINX_RELOAD=1`.
11. Writes `release-state` only after those checks, including `current_mode` and `previous_mode`. A repeated deploy of the same image and mode keeps the previous release recorded for rollback. The first deploy creates this file; it does not need to exist beforehand.

If the new process does not start, the health check fails, the release ids differ, frontend activation fails, Nginx reload fails, or `release-state` cannot be replaced, the script starts the previously running image again when one was recorded and points `current` back at the previous frontend when the symlink had already moved. It then checks restored health, the backend release, the frontend release, and the restored `release-state`. `DEPLOYMENT_FAILED_RECOVERY_OK` still exits 1. `ROLLBACK_FAILED` means that restoration failed. It does not restore the database. A migration that already committed stays committed. It does not claim zero downtime. An unexpected command failure after the stop uses the same recovery. A `SIGKILL` does not.

`deploy/rollback.sh` reads `/var/lib/son-yorum/release-state` and deploys `previous_image` with `previous_mode`. Offline rollback does not pull. The schema is not rolled back. If the old image cannot boot on the new schema, restore the pre-deploy dump into a new database and point the env file at it.

Compose operations other than an in-progress deploy go through `deploy/compose.sh`. It reads the active image and mode from `release-state` and exports `SON_YORUM_ACTIVE_IMAGE` and the pull policy (`never` for offline, `missing` for registry). Backup and restore use the same resolution. Do not run `docker compose -f docker-compose.production.yml up` directly: the app image is `${SON_YORUM_ACTIVE_IMAGE}`, which the env file does not set, so Compose fails closed instead of recreating a container from a stale `SON_YORUM_IMAGE`. Do not run `docker compose up --scale app=2`. `restart: unless-stopped` restarts the container that deploy already created.

## Production smoke test checklist

Run this on the VM after the first real deploy. Local results do not check the boxes.

- `https://sonyorum.notdepressed.dev/health` returns `{"status":"ok"}` through Cloudflare.
- The certificate name is `sonyorum.notdepressed.dev`.
- Two browsers on two networks create a room, the guest waits for approval, and both see their own hands.
- Refresh resumes the same seat.
- `GET /socket.io/?EIO=4&transport=polling` returns an Engine.IO open packet, and the game socket upgrades.
- A forged `X-Forwarded-For` or `CF-Connecting-IP` from outside Cloudflare does not change the rate-limit bucket.
- `/admin` login sets `Secure` on `sy_admin`. Logout makes the next report 401.
- Security headers are present on `/` and still present on `/health` and `/admin/api/`.
- HTML and `/admin/api/` send `no-store` or `no-cache`, not a long cache.
- `release.json` matches `docker compose exec app cat /app/RELEASE`.
- A dump restores into a new database and the counts match.
- `ss` or the cloud firewall shows 3001 and 5432 closed from the internet.
- HSTS is present only after the HTTPS check above, and only after the optional file was replaced.

## Analytics verification

GA4 and Cloudflare stay off when the build arguments are empty. The production image for the beta should be built that way.

The browser client sends `GET /g/collect`. That is not Google's documented Measurement Protocol (`POST /mp/collect` with an API secret) and it is not `gtag.js`. The compatibility note is in `docs/ANALYTICS_DESIGN.md`. Do not treat a local network request as proof that Google or Cloudflare stored the event.

OBS-002 stays open until a real property shows the payload. Before enabling either tool:

1. Turn off GA4 enhanced measurement. The client cannot turn it off.
2. Leave Cloudflare automatic injection off.
3. Accept consent. Confirm a page view uses `/a/<page_name>` and contains no room code, nickname, token, hand, or message.
4. Reject consent. Confirm later navigations add no collect request and the beacon frame is gone.
5. Open `/room/<code>` and `/admin`. Confirm no Google or Cloudflare request.
6. Change the theme and one seasonal setting. Confirm `theme_changed` and `appearance_setting_changed` carry only the allowlisted parameters.
7. In GA4 DebugView and the Cloudflare Web Analytics dashboard, confirm the provider shows that same page name. A browser request without a provider record does not close OBS-002.

## Known limitations

- One process. Horizontal scaling is unsupported.
- Migrations are forward only. Image rollback does not undo them.
- Deploy stops the current process before the new one listens. It is not zero-downtime.
- A `SIGKILL` or a dropped SSH session after that stop is not repaired by the deploy error trap. The pre-deploy dump is still the recovery point, and it is restored only into a new database name.
- Nginx reload is host-wide. `nginx -t` runs first. This deploy does not edit the other site's configuration.
- Offline mode never pulls. A missing local image fails before the app is stopped.
- The production workflow stays fail-closed until Phase B is installed and `SON_YORUM_DEPLOY_AUTHORIZATION=installed` is set. The workflow file does not enable required reviewers.
- Phase B requires a dedicated deployment service account and WIF binding to the approved production environment. This repository does not create or edit GCP IAM or WIF.
- An approved image runs application code and can read the production database credentials. The archive checksum does not prove who built the image.
- A `sha-<commit>` tag can be replaced in GHCR unless the package has immutable tags. The publish guard refuses that replacement from these workflows. A rebuild of the same commit can fail closed when the persisted image identity differs.
- The host-published proxy probe is the only peer measurement that can set `TRUSTED_PROXIES`. The gateway probe may fail while the port is bound to `127.0.0.1`.
- A `SIGKILL` or a power loss does not extend pause clocks for the gap before the next boot.
- The hand-rolled GA4 client can be ignored by Google. OBS-002 is open.
- Legal text is still a draft. Card text is still waiting for review.
- Host CPU, host memory, and a historical uptime percentage are not measured by the process.
- `e2-micro` is not sized by this repository.
- The Cloudflare IP file is a snapshot. Refresh it when Cloudflare changes the list.
- Local Nginx in `deploy/docker-compose.local-proxy.yml` is a lab proxy. It is not installed on the VM, and its HSTS mount is only there so the header can be observed. The file copied to the VM leaves HSTS off until the step above.

## Local verification record

Recorded on 13 December 2026 on a Windows machine with Docker Desktop 29.10.1 and Compose v5.8.1. Host Nginx is not installed. The proxy was `nginx:1.24-alpine`. This is not an Ubuntu deploy and not a cloud deploy.

- The production image built. The process user is `node` (uid 1000). PID 1 is `tini`. `/app/RELEASE` and `/app/web/release.json` both say `local`.
- `deploy/measure-proxy-peer.sh` printed `host-published 172.30.120.1` and `direct-container 172.30.120.3`. `TRUSTED_PROXIES` was set to `172.30.120.1`.
- Compose started PostgreSQL 17 and the app. Migrations `001_init`, `002_feedback`, and `003_analytics` are applied. `GET /health` inside the app container returned `{"status":"ok"}`.
- PostgreSQL has no published port. The app publish is `127.0.0.1:3001`. A development `tsx` process was already listening on `0.0.0.0:3001`, so a connection to the LAN address `192.168.1.173:3001` reached that process. Ports 5432, 8088, and 8443 were closed on that LAN address. Docker's own listeners for 3001, 8088, and 8443 were `127.0.0.1`.
- Nginx on `127.0.0.1:8088` served the frontend, `/room/6CVJKG`, `/health`, and `/admin/api/session`. Hashed `/assets/` used `Cache-Control: public, max-age=31536000, immutable`. HTML used `no-cache`. `/health`, `/admin/api/session`, and `/socket.io/` used `no-store`. The security headers, including the CSP, were present on those locations. The lab proxy mounts the HSTS file over the empty optional include, so the lab responses also sent `Strict-Transport-Security: max-age=15552000`. The file copied for the VM does not, until the HTTPS step in this guide.
- `nginx -t` passed for `sonyorum.bootstrap.conf` and `sonyorum.https.conf` inside `nginx:1.24-alpine`. A request to the HTTPS vhost from a non-Cloudflare peer returned 403, including when `CF-Connecting-IP` was set to `104.16.0.5`. Port 80 returned 301 for `/` and 404 for a missing ACME file. No request was sent from a published Cloudflare address, so the allow path is not verified.
- Socket.IO polling returned an Engine.IO open packet. A websocket-only client and a polling-only client both connected through Nginx.
- Two containers sent the same spoofed `X-Forwarded-For` and `CF-Connecting-IP` through Nginx. Each received `201,201,201,201,201,429`. A container that connected straight to the app address sent five requests with one spoofed address and a sixth with another. The sixth was `429`, so the spoof was ignored. The same rotation through the published port, whose peer is the measured gateway, returned six `201` responses, so that peer does trust the header.
- Two browser tabs created room `6CVJKG`, the guest waited, the host approved, and the game started. The host played one comment. The guest tab did not show that comment text. Reloading the host restored the same seat and the remaining hand. The settings panel opened and the Zümrüt theme set `data-theme` to `emerald`. After `SIGTERM` the container exit code was 0, the room row was still present, and both tabs returned to turn 1.
- Admin login over the lab HTTPS listener returned 200 with `sy_admin` marked `Secure` and `HttpOnly`. The session then returned 200, logout returned 200, and the next session and an unauthenticated overview returned 401.
- The backup was 33203 bytes and began with `PGDMP`. Restore into `son_yorum` was refused. Restore into `son_yorum_restore_drill` reproduced rooms 1, room events 6, command receipts 3, feedback 21, analytics rooms 1, analytics games 1, special stats 2, comment wins 0, tweet stats 1, and schema migrations 3. The production room count stayed 1. The drill database was then dropped.
- Idle container samples, not a load test: app 42.52 MiB and 0.04% CPU, PostgreSQL 76.21 MiB and 0.09% CPU, Nginx 12.55 MiB and 0.01% CPU. The Docker Desktop cgroup showed 1.916 GiB. These numbers do not say that an `e2-micro` is enough.
- Git Bash on this machine turned `ln -s` into a directory copy. `deploy/deploy.sh` stops if `current` is not a symlink, and it replaces that symlink with `mv -Tf`. The lab Nginx mount pointed at `releases/local` directly. An Ubuntu host still has to show that `current` is a symlink. The offline path was exercised with stubbed Docker in an Ubuntu 24.04 container, not on the Compute Engine VM.
- Empty analytics arguments are unset before the Vite build. The final image bundle `index-sOP7w9QJ.js` contains `measurementId:void 0` and no `G-` measurement id. The collect URL remains in the client source. No provider dashboard was checked. OBS-002 stays open. Image CSS is `index-BovvM4GC.css` at 41.71 kB. A host `pnpm build` is 160 bytes larger because Tailwind scans `bg-purple-600` in `themes.test.ts`, and the image does not copy test files.
- GHCR, Certbot, Cloudflare, and the Compute Engine VM were not used.

Quality gates on the application tree, before the final analytics `unset` lines: `pnpm format:check`, `pnpm lint`, and `pnpm typecheck` passed. `pnpm test` passed 59 files and 323 tests: engine 51 (7 files), content 7 (1), shared 10 (2), bots 8 (1), web 143 (27), server 104 (21). `pnpm build` passed. Web `index-DgkLiOUY.js` is 602.19 kB (gzip 181.41 kB), `AdminApp-MHMmTwa9.js` is 25.17 kB (gzip 7.39 kB), and `index-h9MA_CCC.css` is 41.87 kB (gzip 9.28 kB). The chunk-size warning remains. Server `dist/index.js` is 345.38 KB. `pnpm audit --prod` reported no known vulnerabilities. Compose config and both Nginx site files passed `nginx -t` in the 1.24 image. After the final Dockerfile edit the image was rebuilt, health returned 200, the release id still matched, and `contentSecurity.test.ts` passed again (6 tests). `pnpm exec prettier --check .` also passed on the final tree.
