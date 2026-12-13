# Son Yorum — Pre-beta production readiness audit

Date: 11 December 2026. Scope: the current implementation. This pass did not change application code, install packages, deploy, or open cloud resources. Gameplay, catalog, UI, themes, seasonal effects, animation, and audio were not reviewed for redesign.

Evidence labels:

- **Verified:** read in the current source, or observed in a command run during this audit.
- **Tested by the suite:** covered by an existing automated test that passed in this run. This audit did not add a new live attack.
- **Untested risk:** follows from the code, but this pass did not reproduce it on a running server.

## Repository preparation (13 December 2026)

The deployment files are now in the repository. Nothing was deployed to Google Compute Engine, GHCR, Certbot, or Cloudflare, and nothing was committed.

- DEP-001, repository half: `Dockerfile`, `docker-compose.production.yml`, `deploy/nginx/`, `deploy/deploy.sh`, and `.github/workflows/release-image.yml` exist. The image built locally, runs as `node` under `tini`, and carries the static client. Compose publishes the app on `127.0.0.1` only and does not publish PostgreSQL. The release workflow calls the existing quality gates and pushes immutable SHA and version tags. It does not deploy. The cloud half is not done.
- DEP-004: `deploy/backup.sh` writes a custom-format dump. A dump of the lab database restored into `son_yorum_restore_drill` with the same room, analytics, and feedback counts. Restore into `son_yorum` was refused. The drill database was then dropped.
- SEC-001, proxy half on this Docker network: the measured host-published peer was `172.30.120.1`. Two clients through Nginx kept separate feedback buckets despite a shared spoofed `X-Forwarded-For` and `CF-Connecting-IP`. A direct container peer did not get its spoof accepted. The published-port peer did, which is the trusted proxy path. The HTTPS vhost returned 403 for a non-Cloudflare peer, including a spoofed `CF-Connecting-IP`. No packet from a real Cloudflare address was sent.
- SEC-002: the local Nginx container sent CSP, `nosniff`, `Referrer-Policy`, `X-Frame-Options`, and `Permissions-Policy` on HTML, `/health`, `/admin/api/`, `/socket.io/`, and hashed assets. Nested locations include the header file. HSTS was present in the lab because that Compose file mounts it. The file shipped for the VM stays empty until HTTPS on the real name is confirmed.
- Admin cookie: a lab HTTPS login set `Secure` and `HttpOnly` on `sy_admin`. Logout and an unauthenticated overview returned 401.
- OBS-002 stays open. Empty analytics build arguments stay disabled. No GA4 or Cloudflare dashboard was checked.
- Analytics retention defaults to 365 days from `closed_at`. `ANALYTICS_RETENTION_DAYS` overrides it. Open rooms and rows inside the window stay. Feedback retention, room TTL, session lifetime, and backup retention are unchanged.

The sections below are the 11–12 December audit and its earlier remediations. Where they say the image, Nginx, backup, or security headers are absent, this section replaces that status. It does not replace the unverified cloud steps.

Idle samples on Docker Desktop, not a capacity test: app 42.52 MiB, PostgreSQL 76.21 MiB, Nginx 12.55 MiB. An `e2-micro` is not sized by this.

Quality gates on the application tree: format, lint, and typecheck passed. Tests: 59 files, 323 tests (engine 51, content 7, shared 10, bots 8, web 143, server 104). Build passed. Web `index-DgkLiOUY.js` 602.19 kB (gzip 181.41 kB), `AdminApp-MHMmTwa9.js` 25.17 kB (gzip 7.39 kB), CSS `index-h9MA_CCC.css` 41.87 kB (gzip 9.28 kB). Server `dist/index.js` 345.38 KB. `pnpm audit --prod` reported no known vulnerabilities. That run was before the Dockerfile stopped exporting empty analytics arguments into the Vite build. The image was rebuilt after that edit. `/app/RELEASE` and `release.json` both read `local`, the bundle is `index-sOP7w9QJ.js` with `measurementId:void 0`, and `/health` returned 200. Image CSS is `index-BovvM4GC.css` at 41.71 kB. The host `pnpm build` CSS is 41.87 kB because Tailwind also reads `bg-purple-600` inside `themes.test.ts`. The image does not copy test files. After the retention default moved to 365 days, the same gates passed again: 59 files, 323 tests, with the same web and server bundle sizes.

## Remediation status (11 December 2026)

REL-001, SEC-001, SEC-004, and DEP-002 were implemented after the audit below. The original finding text is kept. These four status lines replace it where they disagree.

- REL-001: `createPool` listens for idle-client errors and logs a sanitized line. A test terminates one idle backend, then `GET /health` returns 200 and a later `SELECT 1` succeeds. The Postgres server process was not stopped.
- SEC-001: `X-Forwarded-For` is used only when the TCP peer is in `TRUSTED_PROXIES`. Tests cover trusted proxies, untrusted peers, spoofed headers, malformed addresses, IPv6, and separate rate-limit buckets. No request was sent through Nginx or Cloudflare.
- SEC-004: `pnpm-workspace.yaml` pins `ws` to `8.23.1`. `engine.io-client` now uses that version. `pnpm audit --prod` reports no known vulnerabilities.
- DEP-002: A production build with an empty `VITE_SERVER_URL` uses the page origin. `http://localhost:3001` is not in `apps/web/dist`. A configured local address fails the production build. The dev server still defaults to `http://localhost:3001`.

SEC-002, DEP-001, and DEP-004 are unchanged. A process supervisor is still outside the repo. The analytics foundation below covers OBS-001 and the data-collection parts of OBS-003 and OBS-004. The external-analytics section after it prepares optional GA4 and Cloudflare measurement. OBS-002 stays open. The admin dashboard section after that is the authenticated read-only UI. Production Nginx, the Secure cookie behind TLS, and provisioning `ADMIN_TOKEN` on a host are still part of DEP-001.

## Analytics foundation (11 December 2026)

First-party measurement now lives in the existing Node process and PostgreSQL database. No Redis, Prometheus, Grafana, Google Analytics 4, Cloudflare Web Analytics, admin UI, or new dependency was added. Gameplay, catalog, authorization, reconnect, bots, timers, themes, animation, audio, and the player-facing UI were not changed. Nothing was deployed or committed.

Migration `003_analytics` is forward-only and is not a backfill. It adds `analytics_rooms`, `analytics_games`, `analytics_special_stats`, `analytics_comment_wins`, and `analytics_tweet_stats`. The room identity is the internal room UUID. The game identity is a new UUID per start, unique on `(room_id, ordinal)`. A rematch adds a game and keeps the room row. There is no foreign key to `rooms`, so room deletion does not remove the analytics. Child rows cascade only from the analytics tables.

A room insert, a successful command, and a room deletion write analytics in the same transaction. A thrown analytics statement rolls the room change back. Rejected commands and stored `commandId` replays do not add counts. Rooms that have no analytics row are skipped. Closed analytics rooms are deleted after `ANALYTICS_RETENTION_DAYS` (default 365, minimum 1), counted from `closed_at`. Open rooms are kept.

Durable reports, with formulas in `docs/ANALYTICS_DESIGN.md`:

