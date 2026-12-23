# Analytics

The private-beta measurement foundation records room, game, and card facts in the existing PostgreSQL database, and it keeps process counters in memory. Optional browser measurement can send engagement events to Google Analytics 4 and a path-isolated Cloudflare beacon. It does not add Redis, Prometheus, Grafana, or a new dependency. The admin dashboard is a route in the existing web app and reads these tables through the existing Node process.

The gameplay rules, card effects, bots, timers, reconnect behavior, and authorization are unchanged. Themes, animations, and audio keep their existing settings. Server analytics is written from committed state. Browser events are engagement counts and are not the source of room or game totals.

## Architecture

`RoomStore` writes a room insert, a successful command, or a room deletion in one transaction. The same transaction updates `analytics_rooms` and, when a game is involved, `analytics_games` and its child tables. A failure in that analytics write rolls the room change back with it. A rejected command writes a receipt outside that transaction and does not add analytics.

Two identities are kept apart:

- The room identity is the existing internal room UUID (`rooms.id`). It is stable across reconnect and rematch. It is not the six-character join code.
- The game identity is a new UUID created when a game starts. A rematch inserts another game row with the next ordinal and the same room UUID.

There is no foreign key from the analytics tables to `rooms`. Deleting a room therefore leaves the analytics rows in place. Child rows cascade only from `analytics_rooms` and `analytics_games`.

`projectCommit` reads the before snapshot, the after snapshot, and the events of that commit. It returns counts and catalog ids. The store applies those counts. The projector does not write nicknames, codes, tokens, hands, or keyboard text.

Reports are TypeScript functions over those tables: `AnalyticsStore.roomReport`, `gameReport`, and `cardReport`. They are not mounted on HTTP or Socket.IO. `OperationalMetrics` is a process-local histogram and a set of counters. `snapshot` reads them together with the Node.js process and the node-pg pool. Nothing in this phase inserts a database row to time a command.

Rooms that already existed without an `analytics_rooms` row are left alone. The writer returns when the update matches zero rows. Historical games are not invented.

## Schema and migration

Forward-only migration `003_analytics` in `apps/server/src/persistence/migrations.ts` runs once under the existing advisory lock and is recorded in `schema_migrations`. It creates:

| Table | Grain | Survives room deletion |
| --- | --- | --- |
| `analytics_rooms` | One row per created room | Yes. No foreign key to `rooms`. |
| `analytics_games` | One row per started game, unique `(room_id, ordinal)` | Yes, until the analytics room is purged. |
| `analytics_special_stats` | One row per game, effect, and actor kind | Cascades from the game. |
| `analytics_comment_wins` | One row per game, catalog id or custom marker, flood flag, and actor kind | Cascades from the game. |
| `analytics_tweet_stats` | One row per game and tweet content id | Cascades from the game. |

`analytics_games` has a partial unique index on `room_id` where `outcome IS NULL`, so a room has at most one open game. Indexes on `(mode, created_at)`, `(mode, started_at)`, and closed rooms support the reports. The migration does not backfill.

Timestamps are `timestamptz`. Report filters treat them as UTC. The report field `reportingTimezone` is the literal `UTC`. A date range is half-open: `created_at` or `started_at` is at least `from` and strictly before `to`. Null bounds mean unbounded. The server does not convert a range into a local timezone.

## What is recorded, and when

| Transition | Analytics effect |
| --- | --- |
| Room insert commits | Insert `analytics_rooms` with mode, seated humans, timer settings, and solo preferences. |
| Successful command commits | Raise the seated-human peak, set `reached_two_humans_at` the first time two humans are seated, and refresh the latest timer values. |
| `gameStarted` on a commit whose after-state has a game | Insert the next game. Set `first_game_started_at` and lobby wait on the first game. Set `first_rematch_started_at` when `games_completed` is already positive. |
| Later events on an open game | Add the projected counts to that game. |
| `gameFinished` | Set `outcome = 'completed'`, `ended_at`, and `duration_ms` once. Increment `games_completed`. |
| Room delete or empty-room sweep, with an open game | Set that game to `abandoned` at the deletion time, then set `closed_at`. |
| Room delete or sweep with no started game | Set `closed_at`. Leave `games_abandoned` unchanged. |
| Disconnect, resume, or graceful shutdown | No outcome change. Shutdown marks the room empty and keeps the row. |
| Rejected command, stale version, or stored receipt replay | No analytics write. A replay is not counted again. A stale version is rejected each time and is not stored as a receipt. |

