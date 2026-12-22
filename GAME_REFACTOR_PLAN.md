# Son Yorum! — V1 mechanics refactor plan

Playtest iteration, 8 December 2026. The foundation phase is done. This iteration replaced the phase reducer with the sequential turn game and wired it through the server and the existing table. The old phase list is not an approval gate. Production readiness, deck rebalancing, and visual polish are later iterations.

`GAME_DESIGN_V1.md` is the live ruleset. New rooms are schema 1. A missing stamp, schema 0, or a legacy phase is rejected and left untouched. There is one engine.

## Current architecture summary

Monorepo, pnpm, TypeScript. The server is authoritative. The client sends intents only.

| Layer | Role |
|---|---|
| `packages/engine` | Pure `reduce(state, command, {now, connectedIds})`. Deep-copies before mutation. Rejected commands do not change state. RNG and clock are injected. |
| `packages/shared` | Socket.IO event names, Zod envelopes `{commandId, expectedVersion, payload}`, ack `{ok, version}` or `{ok:false, errorCode}`. |
| `packages/content` | 166 tweets, 472 comments, 17 special types, 60 special copies. Each match samples 240 comments. The playable deck is 300 cards, 80% comments and 20% specials. |
| `apps/server` | Socket.IO, per-room promise queue, optimistic room version, PostgreSQL JSONB snapshot + event rows + command receipts in one transaction. |
| `apps/web` | React 19 / Vite / Tailwind. Table UI in `PlayPage` and `game/table`. Network state in `GameContext`. |

Live phases: `TURN`, `EVALUATION`, `PIN_BONUS`, `FINISHED`. One normal action per turn. Random first player. Direction starts clockwise and persists. Submitted players skip normal turns. The host picks one revealed comment. The next tweet starts on its own.

Lobby timers: `normalTurnMs`, `reactionMs`, `evaluationMs`, each `null` or 10 s–60 min. Mandatory clocks stay on the server: 15 s choice, 90 s keyboard, 10 s draw decision when a normal timer is set, 10 s Son Yorum grace, 15 s pin bonus. Disconnect grace is 30 s. Fewer than two connected competitors pauses the game. Latest connection wins; the older tab is told it was replaced and keeps its saved session. Room TTL is 2 hours with nobody connected.

Public projection hides hands and unrevealed comment text. `game:event` goes to the current host only. Animations stay presentation: 420 ms draw flight and play flight. They do not gate state.

The sections below are the pre-implementation audit. They describe the retired phase game and the gap that this iteration closed. They are not the live rules.

## Retired architecture (audit, before this iteration)

Monorepo, pnpm, TypeScript. The server is authoritative. The client sends intents only.

| Layer | Role |
|---|---|
| `packages/engine` | Pure `reduce(state, command, {now})`. Deep-copies before mutation. Rejected commands do not change state. RNG and clock are injected. |
| `packages/shared` | Socket.IO event names, Zod envelopes `{commandId, expectedVersion, payload}`, ack `{ok, version}` or `{ok:false, errorCode}`. |
| `packages/content` | 100 tweets, 240 comments, 17 special types, 66 special copies. |
| `apps/server` | Socket.IO, per-room promise queue, optimistic room version, PostgreSQL JSONB snapshot + event rows + command receipts in one transaction. |
| `apps/web` | React 19 / Vite / Tailwind. Table UI in `PlayPage` and `game/table`. Network state in `GameContext`. |

Live engine phases, in order: `SPECIAL_TURNS` → `COMMENT_SELECTION` → reveal → `NOTE_WINDOW` (only if someone holds Topluluk notu) → `DISCUSSION` → `RESOLUTION` (Başa sabitle only) → `ROUND_END` → next round or `FINISHED`. `POST` and `REVEAL` are not stored phases. Attack is not its own phase: `pendingAttack` pauses `SPECIAL_TURNS`.

`SPECIAL_TURNS` is simultaneous. Anyone still in the round plays one active special or passes. The table does not rotate. Comment drafts can be locked during that window. `NOTE_WINDOW` is the only sequential card window. Direction is persistent. The first starter is seat 0 (first joined player, usually the host), not a random seat.

One voluntary draw or one special-for-random exchange is allowed per player per round, including during comment selection. It does not end a turn. Statuses `blocked`, `shadowBanned`, and `verified` are stamped `round + 1`. `lastEffect` is cleared every round. Son Yorum opens when owned cards (hand + own unresolved table cards) equal 1, and the report window closes on the next phase change. A player reduced to one card by Hesap çalındı is marked as having called. Empty hand finishes immediately, but cards waiting on the table still count, so a submitted comment keeps the player active.