- Rooms: created, multiplayer, solo, open rooms, waiting lobbies, games per room, multiplayer peak seated-human size (average, median, mode, maximum, distribution 2–16), humans at game start, lobby wait, and the five-step multiplayer funnel. Pending lobbies stay out of the abandonment denominator. A lobby that never starts is not an abandoned game.
- Games: started, completed, abandoned, ongoing, human and bot counts, starting and peak players, wall-clock duration including pause, abandoned duration including the empty-room TTL, time to first finish, rounds, duration by starting player count, completion and abandonment rates, rematch count and rate, solo preferences, and the three timer settings.
- Cards: raw and effective special use, Retweet attribution, dealt and drawn copies, catalog submissions and wins, the exact winning catalog id or a custom marker, Flood's chosen instance, tweet presentations and trend replacements, attack chain length and penalty, Linç Savar cancellations, and Son Yorum opportunities, calls, misses, and penalties. Keyboard text is not stored.

`OperationalMetrics` keeps sockets, connected seated humans, room gauges, reconnects, unexpected disconnects, accepted and rejected commands, internal errors, a fixed latency histogram, process CPU and memory, node-pg pool utilization, and process uptime. `serviceAvailabilityPercent`, `hostCpuPercent`, and `hostMemoryBytes` are null. Process uptime is not a historical availability percentage. Counters reset on restart. No database row is inserted to time a command.

The report methods are `AnalyticsStore.roomReport`, `gameReport`, and `cardReport`, plus `OperationalMetrics.snapshot`. They are not exposed on HTTP or Socket.IO. `GET /analytics` returns 404.

Overhead, from the code path, not from a load test: each committed command adds a few updates in the transaction it already opens. A game commit also upserts the specials, wins, and tweet rows that changed. The histogram is 14 fixed buckets.

Verified by the server suite on PostgreSQL: room milestones and the funnel, pending lobbies, multiplayer size, bot and pending exclusion, late join, reconnect, rematch without a second room, duplicate command ids, stale versions, rejected commands, completion, abandonment, lobby close, shutdown without abandonment, deletion without losing analytics, restart without a second count, the Flood winning instance, custom-text privacy, Retweet attribution, Son Yorum, empty ranges, mode filters, bounded metrics, and a rolled-back transaction. The existing gameplay and authorization tests passed in the same run.

Not verified: a browser pass, a load test, a real proxy, SIGKILL, host or container resources, and pause-excluded duration. The last is unavailable because pause time is not accumulated. Acquisition can miss a special drawn and spent in one commit with more than one drawer. A last-card Retweet with nothing to copy is not counted. A mutation for a missing room or a member who already left is not in the command totals.

Changed files: `apps/server/src/analytics/` (`attack.ts`, `contract.ts`, `operational.ts`, `project.ts`, `rates.ts`, `read.ts`, `report.ts`, `store.ts`, and their unit tests), `apps/server/test/analytics.test.ts`, `apps/server/src/persistence/migrations.ts`, `apps/server/src/persistence/store.ts`, `apps/server/src/rooms/manager.ts`, `apps/server/src/transport/socket.ts`, `apps/server/src/server.ts`, `apps/server/src/config.ts`, `apps/server/src/config.test.ts`, `.env.example`, and `docs/ANALYTICS_DESIGN.md`.

Quality gates on this Windows machine, from the repository root, with PostgreSQL available for the server tests:

| Command | Result |
| --- | --- |
| `pnpm format:check` | Passed. |
| `pnpm lint` | Passed. `eslint .` reported no findings. |
| `pnpm typecheck` | Passed for engine, content, shared, bots, web, and server. |
| `pnpm test` | Passed. 53 files, 281 tests. Engine 51 (7), content 7 (1), shared 10 (2), bots 8 (1), web 124 (25), server 81 (17). |
| `pnpm build` | Passed. Web `index-D6H4bwTS.js` 586.73 kB, gzip 176.45 kB. CSS `index-jjBUHWhq.css` 41.21 kB, gzip 9.15 kB. The chunk-size warning and the extensionless Vite config warning remain. Server `dist/index.js` 324.78 KB. |
| `pnpm audit --prod` | Passed. No known vulnerabilities. |

## External analytics preparation (11 December 2026)

Optional browser measurement was added after the foundation above. `ANALYTICS_RETENTION_DAYS` now defaults to 365. No admin dashboard, deploy, cloud resource, commit, or new dependency.

First-party corrections, in `apps/server/src/analytics/read.ts` and `report.ts`:

- `multiplayerRoomSize` remains the all-created multiplayer cohort.
- `startedMultiplayerRoomSize` is that cohort limited to rooms with `first_game_started_at`. It is the primary room-size KPI for a future dashboard.
- The funnel is unchanged. `pendingLobbies` and `closedWithoutStarting` stay separate.
- `rematchCount` is still the raw count of games with `ordinal > 1`.
- `rematchRate` is `completedFollowedByRematch / completed`, at most 1, and null when nothing completed. `funnel.completedToRematch` remains the room-level rate.
- A server test covers an August window where the raw rematch count is 2 and the rate stays 1.

GA4 is configured only by `VITE_GA_MEASUREMENT_ID`. A missing or invalid id, and development or test mode, leave it off unless `VITE_ANALYTICS_FORCE=true`. The client does not load `gtag.js`. It sends `GET https://www.google-analytics.com/g/collect` after consent, with a fixed page location `{origin}/a/{page_name}` and an allowlist of event names and parameters. The client id lives in memory for the page load and is not stored. `/admin` and `/dev` send nothing. Event names, the parameter allowlist, consent, CSP, and the GA4 property setting (enhanced measurement must be turned off) are in `docs/ANALYTICS_DESIGN.md`.

Cloudflare uses `VITE_CF_WEB_ANALYTICS_TOKEN`. The beacon is not loaded on `/room`, `/admin`, `/dev`, unknown paths, or any URL whose query contains `code=`. Elsewhere it is one sandboxed `srcdoc` frame with `spa: false` and `referrerpolicy=no-referrer`. Automatic dashboard injection must stay off. Cloudflare's documentation, checked 11 December 2026, does not offer a path-redaction API.

Consent is a Turkish banner plus the same two buttons in settings. Accept and reject use `btn-quiet`. Withdrawal stops further hits, removes the frame, and expires `_ga` cookies. A request already in flight cannot be recalled. Reloading is the certain stop after a third-party script has started. The privacy page describes this and does not claim legal compliance.

Browser inspection on `vite preview` with test values `G-TESTMEASURE1` and `cfTestToken012345`, forced on for that build only:

- **Verified in the browser resource timeline:** before consent, the only requests were the app CSS and JS. After consent, the collect URLs were `appearance_preferences` (midnight, snow/lights/decor/sound off, motion on, volume medium, matches defaults, snapshot yes) and `page_view` with `dl` `http://127.0.0.1:4175/a/home`. A later private navigation sent `page_name=play` at `/a/play` and then `join_room` at `/a/join_room`. The address bar was `/join?code=K7M2QX`. Those collect URLs did not contain `K7M2QX`. Changing the theme and snow sent `theme_changed` (`emerald`, snapshot no) and `appearance_setting_changed` (`snow=on`, snapshot no). After rejection, opening `/rules` added no new page view and the frame count was 0.
- **Verified in the DOM:** the Cloudflare frame id was `sy-cf-frame`, sandbox `allow-scripts`, referrer policy `no-referrer`, and the srcdoc named `beacon.min.js` with `spa: false` and no `/room/` path. The frame was absent on the private route and on `/join?code=`.
- **Not verified:** Google or Cloudflare accepting or storing those hits. The beacon request body inside the opaque frame was not visible on the parent resource timeline. The final `pnpm build` below was made without the test variables. `index-BfkqEWmc.js` does not contain `G-TESTMEASURE1` or `cfTestToken012345`.

