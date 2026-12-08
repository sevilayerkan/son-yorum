# Son Yorum! — V1 Game Design Specification

Status: agreed design baseline; implementation not yet verified. This specification supersedes conflicting legacy mechanics. Preserve the approved minimalist UI and existing working animations. Turkish player-facing text; English technical specification.

## Core rules
- Private rooms, 2–16 players, no account; room code/link. Fixed host role independent of competitive status.
- Start with five distinct comment cards and one guaranteed special per player. Mixed draw deck: 240 comments, 60 specials (80/20 initial composition); separate tweet deck, originally planned 100 tweets. Strong specials rarer; Viral oldu maximum two copies in circulation. Exact per-type weights require playtest.
- Random first player, clockwise direction. Direction persists across tweets. One normal action per turn: play comment, play special, or draw one card and either play only that newly drawn card or keep it and end turn. Drawing is allowed even with playable cards. If hand contains no comment, voluntary draw guarantees a comment; penalty draws are mixed/random.
- Same tweet remains until all eligible competitors have submitted comments. Submitted players skip normal turns but may be targeted and react. Submitted cards are locked outside hand; excluded from swaps/transfers. Reveal all comments simultaneously, with owners, only after submissions complete. No host access to hidden comments before reveal.
- Host selects exactly one winning comment, including own comment. Even a single comment requires host approval. No ties or voting. Winner discards submitted comment(s); losers discard submitted comments and draw one mixed replacement per submitted comment (custom comment counts as one). Finished players never receive replacements. Next tweet starts with winning player if eligible, otherwise next eligible seat in current direction.
- Last card played means immediate, irreversible ranked finish, regardless of type. Last-card special is legal even if its usual self-hand requirements cannot be satisfied. Effects on remaining players continue when meaningful; effects that refill winner's hand do not. A finished player's submitted comment can still compete. Finished players cannot be targeted, penalized, or returned to competition. When only one competitor remains (excluding permanent departures, not temporary disconnects), assign final rank and end immediately; cancel pending effects.
- Public: total hand count, submission state, Son Yorum status, active effects, rank, connectivity. Private: hand contents/category counts and unrevealed comments. Host-only event history; no permanent history sidebar for regular players.

## Special cards and tutorial categories
| Card | Category | Effect |
|---|---|---|
| Linç | Action / reaction | Target another eligible player; +2 attack, stackable. |
| Viral oldu | Action / reaction | +4 attack, stackable. |
| Linç Savar | Reaction | Cancel entire pending attack chain. |
| Engelle | Action | Skip target's next actual normal turn; persists across tweets, nonstacking; does not prevent reactions. |
| Edit | Action | Choose up to two other hand cards, discard and draw equal mixed replacements. |
| DM kutusu | Action | Randomly swap one remaining hand card with target. |
| Gündem değişti | Action | Replace tweet, return locked physical comments to active owners, discard finished owners' comments; cancel support bonuses/custom text, consume specials; prior effects not rolled back; next normal player starts. |
| Klavye delikanlısı | Comment support | Submit custom comment using this card alone; 280 characters, 90 seconds; win consumes it, loss draws one replacement. |
| Başa sabitle | Comment support | Play with one comment as one action; if comment wins, choose and discard one extra hand card without triggering its effect. |
| Gölge ban | Action | Target cannot use normal specials or comment support for current tweet; reactions remain allowed. |
| Retweet | Dynamic joker | Copy last valid original special effect and its category/requirements; fresh target; never recursively copy itself. |
| Takipten çık | Action | Give one chosen other hand card (any type) to target. |
| Hesap çalındı | Action | Exchange remaining hands with target. |
| Topluluk notu | Action | Return target's submitted physical comment(s), remove custom text and support bonus; target rejoins normal rotation. |
| Mavi tik | Action | Protect self from targeted special effects for current tweet; not global effects or Son Yorum penalties. |
| U dönüşü | Action | Reverse direction; with two competitors acts as skip. |
| Flood | Comment support | Play with two comments as one action; separately displayed and judged; either wins means both consumed, both lose means two replacements. |

Tutorial must explain three categories (normal action, reaction, comment support), dual-category attacks and dynamic Retweet. Desktop hover and mobile long press show explanations, current eligibility/reason, and Retweet's current copied effect. Do not clutter card faces.

## Special interactions
- Attack chain pauses normal order. Target may stack +2/+4 (including Retweet), use Linç Savar, or accept cumulative penalty. Any other eligible target may be selected, including prior attackers still competing. Reactions do not consume normal turns; resume at original attacker's next eligible seat. Submitted comments stay locked. Multiple independent chains possible sequentially.
- Retweet memory persists game-wide across tweets, resets on rematch. During a chain it may copy the latest attack immediately. Canceled/blocked effects do not update permanent memory; canceled chain leaves prior memory intact. On successful resolution, record last valid original effect. No valid context/target means unavailable, except last-card finish rule.
- Mavi tik and Gölge ban nonstacking, expire on every new tweet including Gündem değişti. Protection does not undo previous penalties. Protected players cannot be targeted by targeted specials. Gölge ban permits reactions including reaction Retweet.
- DM, Hesap and Takipten cannot target zero-hand players. Played special excluded from transfer; locked comments and statuses remain with owners. Normal DM requires a remaining card; normal Takipten requires another card. Last-card finish overrides self-hand requirements.
- Topluluk notu targets submitted active players only. Gündem and Topluluk return physical comments but consume support specials and cancel bonuses; custom text disappears. Flood requires two physical comments; Başa sabitle requires one (subject to last-card finish precedence).
- Engelle consumed only when player would otherwise have a normal turn. If all eligible players are blocked, consume skips and continue. No stacking. Reactions unaffected.