Timers in the lobby: `specialTurnMs`, `selectionMs`, `attackResponseMs`, `discussionMs`, each `null` or 10 s–60 min. `null` means no automatic action. Disconnect grace is 30 s (`DISCONNECT_GRACE_MS`), then the server sends `autoAct` (pass, accept attack, keep old note, random pin). The room pauses only when every socket is gone. Multiple sockets for one member all count as connected. Host transfer waits the same 30 s. Room TTL is 2 hours. Phase 1 stamps new rooms with schema version 0 and refuses a turn-engine blob. The phase reducer is still what a version-0 room runs.

Public projection hides hands and unrevealed comment text. `game:event` goes to the current host only. Animations are presentation: 420 ms draw flight and play flight, simple reveal, optional Web Audio. They do not gate state.

## Specification gap analysis

V1 replaces the simultaneous phase window with a UNO-like turn: one normal action, then the next eligible seat. The same tweet stays open until every eligible competitor has submitted. Submitted players skip normal turns, stay targetable, and keep submitted cards locked outside the hand. Reveal is once, together, after submissions are complete. The host must choose exactly one winning comment, including their own. A single comment still needs that choice. The next tweet starts with the winner when that player is still eligible.

What can stay, with a new caller:

- Room create/join/approve, nickname rules, room code, reconnect token hash, rate limit, command queue, idempotency, version check, public/private split, host-only event feed.
- Initial 5 distinct comments + 1 guaranteed special. Mixed draw pile. Separate tweet deck. Seeded shuffle.
- Attack object `{initiatorId, targetId, total, cardIds}`: stack +2/+4, Linç Savar clears the chain, accept draws the total.
- Winner discards submitted comments and does not draw replacements. Losers draw one mixed card per submitted comment. A custom comment counts as one. Flood loss draws two. Finished players must not receive those replacements (today a table entry can still draw).
- Discard reshuffle, and tweet reshuffle that avoids an immediate repeat.
- Rank list, leave = not a winner and ranked last, rematch keeps room code, members, host, and timer settings.
- Dark minimalist table, fan, piles, card backs, draw/play flights, host history sidebar.

What the phase engine does that V1 removes or replaces:

- Simultaneous specials, `passSpecial`, and “one active special per round”.
- `exchangeSpecial` and the shared once-per-round draw right. V1 draw is a turn: draw one, then play only that card or keep it and end. Drawing is legal even when something else is playable. A voluntary draw with no comment in hand must yield a comment. Penalty draws stay mixed.
- Parallel hidden selection, `lockComment`, `passComment`, and passing the comment phase with no draw.
- `NOTE_WINDOW`, note reselect, and `passNote`. Topluluk notu is a normal action: return the target’s physical submission, consume support cards, clear custom text and bonuses, put the target back into the turn order.
- Owner-gated `nextRound` / `ROUND_END`. After judgement (and a pin bonus, if any), the next tweet starts on its own.
- `skipWinner` / `noWinner` as a normal outcome. When at least one comment exists the host must choose exactly one. When none remain and every obligation is cleared, the next tweet opens on its own.
- Round-scoped statuses and round-scoped Retweet memory.
- Son Yorum tied to `phaseSeq`. V1 uses a fixed 10 s grace, then a report race that can outlive the tweet.
- Owned-card finish. V1 finishes on the play that empties the hand, even if a submitted comment is still in the contest. That comment can still win. The finished player cannot be targeted, penalized, or dealt back in.
- “Effect that leaves one card counts as Son Yorum called.” V1 does not say this.
- Shortfall forgiveness (`drawShortfall`). V1 mints new instances from the existing pool when recycle is not enough, without pulling cards out of hands or locked submissions. Viral oldu stays capped at two.
- Four lobby timers and “timeout = pass”. V1 host timers are normal, reaction, and evaluation. Normal timeout draws and ends the turn. Reaction timeout accepts the penalty. Evaluation timeout only reminds. Extra deadlines are mandatory: 15 s for target / Edit / pin bonus / Takipten çık, 90 s and 280 characters for Klavye delikanlısı, 10 s after a voluntary draw when the normal timer is enabled, 10 s Son Yorum grace.
- Auto-pass 30 s after a disconnect while others remain. V1 skips the disconnected player’s normal turn, drops their outstanding submit duty for this tweet, and blocks targeting them. Reconnect resumes on the next tweet. Fewer than two connected competitors pauses the game. One competitor left because someone finished or left ends the game instead of pausing.
- Late join closes after the first rank. V1 still admits an approved player on the next tweet, with a fresh 5+1 and no inherited effects, up to 16. A finished player cannot rejoin that game.
- First player is random. Direction still starts clockwise and persists. With exactly two competitors, U dönüşü also skips.