OBS-002 stays open because a real provider payload has not been confirmed.

Quality gates on this Windows machine, from the repository root, after the type fixes, with PostgreSQL available:

| Command | Result |
| --- | --- |
| `pnpm format:check` | Passed. |
| `pnpm lint` | Passed. `eslint .` reported no findings. |
| `pnpm typecheck` | Passed for engine, content, shared, bots, web, and server. |
| `pnpm test` | Passed. 54 files, 296 tests. Engine 51 (7), content 7 (1), shared 10 (2), bots 8 (1), web 138 (26), server 82 (17). |
| `pnpm build` | Passed. Web `index-BfkqEWmc.js` 600.14 kB, gzip 180.54 kB. CSS `index-ClX5a8I8.css` 41.39 kB, gzip 9.19 kB. The chunk-size warning and the extensionless Vite config warning remain. Server `dist/index.js` 325.37 KB. |
| `pnpm audit --prod` | Passed. No known vulnerabilities. |

## Admin dashboard (12 December 2026)

The dashboard is `/admin` in the existing React app and `/admin/api` on the existing Node process. No analytics server, database, or dependency was added. Player-facing screens and gameplay were not changed. Nothing was deployed or committed.

`ADMIN_TOKEN` is server-only. Blank disables the route with the same 404 shape as an unknown URL. A shorter token refuses startup. Login compares SHA-256 digests with `timingSafeEqual`. The session cookie `sy_admin` is HttpOnly, `SameSite=Strict`, `Path=/admin`, two hours, and `Secure` only when `NODE_ENV=production`. Login CSRF uses `sy_csrf` plus a server-side record. Logout and state-changing login require the matching header. Login is five attempts per IP per minute. Every report checks the session. A room reconnect token does not. Responses are `Cache-Control: no-store` and an allowlisted JSON body. Readers still do not join `rooms` or read snapshots.

The UI has Genel, Odalar, Oyunlar, Kartlar, Görünüm, Sistem, and Geri bildirim. Primary room size is `startedMultiplayerRoomSize`. All-created multiplayer size is separate. Game `rematchRate` stays bounded. Appearance percentages are an unavailable state plus a link to Google Analytics. System gauges poll every 15 seconds only while that section is mounted, and the timer is cleared on leave. Process CPU is labeled as process CPU. Host CPU and service availability stay null. Feedback is paginated and read-only. Custom comment text is not stored and is not rendered.

Unavailable on purpose: per-comment submission rank, per-tweet replacement rank, pause-excluded duration, a combined visitor total, and GA4 Data API figures. No Data API credential was added.

Local browser smoke, after one solo game recorded by the running server: the last-7-days UTC window showed 1 created room, 1 started solo game, 0 completed, 1 ongoing, average 2 bots, normal difficulty, normal speed, and unlimited timers. Those counts matched `analytics_rooms` and `analytics_games`. The multiplayer filter showed 0 started games. The admin JSON did not contain the nickname or the room code. Logout returned the login form, and the next overview request was 401 with only `{ "error": "unauthorized" }`. At 360 CSS pixels the report grid was one column. Leaving Sistem left the `/admin/api/system` request count unchanged for 16 seconds. The admin document sent no request to `google-analytics.com` or `cloudflareinsights.com`.

OBS-002 stays open. This smoke did not observe a provider payload.

Quality gates for this pass are in `PROJECT_STATUS.md`. They were run after the dashboard code, including the timer-receiver fix.

## 1. Executive summary

The paragraphs in this section are the original audit. Later remediation, including REL-001 and the analytics foundation above, replaces them where they disagree.

The game server is one Node process. Rooms are authoritative, commands for a room run one at a time, successful writes commit the snapshot, events, and command receipt together, and a hand is sent only to its owner. Reconnect tokens are random and stored as SHA-256 hashes. That core can carry a small private beta on a single low-resource VM.

The repository is not yet deployable in the intended shape. It contains a Postgres-only Compose file and a GitHub Actions check workflow. There is no application image, no Nginx config, no Certbot or Cloudflare config, and no publish step to GitHub Container Registry. A production web build calls `http://localhost:3001` unless `VITE_SERVER_URL` is set when the client is built. Behind Cloudflare’s proxy, create/join/resume limits all key off the proxy’s TCP address, so the whole beta shares one bucket. The Postgres pool has no idle-client error listener; on a single process that can end the beta. There is no backup job. Feedback rows store an optional email address.

Analytics can live in the same Postgres database. `room_events` already records starts, finishes, specials, and revealed comments, and `members[].bot` distinguishes bots. Sweeping a room deletes that history. Live presence exists only in memory. Google Analytics 4 and Cloudflare Web Analytics will record room codes if they receive `/room/:code/...` as the page path. Custom keyboard text and hands must stay out of both tools and out of any admin page.

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` passed on this machine. `pnpm audit --prod` reported one high advisory, in the browser package’s Node WebSocket fallback. The server’s `ws` copy is already on a patched version.

## 2. Current architecture and deployment readiness

Verified layout:

- `apps/web` is a Vite/React client. Production output is static files in `apps/web/dist`. The socket URL is `import.meta.env.VITE_SERVER_URL`, and the fallback is `http://localhost:3001` (`apps/web/src/game/serverUrl.ts`).
- `apps/server` is a Node HTTP server with Socket.IO on the same port. `GET /health` and `POST /feedback` are the only HTTP routes (`apps/server/src/app.ts`). Startup runs SQL migrations, then listens (`apps/server/src/server.ts`, `apps/server/src/index.ts`).
- Room authority, queues, timers, and bots live in `RoomManager` (`apps/server/src/rooms/manager.ts`). The pure rules live in `packages/engine`.
- Postgres holds `rooms.snapshot` (the full private room, including hands and token hashes), `room_events`, `command_receipts`, and `feedback` (`apps/server/src/persistence/migrations.ts`).
- `docker-compose.yml` runs only `postgres:17-alpine`, binds `127.0.0.1:${POSTGRES_PORT:-5432}`, and stores data in the named volume `postgres-data`.
- `.github/workflows/ci.yml` runs the five quality gates against a throwaway Postgres service. It does not build or push an image.

The process model that is safe for the first beta is one server process and one Postgres instance on one VM. A second server process would load the same room into a second memory map and schedule its own timers. The snapshot update is optimistic (`WHERE version = $previous`), so the second writer fails, but both would still be trying to play. Nothing in the repo configures sticky sessions or a leader lock.

Readiness against the stated environment:

| Intended piece | In the repo today |
| --- | --- |
| Compute Engine, Ubuntu, one small VM | No image, no systemd unit, no install guide for Node 24. `engines.node` is `>=24`. |
| Docker Compose | Postgres only. The app is not a service. |
| Nginx and Certbot | No config. WebSocket upgrade, `CF-Connecting-IP`, and security headers are unspecified. |
| Cloudflare DNS and proxy | No origin or cache rules. Client IP is not read from Cloudflare. |
| GitHub Actions and GHCR | CI checks only. No registry login, Dockerfile, or tagged image. |
| Postgres with a persistent volume | The local Compose volume exists. No production Compose and no backup command. |
| Health check | `GET /health` runs `SELECT 1` and returns `{ "status": "ok" }` or 503. There is no separate readiness route. |