Lobby wait is `first_game_started_at - created_at`. Game duration starts at `started_at` and does not include that wait.

A lobby that never starts is a closed room with `games_started = 0`. It is not an abandoned game. A temporary disconnect is not abandonment. Abandonment is the deletion of a room that still has a game with a null outcome. The abandoned duration therefore includes the empty-room TTL wait. That wait is not subtracted.

Durations use the server clock passed into the transaction. They are wall-clock milliseconds and include time the game spent paused. Pause-excluded duration is unavailable: pause intervals are not accumulated into a total that survives restart. `empty_since` stores only the latest empty mark.

## Idempotency

A successful command is applied once. The room version and the command receipt live in the same transaction as the analytics update. Replaying a stored `commandId` returns the receipt and does not call `save`. A second insert of the same `(room_id, ordinal)` does nothing, and the delta for that insert is skipped. Restart loads the existing room and the existing analytics rows; resume does not create another room or another game. A rematch allocates a new game ordinal and keeps the room row.

If the analytics statement throws, the transaction rolls back. The room version, events, receipt, and analytics counts stay where they were.

## Room metrics

Room size is the peak concurrent seated human membership. A seated human has role `player` and is not a bot. Pending join requests are excluded. Reconnect does not add a member, so it does not raise the peak. The human count stored on each game is the number of human seats when that game started. Seated humans and currently connected humans are different numbers. The connected count is an in-memory gauge.

Solo rooms (`mode = 'single'`) are excluded from the multiplayer size statistics and from the conversion funnel. A multiplayer room whose peak is 1 remains in the all-created average, median, mode, and maximum. The distribution object has keys `"2"` through `"16"`. Size 1 is `size1Rooms`.

`multiplayerRoomSize` keeps that all-created population, including rooms that never started. `startedMultiplayerRoomSize` is the same creation cohort restricted to multiplayer rooms with `first_game_started_at`. A future dashboard should use the started-room figures as the primary room-size KPI. The all-created figures stay available beside them.

| Metric | Formula | Population |
| --- | --- | --- |
| Rooms created | Count of `analytics_rooms` | Creation cohort: `created_at` in range, mode filter |
| Multiplayer rooms, solo rooms | Counts by `mode` | Same room cohort |
| Games per room | `AVG(games_started)`, and an unstarted room contributes 0 | Same room cohort. Null when the cohort is empty |
| Average / median room size | `AVG` and `percentile_cont(0.5)` of `peak_seated_humans` | All multiplayer rooms in the creation cohort, including rooms that never started |
| Most common room size | Size with the highest count. A tie uses the smaller size | Same. Null when the cohort is empty |
| Maximum room size | `MAX(peak_seated_humans)` | Same |
| Distribution | Counts for sizes 2 through 16 | Same |
| Started room size | The same five figures | Multiplayer rooms in the creation cohort that started a game. Primary room-size KPI |
| Average humans at game start | `AVG(human_count)` | Multiplayer games whose `started_at` is in range |
| Average / median lobby wait | `AVG` and `percentile_cont(0.5)` of `lobby_wait_ms` | Multiplayer rooms in the creation cohort that started a game |

`percentile_cont(0.5)` is the continuous median. An even count is interpolated.

`current.openRooms`, `current.waitingLobbies`, `current.ongoingGames`, and `current.openFinishedRooms` are point-in-time counts. The date range does not apply. The mode filter does. Waiting lobbies are open multiplayer rooms that have not started. They are also inside the funnel's `created` count. They are not counted as failed conversions.

### Conversion funnel

Each multiplayer room in the creation cohort is counted once at the furthest milestones it has reached:

1. Created.
2. At least two seated humans (`reached_two_humans_at`).
3. First game started.
4. At least one game completed.
5. A rematch started after a completed game.

| Rate | Numerator / denominator |
| --- | --- |
| Created-to-started, also called room conversion rate | `started / created` |
| Started-to-completed | `completed / started` |
| Completed-to-rematch | `rematch / completed` |
| Lobby abandonment | `closedWithoutStarting / (closedWithoutStarting + started)` |

A zero denominator is null. A real zero numerator over a positive denominator is 0. Pending lobbies stay in `created` and in `pendingLobbies`. They are outside the abandonment denominator. `closedWithoutStarting` is a multiplayer room in the cohort that was closed with no game started.

Room conversion and game completion are different rates. Room conversion uses rooms created in the range. Game completion uses games started in the range, which can include a rematch whose room was created earlier and can exclude a room that was created in range but started later.

`mode: 'single'` makes this funnel empty, so its rates are null.

## Game metrics

The game cohort is `analytics_games.started_at` inside the range, with the mode filter. Completion and abandonment come from `outcome`.

| Metric | Formula |
| --- | --- |
| Started, completed, abandoned, ongoing | Counts. Ongoing means `outcome IS NULL` |
| Multiplayer vs solo | Counts by `mode` |
| Average humans, average bots | `AVG(human_count)`, `AVG(bot_count)` at that game's start |
| Starting and peak players | `AVG` and median of `starting_players` and `peak_players`. Bots are included in these player totals |
| Duration | `AVG` and median of `duration_ms` for `outcome = 'completed'` |
| Abandoned duration | The same, for `outcome = 'abandoned'`, reported separately so the TTL wait does not enter the match-length headline |
| Time to first finish | `first_finish_at - started_at` for games that have a first finish. Wall clock, including pause |
| Rounds | `AVG` and median of `round_count` for games with an outcome |
| Duration by starting player count | Completed games grouped by `starting_players` |
| Completion rate | `completed / (completed + abandoned)`. Ongoing games are excluded |
| Abandonment rate | `abandoned / (completed + abandoned)` |
| Rematch count | Games in the start cohort with `ordinal > 1`. This raw count can be larger than the number of completed games |
| Games followed by a rematch | Completed games in the start cohort that have a later game in the same room. The later game can start outside the range |
| Rematch rate | `completedFollowedByRematch / completed`. At most 1. Null when nothing completed. The room-level rematch rate stays `funnel.completedToRematch` |
| Solo bot count, difficulty, and speed | One count per solo room created in the range. A rematch is not a second preference |
| Turn, reaction, and evaluation timers | Histogram of the millisecond value copied at that game's start. Null is unlimited |

## Card and balance metrics

The card cohort is the same game start cohort. Raw counts and rates are separate. Every rate below uses `startedGames` unless the table says otherwise. `startedGames` is a count of games, not of distinct players. Acquisition is a count of card copies. It is not unique-player exposure.

| Metric | Raw count | Rate |
| --- | --- | --- |
| Special use by original type | `raw_plays` for that effect and actor kind | `raw_plays / startedGames` |
| Effective use, including Retweet | `effective_plays` | `effective_plays / startedGames` |
| Dealt and drawn copies | `dealt + drawn` | `(dealt + drawn) / startedGames` |
| Catalog comment submissions | Sum of comment cards on evaluated submissions | — |
| Comment wins | Rows in `analytics_comment_wins` | `wins / evaluatedSubmissions` |
| Tweet presentations | `tweets_presented` | — |
| Tweet replacements | `tweets_replaced` | `replacements / presentations` |
| Attack chain length | Sum of resolved chain lengths | `lengthSum / resolvedChains` |
| Attack penalty | Sum of accepted attack totals | `penaltySum / accepted` |
| Linç Savar | `attack_shielded` | Uses and successful cancellations are the same number: one committed `attackShielded` |
| Son Yorum | Opportunities, calls, misses, penalties, split by human and bot | `calls / opportunities`, `missed / opportunities`, `penalties / missed` |
| Klavye Delikanlısı | `keyboard_human` and `keyboard_bot` | No text is stored |
| Flood | Submissions and wins | `flood wins / flood submissions` |