The provisional weight table is now the special-card catalog: 60 specials. Each match samples 240 comments from the 472-comment catalog. Viral oldu stays at 2. The sentence above records the conflict that existed before that approval.

UI constraint: keep the current layout, card faces, flights, and routes. `phaseNotice`, the action row, and `RulesContent` currently tell the player there is no turn order. Those strings must change with the rules. That is copy, not a new visual system. Hover / long-press help is specified in V1 and should be a later slice on the existing card, not a face redesign.

## Special card compatibility matrix

Categories in V1: normal action, reaction, comment support. Linç and Viral oldu are both action and reaction. Retweet inherits the copied card’s category.

| Card | Today | V1 delta | Engine fate |
|---|---|---|---|
| Linç | +2 in the special window or as a chain redirect. Chain does not rotate the table. | Same stack, but the opening play spends the normal turn. Reactions do not. After the chain, the turn resumes at the attacker’s next eligible seat. Any other competing player may be the new target, including an earlier attacker. | Keep chain math. Change who may open it and where play resumes. |
| Viral oldu | +4. Retweet cannot copy it. Cap 2. | Stacks like Linç. Retweet may copy it. Cap 2 stays, including minted cards. | Keep value and cap. Drop the copy ban when the turn engine lands. |
| Linç Savar | Reaction only. Cancels the whole chain. Not an active-limit play. Playing it sets `lastEffect` to shield, which later Retweets refuse. | Still reaction-only and still cancels the whole chain. A cancelled chain must not replace game-wide Retweet memory. | Keep cancel. Stop writing shield into permanent memory. |
| Engelle | Target skips the entire next round (specials, comments, notes) and is not penalized for skipping. Can still be attacked. | Skip the target’s next actual normal turn only. Persists across tweets. Does not stack. Does not block reactions. Consumed when that turn would start. If every eligible player is blocked, consume those skips and continue. | Replace round status with a one-shot turn skip. |
| Edit | Exactly two other hand cards. Reserved comment cards are illegal. Redraws cannot be the cards just discarded. | Up to two other hand cards. Draw the same number of mixed cards. Last-card play is legal even with no other card, and must not refill the finisher. | Relax the count. Add the last-card exception. |
| DM kutusu | After the DM card leaves, both sides need a card. Random one-for-one swap. A swapped reserved card clears that hidden selection. | Cannot target a zero-hand player. Locked submissions stay out. The played DM is not part of the swap. Statuses stay with their owners. A last-card play that cannot swap finishes the actor and leaves the target hand unchanged. | Keep the random swap for the normal case. Exclude locked cards. Skip an impossible transfer. |
| Gündem değişti | Opens another tweet during `SPECIAL_TURNS` only. Does not return comments or clear supports. | Replace the tweet. Return locked physical comments to active owners. Discard finished owners’ comments. Consume support specials. Clear bonuses and custom text. Do not roll back earlier effects. Mavi tik and Gölge ban end because the tweet changed. Next normal player starts. | Replace the effect body. Tweet opening helper can stay. |
| Klavye delikanlısı | Hidden selection. Card replaces the comment. 200 graphemes. Win consumes the card. Loss draws one. | One normal action, this card alone. Mandatory 90 s, early submit allowed. 280 grapheme clusters. Timeout submits a valid draft, otherwise the card stays and the turn ends. | New command and deadline. Accounting of win/loss can stay. The live cap stays 200 until that command is wired. |
| Başa sabitle | Free of the active limit. Can ride along with Flood. Always consumed. On a win, discard one extra hand card in `RESOLUTION`. | Play with exactly one comment as the action. On a win, 15 s to discard one extra hand card with no effect. Skip that step if the winner has finished or has no cards. Not combined with Flood. | Drop the Flood combo and the “always outside the limit” rule. Keep the bonus discard step. |
| Gölge ban | Next round: no specials except chain +2/+4 and Linç Savar. Draw and exchange still allowed. | Current tweet only. Blocks normal specials and comment support. Reactions, including reaction Retweet, stay legal. Not stackable. Cleared by every new tweet, including Gündem değişti. | Retarget the window from next round to this tweet. |
| Retweet | Copies this round’s last open special, except Viral oldu, Retweet, and Linç Savar. New target. Not a chain response. Hidden keyboard/Flood/pin plays are not recorded. | Game-wide memory, cleared on rematch. Copies the last valid original effect, including Viral oldu, with that effect’s category and requirements. Never copies Retweet. During a chain it may copy the latest attack immediately. A resolved chain commits its latest original attack type. A cancelled chain and any rejected action leave the previous memory. | Replace memory and copy rules when the turn engine lands. Overrides the exclusion list in `DECISIONS.md`. |
| Takipten çık | Give any one hand card, including a reserved comment, which clears that selection. Last card finishes the giver. | Give one other hand card. Cannot target zero hands. Locked cards cannot move. Normal play needs another card. A last-card play that cannot give a card finishes the actor and leaves the target hand unchanged. | Keep the transfer. Exclude locked cards. Skip an impossible gift. |
| Hesap çalındı | Swap remaining hands, clear both hidden selections, keep limits and penalties. One-card result counts as Son Yorum called. Last-card play can hand the target an empty hand and finish them. | Swap remaining hands only. Locked cards and statuses stay. Cannot target zero hands. Must not refill a player who just finished. No automatic Son Yorum call. A last-card play that cannot exchange finishes the actor and leaves the target hand unchanged. | Keep the hand swap for two non-empty remaining hands. Skip an impossible exchange. |
| Topluluk notu | After reveal, sequential play-or-pass. Target’s revealed comment is replaced, possibly after an automatic voluntary draw. Flood: caller picks which comment. Keyboard text becomes a real comment. | Normal action, before the all-in reveal. Targets a submitted active player. Returns physical comments, deletes custom text and support bonuses, consumes support specials, and puts the target back on normal turns. | Replace the phase. Do not keep reselect-after-reveal. |
| Mavi tik | Next round, the holder cannot be the target of attack, Engelle, Gölge ban, DM, Hesap, Takipten çık, or Topluluk notu. Card stays in hand if the command is rejected. | Current tweet only. Blocks targeted specials. Does not block global effects or Son Yorum penalties. Does not undo a penalty already taken. Not stackable. Cleared on every new tweet. | Keep “reject and do not spend the card”. Change the duration and the Son Yorum exception. |
| U dönüşü | Flips persistent direction. Does not grant another action, including with two players. Note order uses the new direction. | Flips persistent direction. With two active competitors, counting players who have already submitted, it also skips. | Keep the flip. Add the two-competitor skip. |
| Flood | Two comments plus this card, one hidden entry. Win discards both comments. Loss draws two. Can include Başa sabitle. | One action with two comments. Shown and judged separately. If either comment is the winner, both are consumed. If both lose, draw two. No pin combo. | Keep two-comment accounting. Judgement target becomes a comment, not the whole entry. |