## 3. Security findings

Controls that are in place and were verified in source:

- Socket mutations require an in-memory session. Pending members can leave and cannot play (`apps/server/src/transport/socket.ts` lines 145–155, `apps/server/src/rooms/manager.ts` lines 319–321).
- Host actions check the owner: approve, reject, settings, transfer, start, rematch (`apps/server/src/rooms/logic.ts`). `chooseWinner` also checks `command.actorId !== state.ownerId` in the engine (`packages/engine/src/reducer.ts` lines 277–279). Tested by the server suite, including a non-host choose attempt in `apps/server/test/game.test.ts`.
- Public projections expose hand counts, not cards. Revealed comments are included only when `phase === 'EVALUATION'`. The keyboard draft is on the private view of the player who is typing (`packages/engine/src/selectors.ts` `toPublicView` and `toPrivateView`). `RoomManager.broadcast` emits `game:privateState` only for that member (`apps/server/src/rooms/manager.ts` lines 479–498).
- Nicknames reject control characters and cap graphemes at 16. Keyboard submit rejects control characters and caps at 280 graphemes. Socket payloads are strict Zod objects. Socket.IO `maxHttpBufferSize` is 16 KiB. Feedback bodies over 8 KiB are destroyed (`packages/shared/src/validation.ts`, `packages/shared/src/contracts.ts`, `apps/server/src/app.ts` lines 5 and 30–40).
- Card titles and custom keyboard text are React text nodes (`{title}`, `{body}` in `apps/web/src/game/table/PlayingCard.tsx`). A search of `apps/web/src` found no `dangerouslySetInnerHTML`.
- SQL uses bound parameters, including JSON snapshots. A search found no concatenated user input in queries.
- Reconnect tokens are 32 random bytes, compared as SHA-256 with `timingSafeEqual`. The plaintext token is not written to Postgres (`apps/server/src/security/tokens.ts`, `apps/server/src/rooms/types.ts`). The browser keeps it in `sessionStorage` (`apps/web/src/game/session.ts`).
- Socket errors return `INTERNAL_ERROR`. Health and feedback failures do not return the database message (`apps/server/src/transport/socket.ts` lines 78–85, `apps/server/src/app.ts`).
- `.env` is gitignored. `.env.example` has a local-only placeholder password. The CI database password is a workflow secret for the ephemeral service, not an application credential.
- `/dev/sounds` and `/dev/game-feel` are registered only when `import.meta.env.DEV` is true (`apps/web/src/App.tsx` lines 34–44). The production bundle built in this audit does not contain `dev/sounds` or `Ses laboratuvarı`.

### SEC-001 — Rate limits use the TCP peer, not the player

**Status: application fix landed. Proxy path not verified.** `resolveClientIp` ignores `X-Forwarded-For` unless the immediate peer is listed in `TRUSTED_PROXIES`. The required Nginx and Cloudflare settings are in the README. This audit did not send traffic through either.

- Severity: High.
- Blocks the private beta: Yes, if Cloudflare’s proxy (orange cloud) is enabled before this is fixed. DNS-only does not have this failure.
- Evidence: Verified. `socket.handshake.address` keys create, join, resume, and solo (`apps/server/src/transport/socket.ts` lines 47–48 and 66–76). `req.socket.remoteAddress` keys feedback (`apps/server/src/app.ts` line 96). A repository search found no `X-Forwarded-For`, `CF-Connecting-IP`, or `trust proxy`.
- Risk: Every browser connection arrives from Nginx or Cloudflare. One shared bucket of `ENTRY_REQUESTS_PER_MINUTE` (default 60) then limits the whole beta. One guest can also consume it. The opposite mistake, trusting a spoofable forwarding header on a port that is open to the internet, would let a client pick their own bucket.
- Remediation: Keep the Node port bound to localhost. In Nginx, set the real client address from `CF-Connecting-IP` only when the peer is a Cloudflare range, and pass that address in a header the app reads. Reject the header when the peer is not the proxy. Do not put the raw Node port on a public interface.
- Verification: From two different networks, through the proxy, confirm the limiter keys differ. From the public internet, confirm a forged `CF-Connecting-IP` does not change the key.

### SEC-002 — No security headers on the HTTP server

- Severity: Medium.
- Blocks the private beta: Yes, until the proxy in DEP-001 adds them. The Node process itself should stay private.
- Evidence: Verified. `sendJson` sets `content-type` only (`apps/server/src/app.ts` lines 15–17). `apps/web/index.html` has no Content-Security-Policy. CORS is an allow-list and is applied only to `/feedback`. An empty `CORS_ORIGINS` makes Socket.IO use `origin: false` (`apps/server/src/transport/socket.ts` line 43), which refuses browser origins rather than reflecting them.
- Risk: A future XSS bug would have no CSP to limit it. Browsers will not send HSTS, `nosniff`, or a strict referrer policy unless Nginx adds them. Room codes are in the path, so a loose referrer sends the code to third parties.
- Remediation: Add the headers on Nginx: HSTS after certificates work, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and a CSP that allows the game origin, the socket origin, and the analytics hosts that are actually used. Cache-bypass `/socket.io/` and `/health`.
- Verification: Response headers on `/` and `/health` after the proxy is in place. A room URL’s `Referer` on a cross-site request should not include the code.

### SEC-003 — Reconnect token is readable by any script on the origin

- Severity: Medium.
- Blocks the private beta: No. There is no stored XSS in the current renderer.
- Evidence: Verified. `saveSession` writes the token to `sessionStorage` (`apps/web/src/game/session.ts` lines 5–7). Resume replaces any older socket for that member (`apps/server/src/rooms/manager.ts` lines 794–806, detach reason `replaced`).
- Risk: An XSS bug, or a malicious script later added to the page, can copy the token and take that seat until the room ends. The token does not grant other rooms. It is not an HttpOnly cookie, so a cookie flag would not match the current design.
- Remediation: Keep rendering user text as text. When CSP lands, disallow unexpected script hosts. Do not also put the token in `localStorage` or in the URL.
- Verification: Existing reconnect test T18. A manual check that the play URL contains the room code and not the token.

### SEC-004 — Vulnerable `ws` in the web client’s Node fallback

**Status: remediated.** The workspace override forces `ws@8.23.1` for `engine.io-client` as well as the server. `pnpm audit --prod` after the lockfile update found no known vulnerabilities. No other package was upgraded.

- Severity: Medium for this deployment. The advisory itself is high.
- Blocks the private beta: No, for browser players. Yes, before exposing a Node socket client that uses this package.
- Evidence: Verified by `pnpm audit --prod` in this run. Advisory GHSA-37g9-w4hg-h9qr, `ws` `>=8.0.0 <8.23.0`, path `apps/web > socket.io-client > engine.io-client > ws`. The lockfile resolves that edge to `ws@8.21.3` (`pnpm-lock.yaml`, `engine.io-client@6.6.8`). The server edges resolve to `ws@8.23.1` (`engine.io@6.6.13` and `socket.io-adapter@2.5.9`), which is in the patched range. This pass did not inspect whether Vite leaves the Node `ws` module out of the browser bundle.
- Risk: The published issue is memory growth from automatic pong responses. The production server is on the patched copy. Browser games use the platform WebSocket. The vulnerable copy matters for Node clients and for whatever the bundler keeps.
- Remediation: Upgrade `socket.io-client` to a release whose `engine.io-client` depends on `ws` `>=8.23.0`, then re-run `pnpm audit --prod`. Do not treat the server as unpatched.
- Verification: `pnpm why ws` shows no `8.21.x` under `apps/web`, and `pnpm audit --prod` is clean.