Actor kind is human when the member has no `bot` field. A member who already left is still classified from the before snapshot.

Retweet attribution: `specialPlayed` with `viaRetweet` adds one raw play of `retweet` and one effective play of `effectId`. A direct play adds both the raw and the effective count to `effectId`. Keyboard, flood, and pin do not emit `specialPlayed`. They are counted when a new submission appears. A support is a Retweet copy when the support ids contain `retweet` and do not contain the original effect.

Tweet presentation is a `tweetChanged` event whose content id matches the catalog id shape. Tweet replacement is a `specialPlayed` of `trend`, including a Retweet of trend. A comment redraw is not a tweet replacement. `commentReplaced` is not emitted by the engine and is not counted.

Attack length: each `attackChanged` extends the open chain by one card. `attackAccepted` closes it and adds `total` to the penalty. `attackShielded` closes it with penalty 0. A chain that disappears because the target left, without accept or shield, is dropped: the open length resets and the chain is omitted from the averages. The open length is stored on the game because a chain can span commits.

The winning comment is the `commentInstanceId` on `lastRoundResult` after `chooseWinner`, matched to the submission that existed before that commit. The stored value is that card's catalog content id, or a custom marker when the winning instance is the keyboard support card. Flood stores the chosen instance's catalog id and `flood = true`. A `winnerChosen` event without `lastRoundResult`, or a winner id that does not own that instance, writes no win row. The winner player id is not used as a guess.

Evaluated submissions are counted on `commentsRevealed` from the submissions still on the table. A flood submission is one submission even though it contains two comments. The comment win rate divides wins by those evaluated submissions.

Dealt copies are specials still in hands at the end of the game-start commit. Drawn copies are specials that enter a hand from the draw pile or discard, or are minted, on a commit that contains `cardsDrawn` or `cardsMinted`. A swap that only moves cards already in play is not an acquisition. A special that is drawn and spent in the same commit is counted when it can be attributed to the single drawer and lands in the discard. A last-card Retweet that copies nothing emits no `specialPlayed` and is not counted.

The card report fills all 17 effects for both actor kinds. A missing row is zero. Rates are null when `startedGames` is 0.

## Operational metrics

`OperationalMetrics` lives in the Node process. Counters and the histogram reset on startup. They are not a historical uptime record.

| Signal | Source |
| --- | --- |
| Active WebSocket connections | Every socket, including a socket that has not resumed a session |
| Connected human players | Seated humans with a live socket. `bind` replaces the previous socket, so one member is one connection. Pending humans are a separate gauge. Bots are excluded |
| Active rooms | A game in progress that is not paused |
| Paused rooms | A game in progress whose connected active count is below two. Solo bots count as connected only while the human is online, matching the engine |
| Waiting lobbies | Rooms with no game, including an empty lobby |
| Finished rooms | Rooms whose status is finished |
| Reconnect attempts, successes, failures | `room:resume`, including an invalid payload. Resume is not a command acceptance |
| Unexpected disconnects | Socket.IO reason `transport close` or `ping timeout` while a session is still set. `client namespace disconnect` and a server detach are expected |
| Accepted and rejected commands | Create, solo, join, and mutations that pass the rate limiter. A stored receipt replay is not counted. A stale version and a newly rejected command are rejections. Rate-limited refusals are neither counted nor timed |
| Internal errors | A thrown socket handler, a thrown scheduled room action, and a failed retention sweep |
| Command latency P50, P95, P99 | `performance.now()` around handlers that pass the rate limiter, including rejections. Fixed buckets at 1, 2, 5, 10, 20, 50, 100, 250, 500, 1000, 2500, 5000, and 10000 ms, plus an overflow bucket. A percentile is the ceiling of the bucket that contains it. A percentile that lands in the overflow bucket is null |
| Process CPU | Node `process.cpuUsage()` user plus system since the previous snapshot, as a percent of one core. The first snapshot is null |
| Process memory | `process.memoryUsage()`: rss, heap used, heap total, external |
| Pool utilization | node-pg `totalCount / max`. This is the application pool, not `max_connections` |
| Process uptime | `process.uptime()` in seconds since this process started |