Last-card rule for every special: the play is legal when it empties the hand even if the usual “need other cards in hand” check would fail. Effects that would draw or swap cards back to that player do not. Effects that still mean something for the players who remain do run. A finished player is an illegal later target.

## Affected files and components

Engine, change or replace:

- `packages/engine/src/types.ts` — phases, timers, turn, submission, statuses, Retweet memory, Son Yorum incident, draw-decision and pre-confirm selection.
- `packages/engine/src/reducer.ts`, `commands.ts`, `effects.ts`, `round.ts`, `phase.ts`, `lifecycle.ts`, `finish.ts`, `players.ts`, `selectors.ts`, `events.ts`, `errors.ts`, `deck.ts`, `invariants.ts`, `setup.ts`.
- `packages/engine/src/limits.ts` and `rng.ts` stay. Limits stay 2–16 and 5+1.

Server:

- `apps/server/src/rooms/logic.ts` — command map and timer fields.
- `apps/server/src/rooms/projection.ts` — `AwaitKind` to deadline. New mandatory deadlines are not the nullable host timers.
- `apps/server/src/rooms/manager.ts` — grace auto-act, pause when fewer than two connected competitors, host transfer, snapshot restore.
- `apps/server/src/transport/socket.ts` — event list comes from shared. Queue and auth stay.
- `apps/server/src/persistence/store.ts` — same transaction shape. Add an explicit snapshot schema version and refuse a pre-V1 game blob. There is no migrator today, and the state shape will not load safely.

Shared and content:

- `packages/shared/src/contracts.ts`, `validation.ts` — envelopes, timer object, keyboard length.
- `packages/content` — no count change in this refactor unless weights are approved.

Client, rewire only:

- `apps/web/src/pages/PlayPage.tsx` — action row, turn cue, host judgement. Keep the table structure.
- `apps/web/src/pages/LobbyPage.tsx` — three host timers instead of four. Same preset control.
- `apps/web/src/game/GameContext.tsx`, `cardPlay.ts`, `selectionDraft.ts`, `labels.ts`.
- `apps/web/src/game/table/phaseNotice.ts`, `feel.ts`, `playFlight.ts`. Point cues at the new public fields. Do not retune the 420 ms flights.
- `PlayingCard`, `CardBack`, `CardMark`, `Piles`, `PlayerRail`, `TweetPost`, `ActivityLog`, `DrawFlightOverlay`, `sound.ts` stay.
- `apps/web/src/site/RulesContent.tsx` and the in-game rules dialog — phase copy becomes false the moment the engine changes. Update in the same release. Do not restyle the page.

Preserve as-is: lobby flow, routes, feedback, reconnect token, rate limits, owner approval, Turkish strings for unchanged chrome.

## State machine transition proposal

Room status stays `lobby | playing | finished`. Engine phases shrink to:

```text
TURN  --all eligible submissions locked-->  EVALUATION
EVALUATION  --host picks one comment-->  PIN_BONUS or next TURN
PIN_BONUS  --discard or skip-->  next TURN
any  --one competitor left, or hand-empty finish of the second-to-last-->  FINISHED
```

`TURN` is not “everyone acts once”. `currentPlayerId` advances in `direction` through connected, active, not-yet-submitted players. Skip a player who has already submitted, already finished, left, or is disconnected. Consume one Engelle skip when that player would otherwise receive this turn.

Overlays inside `TURN`, stored as data, not extra phase names:

- `pendingAttack` — reaction. Normal cursor waits. Resume at the original attacker’s next eligible seat. Submitted cards stay locked.
- `drawDecision` — this turn’s single drawn instance. Only that card may be played; otherwise keep it and end. Fresh 10 s only when the normal host timer is on.
- `pendingChoice` — target, Edit cards, or Takipten çık card+target. 15 s. Cancel before confirm returns the special to the hand and resumes the normal timer’s remainder. Confirm cannot be undone.
- `keyboardDraft` — 90 s. Early submit allowed.

Instant, not a phase: reveal when no eligible competitor still owes a comment. Gündem değişti returns physical submissions and opens the next tweet without a host `nextRound`. Topluluk notu unlocks one player and continues the same tweet.

`EVALUATION` is today’s discussion: host picks one comment, timeout does not pick. `PIN_BONUS` is today’s resolution, only after a pinned comment wins, and it pauses the next tweet.

Finish check runs at the end of every accepted command, as `settle` does now. Hand length 0 ranks that player immediately. Their locked submission, if any, stays in the contest and cannot be replaced if it loses. Hand length 1 opens a Son Yorum incident. A new tweet does not close it.

Pause is outside the phase enum, as it is now (`paused` on the room view). Trigger: fewer than two connected active competitors, or everybody disconnected. Preserve remaining deadlines across the pause. Do not pause when a leave or finish leaves one competitor; end the game and cancel pending effects.

Proposed command set inside the reducer:

| Command | Replaces |
|---|---|
| `playComment` | `selectComment` + `lockComment` for a plain comment, Flood, or pin+one comment |
| `playSpecial` | same name, legal only on the actor’s turn unless it is a reaction |
| `respondAttack` | same |
| `drawCard` / `keepDrawn` / `playDrawn` | `drawCard`; deletes `exchangeSpecial` |
| `cancelChoice` / `confirmChoice` | free-form payload fields on `playSpecial` for choices that now have a deadline |
| `submitKeyboard` | keyboard half of `selectComment` |
| `callLast` / `reportLast` | same names, new legality |
| `chooseWinner` | same, but the id is a submitted comment instance |
| `leaveGame` / `transferOwner` / `approveJoin` / `autoAct` | same |

Delete `passSpecial`, `passComment`, `passNote`, `reselectComment`, `exchangeSpecial`, `skipWinner`, and `nextRound` once the automatic tweet advance exists. `pinDiscard` stays for the bonus step.

`autoAct` becomes: normal timeout → draw and end; draw-decision timeout → keep and end; reaction timeout → accept; choice timeout → random legal completion; keyboard timeout → submit valid draft or keep the card and end; pin timeout → random discard; Son Yorum grace expiry → open reports, no card draw. Evaluation timeout does not call `chooseWinner`.