### SEC-005 — Keyboard drafts accept a wider string than a submitted comment

- Severity: Low.
- Blocks the private beta: No.
- Evidence: Verified. `game:saveKeyboard` accepts any string up to 1600 characters (`packages/shared/src/contracts.ts` line 146). `game:submitKeyboard` requires 1–280 graphemes and rejects control characters (lines 113–120 and 145). The draft is on the private view until submit. After a legal submit, evaluation shows it as text.
- Risk: A connected player can store a large draft, including control characters, inside the room snapshot until they submit or the room is deleted. They cannot bypass the submit limit. React still escapes the string.
- Remediation: Validate drafts with the same control-character rule and a cap at least as tight as 280 graphemes, after the beta if it is not worth a contract change now.
- Verification: A unit test that a control character is rejected by `game:saveKeyboard`.

### SEC-006 — Room codes are unguessable for a single client, and a guess only creates a pending request

- Severity: Informational.
- Blocks the private beta: No.
- Evidence: Verified. The alphabet has 31 characters and the code is 6 characters (`packages/shared/src/validation.ts` lines 5–7): 31^6 = 887,503,681 codes. `requestJoin` refuses solo rooms, caps seated players at 16, and caps pending requests at 16 (`apps/server/src/rooms/logic.ts` lines 40 and 173–185). Entry is also rate limited per TCP peer (SEC-001).
- Risk: A distributed guesser can annoy a known room until its pending list is full. Guessing does not reveal a hand or approve a seat. The host must approve.
- Remediation: No change required for the beta. After SEC-001, the per-IP cap is what makes guessing expensive.
- Verification: Existing lobby tests for a full pending list and for solo privacy.

### SEC-007 — Postgres snapshots are the full private game

- Severity: Informational.
- Blocks the private beta: No, while port 5432 stays on localhost and the volume is not published.
- Evidence: Verified. `rooms.snapshot` is the whole `RoomSnapshot`, and members include `tokenHash` (`apps/server/src/persistence/store.ts` lines 25–30). Compose publishes Postgres on `127.0.0.1` only (`docker-compose.yml` lines 9–10).
- Risk: Anyone who can read the database can read hands, custom comments, nicknames, and token hashes. Hashes are not reversible. Publishing 5432, or reusing `change-me-local-only` on a reachable database, turns that into a direct leak.
- Remediation: Keep Postgres on the VM’s localhost. Use a unique password that is not the example. Do not add a dashboard query that returns `snapshot` to a browser.
- Verification: From outside the VM, port 5432 is closed. `ss` or the cloud firewall shows it.

## 4. Reliability findings

Controls verified in source and covered by the current suite:

- Each room has a promise queue (`apps/server/src/rooms/manager.ts` lines 848–855). A repeated `commandId` returns the stored receipt (lines 288–293). A mismatched `expectedVersion` returns `STALE_VERSION` (lines 294–296). Tested by T21 in `apps/server/test/game.test.ts`.
- `RoomStore.save` updates the snapshot only when the version matches, then inserts events and the success receipt, in one transaction (`apps/server/src/persistence/store.ts` lines 57–90).
- Graceful `close()` marks every room empty, waits for room queues, and the durability tests restore the same hand. A finite turn timer still has its remaining time after a graceful restart whose test clock jumped 20 seconds (`apps/server/test/connection.test.ts`, “preserves a finite timer across a graceful server restart”). `shiftClocks` moves the engine clocks by the paused interval (`packages/engine/src/lifecycle.ts` lines 113–128).
- `SIGINT` and `SIGTERM` call `server.close()` and then `pool.end()` (`apps/server/src/index.ts` lines 10–17).
- Empty rooms are deleted after `ROOM_TTL_MS` (default 2 hours). The TTL test passed in this suite. Feedback older than 365 days is deleted on the same sweep (`apps/server/src/persistence/feedback.ts`).
- The pool allows 10 connections (`apps/server/src/persistence/db.ts` line 6). One small beta does not need more.
- Evaluation does not auto-select a winner: `autoActionFor` returns null for `evaluation` (`packages/engine/src/lifecycle.ts` lines 103–110).

### REL-001 — An idle Postgres error can exit the only process

**Status: remediated and tested for one terminated backend.** The pool error listener keeps the process up. The test does not stop Postgres itself, and nothing in the repo restarts Node after a fatal exit.

- Severity: High.
- Blocks the private beta: Yes.
- Evidence: Verified that no listener exists. `createPool` returns `new pg.Pool({ connectionString, max: 10 })` and nothing calls `pool.on('error', ...)` (`apps/server/src/persistence/db.ts` lines 4–7). A search of `apps/server/src` found no pool error handler. Untested risk: this pass did not kill an idle backend connection. `node-pg` emits `error` for an idle client after a network break or a restart of Postgres. Node’s default for an `error` event with no listener is to throw and end the process.
- Risk: On a small VM, Postgres or the network path will drop idle connections. The beta is one process. A crash stops timers, drops sockets, and depends on something outside the repo to start Node again. Graceful recovery only happens if that restart runs.
- Remediation: Listen for the pool `error`, log the message, and keep the process up. Add a process supervisor (`restart: unless-stopped` or systemd) so a real fatal error still comes back. Add a test or a manual check that closing an idle backend does not exit the process.
- Verification: With the server running, terminate one idle Postgres backend and confirm the process is still serving `/health`.

### REL-002 — A hard crash does not freeze clocks for the gap before the next boot

- Severity: Medium.
- Blocks the private beta: No, if deploys use SIGTERM and the process is restarted by a supervisor. The graceful path is tested.
- Evidence: Tested by the suite for `server.close()`, which calls `markAllEmpty` before exit (`apps/server/src/rooms/manager.ts` lines 881–882). The next boot only fills `empty_since` where it is still null (`apps/server/src/persistence/store.ts` lines 114–116). Untested risk: a `SIGKILL` or power loss skips `markAllEmpty`. The gap from the kill until the next process starts is not added to the pause, so a deadline that fell during that gap can fire on the first unpause.
- Risk: Players can return to a turn that already expired if the VM was killed and stayed down. A normal deploy does not hit this.
- Remediation: Run under a supervisor that sends SIGTERM and restarts. Accept the kill gap for the beta, or record a heartbeat timestamp so the next boot can pause from the last heartbeat.
- Verification: The existing graceful timer test. A separate kill-and-boot check only if that gap becomes a product promise.

### REL-003 — A room with one connected person never reaches the TTL