## Son Yorum
Whenever hand transitions to exactly one card (including transfers, reactions, bonuses), start a fixed 10-second grace period. Player may call Son Yorum without spending a turn. After grace, other players can report for +2 once per incident. Late call is allowed until report wins race. Report eligibility persists across tweets until hand count changes, call succeeds or player finishes. Last card may be played without calling; finish closes report eligibility. Mavi tik does not protect against report. Server serializes competing operations.

## Timers and selections
- Host configures optional normal, reaction and evaluation timers in lobby only; default unlimited. Settings locked during game, retained on host transfer, editable before rematch.
- Normal expiry: auto draw and end. Reaction expiry: accept penalty. Evaluation expiry: reminder only, never auto-select winner. With normal timer enabled, voluntary draw grants fresh 10-second decision period; expiry keeps card and ends. No decision limit if normal timer disabled.
- Mandatory 15 seconds for target selection, Edit selection, Başa sabitle bonus and Takipten target+card combined. Timeout/disconnect completes missing valid choices randomly. Başa sabitle bonus pauses progression; skip if finished/no cards. Discarded bonus special has no effect.
- Klavye delikanlısı: mandatory 90 seconds, max 280 characters, early submit allowed; timeout submits valid draft, otherwise keep card and end turn.
- Pre-confirmation selection may be canceled; card stays in hand, normal timer resumes from remaining time; reopening cannot grant extra time. Server must enforce selection deadlines. Post-confirmation effects cannot be canceled by player.

## Connectivity and room lifecycle
- Temporary disconnect preserves hand and submitted comments; skip normal turn and remove outstanding submission obligation for current tweet. Reconnect resumes competition next tweet. Temporarily disconnected/ineligible players cannot be targeted. If current attack target disconnects, auto-accept pending penalty (unless game is paused/ended; precedence needs implementation clarification).
- Fewer than two connected active competitors due to disconnect: automatic pause, preserve state and remaining timers; resume when at least two connected competitors available. Reconnect must restore authoritative snapshot. If all disconnected, pause.
- Permanent leave/kick: discard hand and remove submissions, mark left (not winner), end attack if departing player is current target, no penalty. Rejoin only as new player with host approval. One remaining competitor triggers game end, not pause.
- Host may select winner, view history, kick and approve joins; cannot manually pause, end game, skip turns, cancel effects or change timers during game. Finished host remains judge and manager. On host disconnect transfer to connected participant; new host can complete pending evaluation.
- Late joins: host approval, enter next tweet, initial 5+1 hand, no inherited effects, maximum 16 players. Finished player cannot rejoin same game as competitor.
- Rematch resets game, decks, direction, ranks, statuses, Retweet memory; retains room code, participants, host and timer settings (editable before start). V1 independent games.

## Deck exhaustion
Recycle discard when draw pile insufficient. If still insufficient, generate unique card instances from existing pool, never reuse cards in hands/locked submissions; Viral cap remains two. Tweet deck reshuffles used tweets after exhaustion; avoid immediate repeat when possible.

## Proposed technical safeguards (not separately approved)
- Server authoritative state machine, serialized/idempotent commands, reject stale/invalid actions, no private data in unauthorized payloads. Latest connection wins for duplicate tabs. Refresh restores snapshot. Animation is presentation only; no effect on state/timing/results.
- If target becomes invalid during selection, reselect valid target or cancel if none; no comments after all obligations cleared means new tweet; host transfer preserves evaluation. These are proposed defaults, not independent user-approved rules.
- Clarify before coding: pause/reconnect deadlock when returning player must wait for next tweet; precedence of pause vs attack auto-accept; final-card support without physical comments and targetless last-card effects; exact selection deadline persistence and draft synchronization; Son Yorum penalty during pending selections; Retweet memory commit ordering; two-player reverse with submitted players; exact deck weights and finite cap fallback. Do not silently invent resolutions. Report these in audit and propose minimal consistent behavior.

## V2 backlog (not V1)
Confirmed: series with cumulative scoring/ranking; anonymous judging; configurable deck composition; configurable initial hand size. Suggested but not explicitly approved: disable individual special types. No V2 implementation during V1 refactor.

## Implementation constraints and verification
Keep existing approved dark purple minimalist surface, left player list, central tweet/decks, fanned hand, simple SY backs, host-only history, existing routes and approved draw/play animations. No visual redesign, new dependencies or unrelated refactors without approval. Audit actual repository before edits. Existing historical baseline reported 219 tests passing, not verified against current checkout. Preserve unrelated tests; update obsolete phase-specific expectations explicitly. Add deterministic tests for every rule, 2/3/16 players, disconnect/reconnect, concurrent actions, privacy, timer expiry, rank/finish, card conservation and attack chains. Run project format/lint/typecheck/test/build commands and report actual results. UI testing at 1280×720, 1366×768, 1920×1080 and mobile; animation on/off. Implement in incremental reviewed phases, not one giant change.