## Server-client contract changes

Breaking. In-progress rooms cannot be resumed onto the new state. Bump a snapshot schema version and reject older blobs.

Socket events removed: `game:passSpecial`, `game:exchange`, `game:selectComment`, `game:lockComment`, `game:passComment`, `game:passNote`, `game:reselectComment`, `game:skipWinner`, `game:nextRound`.

Socket events added: `game:playComment`, `game:keepDrawn`, `game:playDrawn`, `game:cancelChoice`, `game:confirmChoice`, `game:submitKeyboard`. `game:playSpecial` payload gains a pre-confirm flow, so a targeted play no longer has to carry every choice in the first packet. Exact field split can follow the reducer commands above. Ack shape, `commandId`, and `expectedVersion` stay.

`TimerSettings` becomes `{ normalTurnMs, reactionMs, evaluationMs }`, still nullable, still lobby-only. Mandatory 15 / 90 / 10 second clocks are not in this object.

`Phase` on the wire becomes `TURN | EVALUATION | PIN_BONUS | FINISHED`. `currentPlayerId` is set during `TURN`, not only during the old note window.

Public additions the UI needs, all non-secret: submission state per player, Son Yorum `grace | reportable | called | closed`, active skip / ban / protection, game-wide Retweet effect id (so the card can explain what it copies), `pendingAttack`, whose pin bonus is open, connectivity. Public must still omit hand contents, unrevealed comment text, keyboard drafts, and which card was given in a hidden transfer.

Private additions: own hand, own unrevealed submission, whether this turn is a draw decision and which instance was drawn, open choice draft, allowed actions, and a reason code per illegal card. Reason codes are for the existing card surface (disabled action or later hover). Do not send another player’s draft.

Events: keep host-only. Add types for turn advance, submission, draw decision, tweet reset by Gündem, Son Yorum grace, and minted cards. Do not put hidden card text in those payloads. `commentsRevealed` stays the first public view of comment text.

Privacy tests to keep as obligations: no other hand in any socket payload; host history is not broadcast to other players; reveal is the first time comment text or keyboard text leaves the owner’s private view.

Duplicate tabs: the server still keeps every socket until the last one closes. Latest-connection-wins is approved and belongs to the connectivity phase, not Phase 1.

## Implementation phases

Each phase is reviewable on its own. Phases after 1 wait for a separate approval before code starts.

1. **Snapshot and contract skeleton.** Done. New rooms are schema 0. A missing stamp still loads. Schema 1, and a schema-0 blob whose phase is a turn phase, are refused without deleting or rewriting the row. V1 phases, the three-timer object, turn-state types, and future command/event schemas exist and are tested. They are not registered on the socket and `reduce` does not run them. The lobby still saves the four legacy timers, because the phase engine is still live and the lobby must not change in this phase. That is a deliberate deviation from the earlier “lobby saves three timers” line.

2. **Turn cursor and deal.** Depends on: 1. Random first player, direction, skip submitted / disconnected / blocked seats, one action ends the turn. U dönüşü counts every active competitor, including those who already submitted. Acceptance: 2, 3, and 16 player scripted games advance only the legal seat; a rejected command does not move the cursor; card totals still match the invariant. Do not start without a new approval.

3. **Draw and deck.** Depends on: 2. Turn-draw, comment-guaranteed voluntary draw, mixed penalties, discard recycle, minting with the Viral cap. Acceptance: conservation holds for original and minted ids; a mint never duplicates a card that is in a hand or a locked submission; shortfall forgiveness is gone; catalog copy counts are unchanged.

4. **Submit, reveal, judge.** Depends on: 2. Zero comments after every obligation is cleared opens the next tweet. An already locked submission survives a temporary disconnect. `chooseWinner` addresses a comment instance. Acceptance: no public comment text before reveal; host must pick one when a comment exists; losers draw one per comment; finished players draw zero; next tweet starts at the winner without `nextRound`; Flood comments are separate choices; pin bonus still pauses that start.

5. **Attack chain.** Depends on: 2 and 4. A resolved chain commits its latest original attack type. A cancelled chain keeps the previous memory. Pause wins over attack auto-accept. Acceptance: +2/+4 stack, shield clears without writing memory, resume seat is the attacker’s next eligible player, a finished attacker is not a later target, a two-player finish cancels the chain.