- Severity: Medium.
- Blocks the private beta: No, at the expected size.
- Evidence: Verified. `empty_since` is set when the connected set becomes empty, and cleared when someone arrives at an empty room (`apps/server/src/rooms/manager.ts` lines 261–263 and 825). Sweep deletes rows whose `empty_since` is older than the TTL (`apps/server/src/persistence/store.ts` lines 123–128). A lobby or a paused game with one tab open stays in memory and in Postgres. `command_receipts` and `room_events` grow until that delete. There is no cap on loaded rooms.
- Risk: Abandoned tabs on a small VM hold full deck snapshots. A long-lived room accumulates receipts. This is small for a handful of friends and unbounded if a tab is left open for weeks.
- Remediation: After the beta, expire rooms that stay paused or in the lobby without a second human. Until then, the 2-hour empty TTL is enough for tabs that actually close.
- Verification: Open one lobby client, wait longer than `ROOM_TTL_MS`, and confirm the room still resumes. Then disconnect and confirm sweep removes it. The second half already has a test.

### REL-004 — Two server processes are not a supported deployment

- Severity: High if more than one process is started. Informational for a single process.
- Blocks the private beta: No, on one process. Yes, for any Compose `replicas` greater than 1.
- Evidence: Verified. Rooms, sockets, and timers are process memory (`apps/server/src/rooms/manager.ts` lines 100–102 and 728–747). The database version check prevents a silent double write (`apps/server/src/persistence/store.ts` lines 66–71). A conflict reloads and then throws, and the socket layer turns that into `INTERNAL_ERROR` (`apps/server/src/rooms/manager.ts` lines 370–372, `apps/server/src/transport/socket.ts` lines 82–84).
- Risk: Two containers would each run bots and timers for the same room. Players would see failed commands and duplicated bot moves.
- Remediation: Pin the beta to one server container. Do not scale out until a single owner process is an explicit design.
- Verification: Deploy config shows one replica. A second local process against the same database should be treated as a failed experiment, not a beta topology.

### REL-005 — Failed command receipts are written outside the snapshot transaction

- Severity: Low.
- Blocks the private beta: No.
- Evidence: Verified. A rejected mutation calls `saveReceipt` on its own (`apps/server/src/rooms/manager.ts` lines 298–304). A crash after the rejection and before that insert lets the same `commandId` run again. The command was rejected, so it did not change the snapshot. Successful commands are inside the transaction.
- Risk: A retried invalid command runs twice. It still cannot apply twice.
- Remediation: Leave it for after the beta.
- Verification: Existing idempotency test for a successful command. A crash between reject and receipt was not reproduced.

## 5. Deployment findings

### DEP-001 — The intended production stack is not in the repository

- Severity: High.
- Blocks the private beta: Yes.
- Evidence: Verified by the file tree. `docker-compose.yml` defines `postgres` only. There is no Dockerfile. `.github/workflows/ci.yml` checks out, installs, and runs the five gates. There is no Nginx, Certbot, or GHCR workflow. `httpServer.listen(config.port)` does not pass a host (`apps/server/src/server.ts` line 66), so Node listens on all interfaces when it is started directly.
- Risk: A first deploy will be invented on the VM. That is where the public port, the WebSocket proxy, and the certificate usually go wrong. Socket.IO needs an HTTP upgrade on `/socket.io/` and must not be buffered or cached.
- Remediation: Add an app image based on Node 24 that runs `node apps/server/dist/index.js` with `--env-file` or an equivalent environment. Publish it to GHCR from the existing workflow, tagged with the git SHA. Extend Compose with one app service, `restart: unless-stopped`, the Postgres volume, and no published database port. Put Nginx on 80/443, proxy the app on localhost, forward WebSocket upgrades, and obtain the certificate with Certbot. Do not publish port 3001 on the public interface.
- Verification: A local Compose stack serves the static client and a socket round-trip through Nginx. `GET /health` through the proxy returns `ok`. The cloud firewall shows 22, 80, and 443 only.

### DEP-002 — The production client defaults to localhost

**Status: remediated.** An empty production setting is the page origin. A production `VITE_SERVER_URL` of localhost, `127.0.0.1`, or `::1` throws during `vite build` and inside `productionServerUrl`. The built `index-D6H4bwTS.js` does not contain `localhost:3001`.

- Severity: High.
- Blocks the private beta: Yes, for any build that forgets the variable.
- Evidence: Verified. `export const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001'` (`apps/web/src/game/serverUrl.ts`). Vite inlines that value at build time (`apps/web/vite.config.ts` has no runtime substitute). The README already says the same thing.
- Risk: A correctly deployed API still looks dead because every browser calls the guest’s own machine.
- Remediation: Set `VITE_SERVER_URL` to the public `https` origin in the web build. Fail the web build when `NODE_ENV` is production and the variable is missing. Keep `CORS_ORIGINS` equal to that exact origin.
- Verification: The built JavaScript contains the public origin and does not contain `localhost:3001`. A browser on another machine opens a socket.

### DEP-003 — Health, migrations, and rollback exist only in the smallest form

- Severity: Medium.
- Blocks the private beta: No, once DEP-001 exists and a database dump is taken before the first migration on a real volume.
- Evidence: Verified. `/health` is a liveness and readiness check together: it waits on `SELECT 1` (`apps/server/src/app.ts` lines 55–65). Migrations run at process start under a Postgres advisory lock, are forward-only, and are recorded in `schema_migrations` (`apps/server/src/persistence/db.ts` lines 11–38). There are two migrations, `001_init` and `002_feedback`. There is no down migration. `close()` does not have a drain timeout.
- Risk: A database blip makes Cloudflare mark the origin down. A bad release can be rolled back only by restoring a dump and starting the previous image. Without GHCR tags, the previous image is not a named artifact.
- Remediation: Tag images with the git SHA and keep the previous tag. Dump the volume before migrating a persistent database. Point the proxy health check at `/health`. A separate readiness route can wait until the process model grows.
- Verification: Start an old image against a database that already has both migrations and confirm it boots. Restore a dump into an empty volume and confirm `/health`.

### DEP-004 — No backup or restore path

- Severity: Medium.
- Blocks the private beta: Yes, before the contact form is left enabled on a persistent database.
- Evidence: Verified. The only durable user-written data that survives room deletion is `feedback` (optional email, category, message, 365-day retention). Room rows and their events are removed by sweep or by leaving an empty room. Compose has a named volume and no `pg_dump` service, cron, or documented restore. This pass did not test a restore.
- Risk: Losing the VM disk loses contact messages and any in-progress games. In-progress games are acceptable to lose in a private beta. Email addresses are not.
- Remediation: A daily `pg_dump` of the Compose volume to disk that is not the same disk, plus one tested restore. For the beta, a manual dump after deploy is enough if someone owns it.
- Verification: Restore a dump into a second volume and read one feedback row back.

### DEP-005 — Resource shape of one small VM

- Severity: Informational.
- Blocks the private beta: No.
- Evidence: Verified from the code, not from a load test. One process, pool max 10, a catalog loaded once, and a full deck snapshot per active room. Socket messages are capped at 16 KiB. The production web bundle measured in this run is `index-C7MGShKP.js` at 586.08 kB (gzip 176.22 kB) and `index-jjBUHWhq.css` at 41.21 kB (gzip 9.15 kB). Vite warned that the JavaScript chunk is over 500 kB. This audit did not measure RSS, CPU, or a 16-player match on a small VM.
- Risk: The chunk warning is a download cost, not a server crash. An unbounded set of half-open lobbies is REL-003. Untested risk: the VM size is a guess until one real match is watched with `docker stats` or `top`.
- Remediation: Run one 1–2 vCPU VM with a couple of gigabytes of RAM for the private beta. Watch RSS during the first match. Code-splitting can wait.
- Verification: `top` or container stats during a 4-player game stay well under the VM’s memory.