`serviceAvailabilityPercent`, `hostCpuPercent`, and `hostMemoryBytes` are null. The process does not measure host or container CPU and memory, and it does not store probe history, so it does not report a service-availability percentage. Process uptime is not that percentage.

A mutation for an unknown room, and a mutation from a member who is no longer in the room, returns before the command counter. Those two refusals are absent from the accepted and rejected totals.

## Privacy

Analytics rows contain internal UUIDs, modes, counts, timer milliseconds, bot difficulty and speed, catalog content ids, and the custom-comment marker. They do not contain nicknames, room codes, reconnect tokens or token hashes, private hands, keyboard drafts, custom comment text, email addresses, raw IP addresses, or game snapshots.

The custom win marker stores `content_id = ''`, `custom = true`, and `flood = false`. Catalog ids must match `^[A-Za-z0-9_-]{1,64}$`. A keyboard sentence cannot pass that check, so a bug that tried to store the sentence would roll back the game command.

No public HTTP route and no Socket.IO event returns these rows. `GET /health` and `POST /feedback` remain the public HTTP routes. The `/admin/api` routes below are a separate authenticated surface and return allowlisted aggregates. No persistent browser identifier is created. Optional browser measurement is separate and is described under Browser measurement.

## Retention

`ANALYTICS_RETENTION_DAYS` defaults to 365 and must be an integer of at least 1. An environment value replaces the default. The existing sweep deletes `analytics_rooms` whose `closed_at` is older than that many days. Games, specials, wins, and tweet rows cascade with them. A row closed more recently than the window stays, including one closed exactly on the cutoff. Open rooms, including a room that never becomes empty, are kept. Retention starts at close, not at creation. Existing rows are not rewritten when the default changes. The same sweep still deletes expired feedback on its own schedule.

This bounds closed-room storage. It does not delete an occupied lobby that never closes. That interaction is the existing occupied-lobby lifetime, not a new expiry rule.

## Internal aggregation interfaces

These methods feed the admin API and the tests. They are not imported by the public client:

- `AnalyticsStore.roomReport(filter)`
- `AnalyticsStore.gameReport(filter)`
- `AnalyticsStore.gameActivity(filter)`
- `AnalyticsStore.cardReport(filter)`
- `AnalyticsStore.presentedTweets(filter)`
- `OperationalMetrics.snapshot(pool, presence)`

`AnalyticsFilter` is `{ from: Date | null, to: Date | null, mode: 'all' | 'multiplayer' | 'single' }`. `RoomManager.presence()` supplies the live gauges. The readers select counts and catalog ids. They do not join `rooms` and they do not read snapshots.

## Known limitations

- Pause-excluded duration is unavailable.
- Host CPU, host memory, and container resource usage are unavailable.
- Service availability over time is unavailable. Process uptime resets on restart and is not an availability percentage.
- Operational counters reset on restart and are local to one process. A second server process remains unsupported.
- No historical rows are created for games played before migration `003_analytics`.
- Abandoned duration includes the time from the last disconnect until the empty-room sweep.
- The opening tweet is a presentation. It becomes a replacement only when trend is played.
- A last-card Retweet with nothing to copy is not counted.
- Acquisition can miss a special that is drawn and spent in a commit with more than one drawer.
- A command that finds no room, or a member who has already left, is not in the command totals.
- Rate-limited socket calls are not in the latency histogram.
- Latency percentiles are bucket ceilings, not interpolated values.
- Comment-replacement draws are not tweet replacements.

## Browser measurement

Browser events are engagement counts. Room totals, game totals, conversion, and rematch rates stay in PostgreSQL. A page unload or a socket disconnect is not an abandoned game.

Collection is off when `VITE_GA_MEASUREMENT_ID` is missing or invalid. It is also off when Vite is in development or test, unless `VITE_ANALYTICS_FORCE=true`. The measurement id must match `G-[A-Z0-9]{6,20}`. Analytics stays off by default: a build without the id never loads a Google script.