6. **Remaining specials.** Depends on: 3, 4, and 5. An impossible last-card DM, Takipten çık, or Hesap finishes the actor and does not change the target hand. Gündem değişti starts the next tweet at the next eligible seat after the actor. One card per increment if a review needs it: Engelle, Edit, DM, Gündem, Klavye, pin, Gölge ban, Retweet, Takipten çık, Hesap, Topluluk notu, Mavi tik, U dönüşü, Flood. Acceptance for each: one legal success, one wrong-turn rejection, one illegal target, last-card behavior as specified, idempotent retry.

7. **Son Yorum.** Depends on: 2. Invalid reports are rejected with no penalty. The grace clock runs beside an open choice. A pause freezes it. Acceptance: grace is 10 s and does not spend the turn; a later report and a late call are serialized; one report per incident; eligibility survives a tweet change until the hand count changes, the call lands, or the player finishes; Mavi tik does not block the report; playing the last card closes it.

8. **Timers and connectivity.** Depends on: 2, 5, 6, and 7. The 30-second grace stays. A paused room may let a returning player act on the current tweet; locked submissions stay locked. Latest connection wins in this phase. Acceptance: normal / reaction / evaluation match V1; mandatory 15 / 90 / 10 s clocks fire with unlimited host timers; pause under two connected competitors restores the same snapshot, drafts, and remaining time; a leave of the current attack target ends the chain with no penalty; one remaining competitor ends the game.

9. **Client wiring.** Depends on: the contract from the phase that introduced each command. Reattach `PlayPage` actions, lobby fields, labels, and flight cues. Acceptance: existing draw and play flights still run off confirmed snapshot diffs; reconnect does not replay them; 1280×720, 1366×768, 1920×1080, and a 360 px width still show the same table regions; reduced motion still short-circuits. No new dependency and no new card art.

10. **Rules copy and docs.** Depends on: 9. Update `RulesContent`, in-game help, `DECISIONS.md`, `GAME_DESIGN.md`, `CARD_INTERACTIONS.md`, `TECHNICAL_DESIGN.md`, and `TEST_PLAN.md` so they match the shipped rules. Acceptance: a player reading the rules page sees turns, not the simultaneous window.

Hover / long-press explanations wait until phase 9 and stay off the card face. V2 (series scoring, anonymous judging, configurable deck, configurable hand size, disabling a special type) is out of scope.

## Test strategy

Current suite, this checkout: engine 159, server 36, web 34, shared 5, content 5. Server tests use PostgreSQL and drop/create `son_yorum_test`.

Preserve, updating only fixtures the new state shape forces:

- `packages/engine/test/rng.test.ts`
- `packages/content/src/catalog.test.ts` until copy counts are explicitly changed
- `packages/shared/src/validation.test.ts` nickname, room code, and timer bounds (retarget field names)
- `apps/server/test/lobby.test.ts`, `feedback.test.ts`, `src/app.test.ts`, `src/config.test.ts`
- `apps/server/test/connection.test.ts` identity, token-not-code, rate limit, TTL, restart restore
- `apps/server/test/game.test.ts` deal counts, privacy, idempotency, command serialization
- `apps/web` `drawFlight.test.ts`, `playFlight.test.ts`, `cardVisual.test.ts`
- Invariant and conservation checks, including after the mint path exists

Update in place:

- `setup.test.ts` — random first player, new initial phase
- `attack.test.ts` — resume seat, Retweet-in-chain, memory not updated on shield
- `ranking.test.ts` — finish with a live submission, spectator cannot be targeted
- `resolution.test.ts` — no `skipWinner` on the happy path, no `nextRound`, finished players do not draw
- `last-call.test.ts` — 10 s grace, cross-tweet report, no auto-call on Hesap
- `lifecycle.test.ts` — late join after a rank, leave cancels attack with no penalty, auto-act table
- `connection.test.ts` disconnect and timer cases — pause below two connected competitors, not “pass after 30 s” unless that grace is re-approved
- `feel.test.ts`, `cardPlay.test.ts`, `selectionDraft.test.ts`, `phaseNotice.test.ts`
- `simulation.test.ts` — new legal action generator

Replace, because they encode the simultaneous window:

- `special-turns.test.ts` (pass-until-comments, draw that does not end the turn)
- `specials.test.ts` cases for next-round block / shadow / verified, exchange, active-card limit, Retweet exclusions, two-player reverse with no skip
- `selection.test.ts` lock-during-specials and comment pass
- `selection-specials.test.ts` note window, pin+Flood, 200-character keyboard
- The “full round: specials, hidden selection, reveal, next round” socket test in `game.test.ts`

New tests, all deterministic, before the matching phase is called done:

- 2, 3, and 16 players: turn order, reverse, skip, submitted players skipped but targetable
- Each of the 17 cards: success, wrong turn, bad target, last card, retry with the same `commandId`
- Attack stacks, shield, Retweet memory across tweets and rematch reset
- Reveal privacy, host-only events, stale version
- Timer expiry for normal, reaction, evaluation, 15 s choice, 90 s keyboard, 10 s draw decision, 10 s grace
- Disconnect, reconnect snapshot, pause, leave, late join, rematch
- Deck recycle and mint cap
- Concurrent call versus report on one room queue

`TEST_PLAN.md` ids T24, T26, T27, and T34 were already open in `PROJECT_STATUS.md`. Do not claim them done as part of this refactor unless a phase actually covers them. T26 and T27 are outside the mechanics change.

Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` at the end of each implementation phase. Server tests are not green unless PostgreSQL accepted the suite. Browser checks for phase 9 are manual at the four widths above, with animation on and off. There is still no Playwright suite.

## Baseline validation results

Commands run on 8 December 2026 against this checkout. The 6 December report (219 tests, web 14) is not the current baseline. Web is now 34 tests because of the flight and visual tests added after that report.

| Command | Result |
|---|---|
| `pnpm format:check` | Passed. Prettier reported all matched files formatted. |
| `pnpm lint` | Passed. `eslint .` exited 0. |
| `pnpm typecheck` | Passed. engine, shared, content, server, and web. |
| `pnpm build` | Passed. Web `dist/assets/index-DQVwNoqw.js` 496.54 kB (gzip 150.51 kB), CSS 27.52 kB (gzip 6.15 kB). Server `dist/index.js` 163.16 kB. |
| `pnpm test` (first run, Docker stopped) | Failed before server tests. `connect ECONNREFUSED` on `127.0.0.1:5432` and `::1:5432`. Engine 159, content 5, and shared 5 had already passed. Web did not finish in that process. |
| `pnpm --filter @son-yorum/web test` | Passed. 7 files, 34 tests. |
| `pnpm test` (retry, Postgres healthy) | Passed. 27 files, 239 tests. Engine 159 (12 files), content 5, shared 5, web 34 (7 files), server 36 (6 files). |

Retry conditions: Docker 29.10.1, `son-yorum-postgres-1` (`postgres:17-alpine`) up and healthy, `127.0.0.1:5432`. Server tests recreated `son_yorum_test`. No browser pass was run. This audit did not change the tree except by adding this file.

### Phase 1 validation (same day, after the contract work)

PostgreSQL was healthy. All five commands passed.

| Command | Result |
|---|---|
| `pnpm format:check` | Passed. |
| `pnpm lint` | Passed. |
| `pnpm typecheck` | Passed. engine, shared, content, server, web. |
| `pnpm test` | Passed. 30 files, 254 tests. Engine 165 (13 files), server 40 (7 files), web 34 (7 files), shared 10 (2 files), content 5. |
| `pnpm build` | Passed. Web CSS hash unchanged (`index-DL-YdYDE.css`, 27.52 kB). JS 496.60 kB (gzip 150.55 kB). Server `dist/index.js` 166.49 kB. |

The 15 new tests cover snapshot acceptance and rejection, the phase reducer refusing `playComment`, the three-timer schema, grapheme limit, and public-event privacy. No existing test was removed or weakened.

## Playtest status

The turn engine is the only gameplay engine. Server commands, persistence, and the table controls call it. The phase reducer, its socket events, and its engine tests are gone. Replacements are listed in `PROJECT_STATUS.md`.

Still deferred, on purpose:

- Advanced animation and adaptive hand geometry.
- Production release work.
- Resuming a schema 0 room. Those rows stay in the database and are refused.

## Approved resolutions

The 18 gameplay resolutions and the technical safeguards are recorded in `GAME_DESIGN_V1.md`. The live match deck samples 240 comments and uses the 60 shipped specials. The content catalog holds 166 tweets and 472 comments.

Remaining risks for the playtest, not open rules:

- A room saved by the phase engine cannot be opened on this build.
- Keyboard text is saved when the field loses focus. A refresh before that can drop unsent keystrokes.
- The host activity list is rebuilt from stored events when that host resumes. Other players still do not receive it.
- Evaluation timeout reminds the host. It never picks a winner.
- Card faces still use the short blurbs. Hover, keyboard focus, and a long press show the effect, category, and why a card cannot be played. That text sits outside the face.
- Two players in one browser need two tabs. One tab’s refresh uses that tab’s session only.