## 6. Analytics and dashboard readiness

Nothing in the server writes metrics, analytics events, or an admin API. Logging is `console.error` of a short message for sweep failures, socket handler failures, and incompatible snapshots. There is no request id, no command duration, and no counters. Google Analytics, Cloudflare Web Analytics, and an admin dashboard are not implemented. That matches this audit’s instruction. The notes below are the constraints for the work that is planned before beta.

What can be reused, and what it cannot answer:

| Question | Reliable source today | Limit |
| --- | --- | --- |
| Rooms created | `rooms.created_at` | Gone when the room row is deleted. |
| Game started | `room_events.type = 'gameStarted'` | Same deletion. A rematch is another `gameStarted` in the same room. |
| Game completed | `room_events.type = 'gameFinished'`, with `rankings` | Same deletion. Duration is `rooms.updated_at - created_at` only while the row lives, and that clock includes lobby time. |
| Abandoned game | A room swept or deleted with no `gameFinished` | The sweep `DELETE` cascades to `room_events` (`migrations.ts` lines 22–24). The evidence disappears with the room. |
| Multiplayer vs solo | `snapshot.mode` is `'single'` or the multiplayer default (`projection.ts` lines 33–34) | Inside the private snapshot. Bots also have `members[].bot`. |
| Human vs bot | `member.bot` and `snapshot.mode`. Solo humans are the owner. | There is no account. The same person in two rooms is two members. |
| Active humans | `runtime.sockets` in memory | Not in Postgres. A socket is a connection. `bind` keeps one live socket per member and detaches the previous one, so a member is not a connection count. Pending members are not players. |
| Special card use | `specialPlayed.effectId` and `viaRetweet` | Host-only event, deleted with the room. It does not include hidden card ids. |
| Winning catalog comment | `commentsRevealed.entries[].cards[].contentId` plus `winnerChosen.winnerId` | `winnerChosen` has no content id (`packages/engine/src/events.ts`). `lastRoundResult` keeps only the latest `commentInstanceId` (`packages/engine/src/types.ts` lines 159–162). Custom keyboard text is the comment body when `keyboardText` is set. |
| Reconnects | Resume path in `RoomManager.resume` | No persisted counter. |
| Server errors | `console.error` lines | No count, no latency. |
| Command latency | Not recorded | The queue is the place to measure one command. |

### OBS-001 — Room deletion throws away the only game history

**Status: analytics rows now survive deletion. `room_events` still cascade.** Migration `003_analytics` records room and game facts before the room row is removed. Tests sweep a started game and a lobby and still read the analytics. Rooms created before this migration are not backfilled. The original finding below describes `room_events`, which still disappear with the room.

- Severity: High for the analytics goal. It does not affect play.
- Blocks the private beta: Yes, if first-party game analytics is a launch requirement. No, if the beta can ship play first and add counts in the same release train before invitations.
- Evidence: Verified. `room_events` and `command_receipts` reference `rooms(id) ON DELETE CASCADE`. Sweep and `deleteRoom` remove the parent. There is no summary table.
- Risk: A dashboard built by querying `room_events` will under-count abandoned and finished games as soon as rooms expire. The default empty TTL is 2 hours.
- Remediation: In the same database, write a small `game_summaries` row when a game finishes and when a room is deleted without `gameFinished`. Columns that are enough for the beta: anonymous room id, mode (`multiplayer` or `single`), human count, bot count, started at, ended at, outcome (`completed` or `abandoned`), and rematch ordinal. Write it in the existing delete/sweep path so a second analytics server is unnecessary. Do not copy the snapshot.
- Verification: Finish a solo game, sweep the room, and still read one summary row. Abandon a multiplayer room, sweep it, and read `abandoned`.

### OBS-002 — Third-party analytics will collect room codes if paths are sent raw

**Status: open.** The client can send a fixed page name and keeps Cloudflare off `/room` and off URLs that carry `code=`. A browser preview with a test measurement id showed collect URLs without the room code. A real GA4 or Cloudflare property has not recorded those hits, and the sandboxed beacon body was not visible on the parent timeline. This finding stays open until a real provider payload is verified. Enhanced measurement must be off in the GA4 property before a real id is used. Automatic Cloudflare injection must stay off.

- Severity: High for privacy of the planned tags.
- Blocks the private beta: Yes, before GA4 or Cloudflare Web Analytics is enabled on the play origin.
- Evidence: Verified that the play URL is `/room/:code`, `/room/:code/play`, and `/room/:code/results` (`apps/web/src/App.tsx` lines 156–160). The code is the join key. It is not a secret by itself (SEC-006), and it is still an identifier guests should not publish. GA4 and Cloudflare Web Analytics record the page URL by default. This pass did not install either tag, so their exact payloads were not observed.
- Risk: Room codes, and therefore who is gathered in a room, land in Google and Cloudflare. Nicknames are not in the path. The reconnect token is not in the path.
- Remediation: Send a fixed page name such as `play` or `lobby` to GA4. Drop the path or replace the code before Cloudflare Web Analytics is enabled; if that product cannot redact the path, do not enable it on the play site. Do not send `sessionStorage` tokens, nicknames, hand contents, or keyboard text as event parameters.
- Verification: GA4 DebugView and the Cloudflare beacon show `play` rather than a six-character code. A search of the tag configuration finds no nickname or token field.

### OBS-003 — An admin view must not read snapshots or keyboard text

**Status: the application route is authenticated and read-only.** The aggregate queries read analytics tables and catalog ids. They do not select snapshots, hands, nicknames, tokens, or keyboard text. `/admin/api` requires `ADMIN_TOKEN` and a server session. A missing token disables the route. Production still needs the Nginx locations in `docs/ANALYTICS_DESIGN.md`, a TLS `Secure` cookie, and a host token that is not in git. Those remain with DEP-001. OBS-002 is separate and stays open.

- Severity: High for a dashboard that queried snapshots. The shipped route does not.
- Blocks the private beta: No for play, and no for the local admin route when `ADMIN_TOKEN` is unset. Yes for publishing `/admin` on the public origin before the proxy and the production token exist.
- Evidence: Verified. Snapshots contain hands, token hashes, and keyboard drafts. `commentsRevealed` stores `keyboardText` in `room_events`. The host feed strips that text when history is reloaded (`apps/server/src/persistence/store.ts` `hostedEvent`, lines 154–163). The live owner broadcast still receives the engine event, which is consistent with evaluation making the text public to the room. The later admin API does not read those tables. Its tests reject a missing session and a room reconnect token.
- Risk: A dashboard that selects `snapshot` or raw `room_events` shows private hands and custom comments to whoever can open it. Room codes would become a back door if the dashboard trusted them as credentials.
- Remediation: Serve aggregates from `game_summaries` and from counts of `specialPlayed.effectId` copied at finish time. For a winning comment, store the catalog `contentId`, or `custom` without the text. Protect the route with a separate long random `ADMIN_TOKEN` in the environment, not with a room code and not with the game session. Keep the route off the public Nginx server name, or require the header there. One table in the existing database is enough. Cap the summary rows with the same sweep, or keep them: they are one row per game, not one row per command.
- Verification: The admin response for a finished game has mode, counts, effect ids, and a catalog id or `custom`. It has no `hand`, `tokenHash`, nickname list, or keyboard string. A request without the admin token is rejected.