The consent value `son-yorum:analytics-consent` is `accepted` or `rejected`. It is a preference, not a tracking id. The banner and the settings buttons are the same weight. Before a stored `accepted` nothing is loaded, written, or requested (basic consent mode).

Withdrawal sends `gtag('consent', 'update', { analytics_storage: 'denied' })`, sets Google's opt-out flag `window['ga-disable-<id>'] = true`, and expires `_ga` and `_ga_*` on the host and each parent domain. It then reloads once so the script is gone. On a room route the reload waits for the next route outside the room, so a game is not interrupted; the opt-out flag stops every hit meanwhile. A request that already left the browser cannot be recalled.

### Google Analytics 4

The client uses the official Google tag (`gtag.js`) in basic consent mode. After consent, `apps/web/src/analytics/gtag.ts` creates `dataLayer` and `gtag` in the bundle (no inline script), then queues, in order:

1. `consent default` with `analytics_storage`, `ad_storage`, `ad_user_data`, and `ad_personalization` denied, then `consent update` granting only `analytics_storage`.
2. `set` with `page_location` = `{origin}/a/{page_name}`, `page_referrer`, `page_title` = `Son Yorum`, `allow_google_signals: false`, and `allow_ad_personalization_signals: false`. Google's reference asks for `set` before `js`.
3. `js`, then `config` with `send_page_view: false`, `cookie_domain: 'none'` (host-only cookies), and `cookie_flags: 'SameSite=Lax;Secure'`.
4. One `<script async src="https://www.googletagmanager.com/gtag/js?id=…">`.

Each route change updates the page-wide labels with `set` and sends one manual `page_view`. Every event also carries `page_location`, `page_referrer`, and `page_title` explicitly. Automatic events (`session_start`, `first_visit`, `user_engagement`) reuse the page-wide labels, so no hit carries the real path, a room code, or a query string. `page_referrer` is the sanitized referrer, or the site root when that is empty, so gtag never falls back to `document.referrer`.

Users and sessions come from Google's own first-party `_ga` cookies, written only after consent. The app adds no user id and keeps no identifier of its own.

`/admin` and `/dev` render outside the analytics host. Unmounting the host sets the opt-out flag, and a route without a fixed page name never sends an event. Returning to a public route with consent clears the flag.

Event names and the only parameters a hit may carry:

| Event | Parameters |
| --- | --- |
| `page_view` | `page_name` |
| `room_created`, `room_joined`, `game_started`, `game_completed`, `rematch_started` | `mode` = `multiplayer` or `single` |
| `feedback_submitted` | none |
| `appearance_preferences` | `snapshot=yes`, `theme`, `snow`, `lights`, `decor`, `sound`, `motion`, `reduced_motion`, `volume_range`, `matches_defaults`, `seasonal_independent` |
| `theme_changed` | `snapshot=no`, `theme` |
| `appearance_setting_changed` | `snapshot=no`, `setting`, `value` |

`volume_range` is `muted` (0), `low` (0.1–0.4), `medium` (0.5–0.7), or `high` (0.8–1). `seasonal_independent` is yes when snow, lights, or ornaments are on and the base theme is not `christmas`. Any other key or value is dropped. Room codes, raw room URLs, nicknames, reconnect tokens, hands, drafts, feedback text, email, internal ids, and raw IP addresses are not parameters.

Confirmed actions fire after a successful ack: creating a room, starting solo (also `game_started`), joining, `game:start`, and `game:rematch`. `game_completed` is the playing-to-finished transition already on the client. `feedback_submitted` fires after HTTP 201 and carries no form fields.

In the GA4 property, turn off enhanced measurement completely (page changes based on browser history, scrolls, outbound clicks, site search, video engagement, file downloads, and form interactions). History-based page views ignore `send_page_view: false` and would report the real URL; form and site-search collection would read the contact form and query strings. Also turn off automatic detection of user-provided data in the Google tag settings, keep Google signals and ad personalization off, and turn on data redaction for email and the `code` query parameter. Google's retention is set in the property.