### OBS-004 — Presence, reconnects, errors, and latency need new signals

**Status: in-process signals are on the Sistem section.** They are not a historical uptime record. `OperationalMetrics` counts sockets, seated humans, rooms, reconnects, unexpected disconnects, commands, internal errors, and latency in a fixed histogram, and it reads process CPU, process memory, pool utilization, and process uptime. Host resources and service availability are explicit nulls. The counters reset when the process starts. No stdout gauge line was added.

- Severity: Medium.
- Blocks the private beta: No for play. Yes for those four dashboard numbers.
- Evidence: Verified. Active sockets are a `Map` on the room runtime. Resume does not insert an event. Errors go to stderr. `mutate` does not record a duration.
- Risk: Polling `rooms` cannot show who is online. Adding one database row per command will grow faster than the game needs and will duplicate `command_receipts`.
- Remediation: Log one JSON line per server error and one sampled or summarized latency line to stdout, and let the VM journal keep it. For active humans, a one-minute in-memory gauge written to stdout is enough; do not persist every socket. If reconnects must be counted, add one counter on the summary or a single `resumes` integer updated on `room:resume`, not a row per resume. Distinguish `members.bot` from humans when the gauge is printed.
- Verification: A resume increments the counter once. Two tabs for one human do not count as two humans after the old socket is replaced. A forced handler error appears as one structured stderr line.

Privacy rules for the implementation that should follow this audit:

- Do not send room codes, reconnect tokens, nicknames, hand contents, or custom comment text to GA4 or Cloudflare.
- Do not use the reconnect token or the room code as an analytics id. A random first-party id in `localStorage` can count browsers. It is not a unique person, and it is not a player id.
- Bots are `member.bot`. Socket connections are not players. Pending members are not players.
- Keep first-party rows free of the snapshot. The existing server process can write them. A second analytics service is not required.

## 7. Quality gate results

Run on this Windows machine, 11 December 2026, from the repository root. PostgreSQL for the server tests was available. No check was skipped.

| Command | Result |
| --- | --- |
| `pnpm format:check` | Passed. Prettier reported all matched files use its style. |
| `pnpm lint` | Passed. `eslint .` produced no findings. |
| `pnpm typecheck` | Passed for engine, content, shared, bots, web, and server. |
| `pnpm test` | Passed. 43 files, 240 tests. Engine 51 (7 files), content 7 (1), shared 10 (2), bots 8 (1), web 120 (24), server 44 (8). |
| `pnpm build` | Passed. Web `index-C7MGShKP.js` 586.08 kB, gzip 176.22 kB. CSS `index-jjBUHWhq.css` 41.21 kB, gzip 9.15 kB. Vite warned that the JavaScript chunk is larger than 500 kB. Server `dist/index.js` 258.33 kB. |

`pnpm audit --prod` was also run. It exited with one high finding, GHSA-37g9-w4hg-h9qr, on `ws` `>=8.0.0 <8.23.0`, through `apps/web > socket.io-client > engine.io-client`. The server’s `ws` is `8.23.1`. See SEC-004. No package was upgraded in this pass.

This pass did not run a browser pass, a load test, a restore drill, or a proxy deployment.

## 8. Prioritized remediation plan

Done in the hardening pass: REL-001, the application half of SEC-001, SEC-004, and DEP-002.

Still required before inviting the private beta:

1. DEP-001. One app image in GHCR, one Compose service, Nginx with the WebSocket upgrade and the `X-Forwarded-For $remote_addr` rule from the README, Certbot, and a Node port that is not public. Set `TRUSTED_PROXIES=127.0.0.1,::1` only for that local Nginx.
2. SEC-002. Security headers on that proxy.
3. DEP-004. One tested `pg_dump` restore before the contact form stores mail on that volume.
4. A process supervisor. REL-001 no longer dies on an idle client error. A fatal exit still needs something outside the repo to start Node again.
5. OBS-002 before a real GA4 or Cloudflare property is enabled. The client path is fixed and Cloudflare stays off private routes, but provider delivery is unverified. Turn off GA4 enhanced measurement and leave Cloudflare's automatic injection off. OBS-003's application half is in place: the dashboard calls the aggregate readers, requires `ADMIN_TOKEN`, uses `startedMultiplayerRoomSize` as the primary room-size KPI, and uses `rematchRate` as the bounded game-level percentage. Publishing that route still needs the Nginx proxy and a production token under DEP-001.

After the first real multiplayer sessions:

- SEC-003 and SEC-005. CSP follow-through and tighter keyboard drafts.
- REL-003 and REL-005. Lobby expiry and receipt tidying.
- A dashboard view of the in-process gauges. The counters already exist and reset on restart.
- The Vite chunk warning. Split only if the download is actually slow for guests.
- A second server process. Do not start this until the beta shows that one process is the limit.

## 9. Private beta release blockers

- DEP-001. No app image, Compose service, Nginx WebSocket proxy, certificate path, or GHCR publish. SEC-001’s proxy configuration is applied here and has not been exercised through a real proxy.
- SEC-002. Security headers are part of the missing proxy.
- DEP-004. Contact-form email has no backup.
- OBS-002. The client controls exist. This still blocks turning on a real GA4 property or Cloudflare beacon until a real provider payload is verified and enhanced measurement stays off. It does not block a play-only beta that leaves `VITE_GA_MEASUREMENT_ID` and `VITE_CF_WEB_ANALYTICS_TOKEN` empty.
- OBS-003. The authenticated dashboard exists and stays on the aggregate readers. Publishing `/admin` on the public origin still needs the Nginx proxy, the production `Secure` cookie, and a host `ADMIN_TOKEN`. Those sit with DEP-001. An unset token keeps the route disabled.

REL-001, SEC-004, and DEP-002 are no longer blockers. SEC-001’s code is in place; trusting Cloudflare without the Nginx step would still be wrong, and that deployment was not tested.

REL-004 blocks a second replica. It does not block one process on one VM.

## 10. Improvements that can wait until after the beta

- UI, theme, animation, and audio work already frozen by the request.
- SEC-003 session-token storage, while no XSS sink exists.
- SEC-005 draft validation.
- SEC-006 room-code changes.
- REL-002 kill-gap clock behavior, as long as deploys send SIGTERM.
- REL-003 occupied-lobby expiry and REL-005 failed-receipt placement.
- DEP-003 a separate readiness URL and down migrations. Image tags plus a dump cover rollback.
- DEP-005 bundle splitting and VM sizing beyond watching the first match.
- Historical service availability and host resource charts. The admin Sistem section shows the in-process gauges and labels them as process counters.
- Horizontal scaling, accounts, and a unique cross-room player id. The current member id is the right grain for one room.

## Untested in this audit

- Stopping and starting the Postgres server process was not done. REL-001 was tested by terminating one idle backend.
- No Nginx, Certbot, Cloudflare, or GHCR path was executed.
- No backup was restored.
- No multi-player load was run on a small VM.
- GA4 and Cloudflare Web Analytics payloads were not captured because the tags are not installed.
- A `SIGKILL` during a timed turn was not executed. The graceful restart case is covered by the existing server test.