#### Supported collection methods

Checked against Google's documentation on 23 December 2026. The supported browser method is the Google tag; the Measurement Protocol (`POST /mp/collect` with a server-held API secret) is a supplement to tagging, and a server-generated session has no page context. This client uses the Google tag only.

`appearance_preferences` is one snapshot per page load once consent is stored, and one right after consent is given. `theme_changed` and `appearance_setting_changed` count later changes in the same load. Event totals mix snapshots and repeats, so they are not a count of people and not a latest-preference distribution. Do not publish the share of `appearance_preferences` hits as a unique-person percentage.

### Cloudflare Web Analytics

Removed. The previous sandboxed `srcdoc` frame was not a documented setup: the beacon reported `about:srcdoc` and Cloudflare never confirmed receiving it. The documented beacon records the page path, and path rules apply only to the edge-served document, so in-app navigation could report `/room/<code>`. Cloudflare Zone Analytics (edge traffic, no script) remains available in the Cloudflare dashboard without a client change. The Dockerfile still accepts `VITE_CF_BEACON`; the client ignores it.

### Content security policy

Nginx sends the CSP. The policy is `deploy/nginx/snippets/son-yorum-security-headers.conf`. The theme boot script in `apps/web/index.html` is allowed by its SHA-256 hash. Dynamic `style` attributes, including card motion and the settings popover, are allowed only by `style-src-attr 'unsafe-inline'`. Style elements stay on `'self'`. `script-src` does not use `'unsafe-inline'`. `script-src-attr` is `'none'`.

Analytics directives follow Google's Tag Platform CSP guide without the advertising hosts: `script-src` adds `https://www.googletagmanager.com`; `connect-src` is `'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com`; `img-src` adds `https://*.google-analytics.com https://*.googletagmanager.com`. The Cloudflare hosts were removed. No nonce or `'unsafe-inline'` is needed because the tag setup runs from the bundle.

### Admin dashboard

`/admin` is a lazy route outside `GameProvider`, so opening it does not open a game socket. There is no link to it from the public site. The screen is Turkish. Date filters are today, the last 7 days, the last 30 days, a custom inclusive UTC range, and all retained data. The API window is half-open UTC and at most 400 days. Mode is `all`, `multiplayer`, or `single`. Live operational numbers are labeled as current and do not follow the date filter. Empty, loading, unavailable, unauthorized, and error states are separate. The UI does not invent a number when the report field is null.

`startedMultiplayerRoomSize` is the primary room-size KPI (`primaryRoomSize`). `multiplayerRoomSize` is the all-created multiplayer figure (`allCreatedRoomSize`) and is labeled as every created multiplayer room, including rooms that never started. Solo rooms stay in `roomsCreated` and out of both size figures and out of the five-stage funnel. `funnel.pendingLobbies` stays apart from `funnel.closedWithoutStarting`. `rematchCount` is the raw `ordinal > 1` count. `rematchRate` is the bounded game-level percentage. `funnel.completedToRematch` is the room-level rate. Completed duration is wall-clock time and includes pause. Pause-excluded duration is not shown.

Browser events stay out of these totals. Google Analytics and Cloudflare are two links, `https://analytics.google.com/` and `https://dash.cloudflare.com/`. `combinedVisitorTotal` is null. Appearance percentages are not calculated from toggle events. That section says the preference events live in GA4 and links to the GA4 property. It does not call the GA4 Data API, and this phase adds no Data API credential.

Card rows cover all 17 special types for humans and bots, with raw plays, effective plays including Retweet, and acquisition. Catalog comment wins resolve to catalog text. Custom wins keep `text: null` and `contentId: null`. Per-comment submission rank and per-tweet replacement rank are not stored, so `commentSubmissionRanking` and `tweetReplacementRanking` are null. Presented tweets are the top 10 catalog ids. Feedback is a paginated read of the existing `feedback` table. The message is rendered as text. Email is only in this authenticated response. There is no edit or delete.

The readers do not join `rooms` and do not read snapshots. Responses are an explicit field list. A local smoke compared one recorded solo game with the SQL counts for 5–12 December 2026 UTC: 1 room, 1 started solo game, 2 bots, normal difficulty, normal speed, unlimited timers. The admin JSON did not contain the nickname or the room code. `/admin` issued no request to `google-analytics.com` or `cloudflareinsights.com`.

#### Authentication

`ADMIN_TOKEN` is read only on the server. Unset or blank disables every `/admin` path with `404` and `{ "error": "not_found" }`. A value shorter than 32 characters refuses to boot. Comparison hashes both sides with SHA-256 and uses `timingSafeEqual`. The raw token is not in the web bundle, the URL, analytics, or an error log.

Login is `POST /admin/api/login` with `{ "token" }` and header `x-csrf-token`. The header must match the `sy_csrf` cookie and a server-side CSRF record. A mismatch is `403` before the password compare. A wrong token is `401` and sets no session cookie. Five login attempts per client IP are allowed per minute; the sixth is `429`. A success consumes the CSRF record and sets `sy_admin`.

`sy_admin` is the session id. It is HttpOnly, `SameSite=Strict`, `Path=/admin`, and `Max-Age` 7200 seconds. `Secure` is set only when `NODE_ENV=production`. The session lives in process memory for 2 hours, at most 32 sessions. Logout is `POST /admin/api/logout` with the session CSRF header. Expiry and logout both make the next report `401` with `{ "error": "unauthorized" }`. A room reconnect token, sent as the password or as `sy_admin`, does not authenticate.

Every report route checks the session itself. Room ownership does not. Responses send `Cache-Control: no-store`. Handler failures are `500` `{ "error": "unavailable" }` and the body is not logged. Vite proxies `/admin/api` to `VITE_SERVER_URL` or `http://localhost:3001` so the cookie stays first-party in development.

#### Endpoints

All of these require the session except `GET /admin/api/csrf` and `POST /admin/api/login`.

| Method and path | Body |
| --- | --- |
| `GET /admin/api/csrf` | Issues `sy_csrf` and returns `csrfToken`. |
| `POST /admin/api/login` | Opens `sy_admin` and returns `expiresAt` plus the session `csrfToken`. |
| `POST /admin/api/logout` | Clears `sy_admin`. |
| `GET /admin/api/session` | Returns the session CSRF so a reload can log out. |
| `GET /admin/api/overview` | Live presence plus dated game counts, daily activity, and the two external links. |
| `GET /admin/api/rooms` | Room report, with the two size figures and the funnel. |
| `GET /admin/api/games` | Game report, including `durationIncludesPausedTime: true`. |
| `GET /admin/api/cards` | Card report, catalog text, and the two null rankings. |
| `GET /admin/api/system` | Process snapshot. `followsDateFilter` is false. `processCpuIsHostCpu` is false. `serviceAvailabilityPercent` stays null. |
| `GET /admin/api/feedback` | `category`, `from`, `to`, `limit` 1–50, `offset` 0–10000. |

An invalid date, mode, or page is `400` `{ "error": "invalid_filter" }`.

#### Nginx

The API location has to win over the SPA fallback. Node already sends `Cache-Control: no-store`. The proxy sends it as well. The virtual host is `deploy/nginx/sonyorum.https.conf`, and the locations are `deploy/nginx/snippets/son-yorum-locations.conf`. `/admin/api/` is a `^~` prefix, so it is not swallowed by the `/admin` SPA fallback. Every location that sets `Cache-Control` includes the security-header snippet again, because Nginx does not inherit `add_header` into those locations. Setup, the bootstrap certificate step, and HSTS are in `docs/DEPLOYMENT_GUIDE.md`.

#### Unavailable on purpose

- Appearance preference percentages and change frequency as a count of people.
- Per-comment submission ranking and per-tweet replacement ranking.
- Pause-excluded duration.
- Host CPU, host memory, and a historical service-availability percentage.
- A combined visitor total from GA4 and Cloudflare.
- GA4 Data API results. No credential was added.

OBS-002 stays open. A local admin session does not prove what Google or Cloudflare store.
