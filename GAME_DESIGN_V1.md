# Son Yorum! — V1 Game Design Specification

Status: approved and implemented for the first playtest. The 8 December 2026 resolutions below override conflicting legacy documentation, including the phase-engine rules in `DECISIONS.md`. The live game is the sequential turn engine (`TURN`, `EVALUATION`, `PIN_BONUS`, `FINISHED`). Schema 0 rooms are not loaded. Turkish player-facing text; English technical specification.

## Approved resolutions

Recorded 8 December 2026. These are approved rules, not open questions.

1. **Reconnect deadlock.** If the game is paused because fewer than two competitors are connected, a returning player may become eligible during the current tweet so the game can resume. Existing locked submissions stay locked.
2. **Pause versus attack.** Pause takes precedence over automatic attack acceptance. Resolve the pending attack after resume.
3. **Disconnect grace.** Keep the existing 30-second disconnect grace.
4. **Disconnected submissions.** A comment that was already submitted stays in the contest.
5. **Two-player reverse.** Count every active competitor, including players who have already submitted.
6. **Retweet memory.** A successfully resolved attack chain commits its latest original attack type. A cancelled chain keeps the previous memory. A rejected action never updates memory.
7. **Last-card transfers.** Playing DM kutusu, Takipten çık, or Hesap çalındı as the last card finishes that player. A transfer that cannot be completed is skipped. The target's hand stays as it was.
8. **Comment support requirements.** Flood needs two physical comments. Başa sabitle needs one. The last-card rule does not waive those requirements. Klavye delikanlısı needs no physical comment.
9. **Independent deadlines.** Son Yorum deadlines run on their own, separate from the normal turn and from card-selection deadlines.
10. **Invalid reports.** Reject an invalid Son Yorum report. The reporter is not penalized.
11. **Zero comments.** When no valid submission remains and every submission obligation is cleared, open the next tweet automatically.
12. **Pause and drafts.** Freeze every deadline while the game is paused. Keep private drafts and restore the remaining durations on resume.
13. **Character counting.** Klavye delikanlısı allows at most 280 grapheme clusters.
14. **Deck composition.** Each match uses 240 comments and 60 special cards. The shipped special-card weights stay fixed. The 23 December 2026 catalog is larger: 164 tweets and 558 comments, 86 of them picture comments. A new match or rematch samples 240 unique comments with the injected RNG and uses every tweet. Tags do not filter that sample. A saved match keeps the cards already dealt.
15. **Late joining.** An approved new player may enter on the next tweet after the first competitor has finished, while the game is still running. A finished competitor cannot re-enter that game.
16. **Retweet exclusions.** Viral oldu can be copied. Linç Savar cancels the chain and does not update permanent Retweet memory.
17. **Automatic progression.** After the host's judgement and any Başa sabitle bonus, the next tweet starts on its own. There is no host confirmation button.
18. **Gündem değişti.** The next tweet starts with the next eligible player after the actor, in the current direction.
19. **Optional voting (FEATURE-002, 23 December 2026).** In a multiplayer lobby the host chooses how winners are decided: host selection (default) or voting. The choice is locked during the game and kept on rematch. See "Evaluation and voting" below.
20. **Single comment.** When exactly one revealed comment remains, it wins automatically in both modes. This replaces the earlier rule that even a single comment needed host approval.
21. **Departure during evaluation.** A player who leaves after the reveal keeps their revealed comment, and their submitted vote, in the contest. Their hand is discarded as before.
22. **Host pause (28 December 2026).** The current host may stop and resume a running game (`room:pause`). While stopped, every game command, automatic timeout, connection lapse and vote completion is refused (`GAME_PAUSED`), every deadline is frozen, and on resume the frozen interval is added to every running clock. Leaving, kicking, approving joins and host transfer keep working. A rematch starts unpaused. This replaces the earlier rule that the host cannot pause manually.
23. **Starting hand size (1 January 2027).** The host chooses 3–8 starting comments in the lobby; single-player has the same choice. The default stays five and every hand still gets exactly one special. Late joiners get the same number. The choice is locked during the game and kept on rematch. A room saved without the setting uses five.
24. **Deck language (1 January 2027).** The host chooses the Turkish or English tweet and comment deck in the lobby; single-player has the same choice. A new room starts with its creator's interface language. The two decks are never mixed and the 17 special cards, copy counts and rules are the same for both. The choice is locked during the game and kept on rematch. A room saved without the setting is Turkish. The interface language is a separate, per-browser preference.
25. **Caps-only match (1 January 2027).** The host may choose to play with picture comments only; single-player has the same choice. The 240 comment cards are then copies of the deck's pictures, spread evenly, so one picture can come up more than once, but never twice in one starting hand. Special cards are unchanged, so Klavye delikanlısı still adds a written comment. The choice appears only when the chosen deck language has at least 30 pictures. It is off by default, locked during the game and kept on rematch.

Approved technical safeguards, to be implemented in the phase that owns each one: serialized idempotent commands, server-authoritative deadlines, rejection of stale or invalid commands, no private data in an unauthorized payload, and latest-connection-wins for duplicate tabs. A refresh restores the authoritative snapshot. Animation is presentation only.

## Core rules
- Private rooms, 2–16 players, no account; room code/link. Fixed host role independent of competitive status.
- Start with five distinct comment cards (the host may choose 3–8) and one guaranteed special per player. The playable deck is 240 sampled comments and 60 specials (80/20). The comment catalog holds 472 comments; every tweet in the 164-tweet catalog enters the tweet deck. Playtest weights are Linç 6, Viral oldu 2, Linç Savar 5, Engelle 4, Edit 4, DM kutusu 4, Gündem değişti 3, Klavye delikanlısı 4, Başa sabitle 3, Gölge ban 3, Retweet 3, Takipten çık 4, Hesap çalındı 2, Topluluk notu 3, Mavi tik 4, U dönüşü 3, Flood 3. Viral oldu stays capped at two copies.
- Random first player, clockwise direction. Direction persists across tweets. One normal action per turn: play comment, play special, or draw one card and either play only that newly drawn card or keep it and end turn. Drawing is allowed even with playable cards. If hand contains no comment, voluntary draw guarantees a comment; penalty draws are mixed/random.
- Same tweet remains until all eligible competitors have submitted comments. Submitted players skip normal turns but may be targeted and react. Submitted cards are locked outside hand; excluded from swaps/transfers. Reveal all comments simultaneously, with owners, only after submissions complete. No host access to hidden comments before reveal. If no valid submission remains once every obligation is cleared, open the next tweet automatically.
- In host mode the host selects exactly one winning comment, including own comment. In voting mode the players vote (see "Evaluation and voting"). A single remaining comment wins automatically in both modes. Winner discards submitted comment(s); losers discard submitted comments and draw one mixed replacement per submitted comment (custom comment counts as one). Finished players never receive replacements. After judgement and any pin bonus, the next tweet starts automatically with the winning player if eligible, otherwise the next eligible seat in the current direction.
- Last card played means immediate, irreversible ranked finish, regardless of type. Last-card special is legal even if its usual self-hand requirements cannot be satisfied, except Flood and Başa sabitle, which still need two and one physical comments. Effects on remaining players continue when meaningful; effects that refill the winner's hand do not. A finished player's submitted comment can still compete. Finished players cannot be targeted, penalized, or returned to competition. When only one competitor remains (excluding permanent departures, not temporary disconnects), assign final rank and end immediately; cancel pending effects.
- Public: total hand count, submission state, Son Yorum status, active effects, rank, connectivity. Private: hand contents/category counts and unrevealed comments. Host-only event history; no permanent history sidebar for regular players.

## Evaluation and voting
- **Mode.** Lobby only, multiplayer only: `Oda sahibi seçer` (host selection, default) or `Oylama` (voting). A single-player room always uses host selection.
- **Minimum.** Starting or rematching a voting match needs at least three connected human seated players. If players later leave or disconnect, the match keeps voting.
- **Voters.** Every human player who has not left the game, including finished players and the host, has one vote. Self-voting is allowed. Bots, players waiting to join and spectators do not vote. A vote cannot be changed.
- **Candidates.** Each revealed comment is its own candidate; each Flood comment is separate. A Klavye delikanlısı text is one candidate.
- **Secrecy.** While voting is open, the table shows only how many players have voted. After voting closes, the total for each comment is shown. A player's own vote is visible only to that player. Who voted for what is never shown, logged or sent to anyone.
- **Closing.** Voting closes when every connected voter has voted. A disconnected player who has not voted is excused immediately. A player who reconnects while voting is still open may vote. Votes already cast, and revealed comments, stay after their owners leave.
- **Pause.** No vote can be cast and voting cannot close while the game is paused. The voting clock is frozen and resumes with the remaining time.
- **Result.** The comment with the most votes wins. If several comments share the most votes, the host chooses among those tied comments only. If voting closes with no votes, the host chooses among all revealed comments.
- **Timer.** An optional voting timer (unlimited by default) is set in the lobby. On expiry the votes already cast are counted. A host tie-break or zero-vote host choice uses the evaluation timer, which stays a reminder only.
- Scoring, replacement draws, Başa sabitle bonus and the next-tweet rule are the same in both modes.

## Special cards and tutorial categories
| Card | Category | Effect |
|---|---|---|
| Linç | Action / reaction | Target another eligible player; +2 attack, stackable. |
| Viral oldu | Action / reaction | +4 attack, stackable. Copyable by Retweet. |
| Linç Savar | Reaction | Cancel entire pending attack chain. Does not update permanent Retweet memory. |
| Engelle | Action | Skip target's next actual normal turn; persists across tweets, nonstacking; does not prevent reactions. |
| Edit | Action | Choose up to two other hand cards, discard and draw equal mixed replacements. |
| DM kutusu | Action | Randomly swap one remaining hand card with target. A last-card play that cannot swap finishes the player and leaves the target's hand unchanged. |
| Gündem değişti | Action | Replace tweet, return locked physical comments to active owners, discard finished owners' comments; cancel support bonuses/custom text, consume specials; prior effects not rolled back. The next tweet starts with the next eligible player after the actor. |
| Klavye delikanlısı | Comment support | Submit custom comment using this card alone; 280 grapheme clusters, 90 seconds; win consumes it, loss draws one replacement. |
| Başa sabitle | Comment support | Play with one physical comment as one action; if comment wins, choose and discard one extra hand card without triggering its effect. Cannot be played without that comment. |
| Gölge ban | Action | Target cannot use normal specials or comment support for current tweet; reactions remain allowed. |
| Retweet | Dynamic joker | Copy last valid original special effect and its category/requirements; fresh target; never recursively copy itself. Viral oldu is copyable. |
| Takipten çık | Action | Give one chosen other hand card (any type) to target. A last-card play that cannot give a card finishes the player and leaves the target's hand unchanged. |
| Hesap çalındı | Action | Exchange remaining hands with target. A last-card play that cannot exchange finishes the player and leaves the target's hand unchanged. |
| Topluluk notu | Action | Return target's submitted physical comment(s), remove custom text and support bonus; target rejoins normal rotation. |
| Mavi tik | Action / reaction | Protect self from targeted special effects for current tweet; not global effects or Son Yorum penalties. As an attack reaction (21 December 2026): the target gains this protection and the whole pending chain passes, unchanged, to the next eligible seat in the current direction (skipping protected, finished, departed and disconnected players). No eligible seat cancels the chain. Neither outcome updates Retweet memory. |
| U dönüşü | Action | Reverse direction. With two active competitors, counting players who have already submitted, it also skips. |
| Flood | Comment support | Play with two physical comments as one action; separately displayed and judged; either wins means both consumed, both lose means two replacements. Cannot be played without those two comments. |

Tutorial must explain three categories (normal action, reaction, comment support), dual-category attacks and dynamic Retweet. Desktop hover and mobile long press show explanations, current eligibility/reason, and Retweet's current copied effect. Do not clutter card faces.

## Special interactions
- Attack chain pauses normal order. Target may stack +2/+4 (including Retweet), use Linç Savar, use Mavi tik to pass the chain on unchanged, or accept cumulative penalty. Any other eligible target may be selected, including prior attackers still competing. Reactions do not consume normal turns; resume at original attacker's next eligible seat. Submitted comments stay locked. Multiple independent chains possible sequentially. A resolved chain commits its latest original attack type to Retweet memory. A cancelled chain does not.
- Retweet memory persists game-wide across tweets, resets on rematch. During a chain it may copy the latest attack immediately. Canceled or rejected effects do not update permanent memory. On successful resolution, record the last valid original effect. No valid context/target means unavailable, except the last-card finish rule, which still does not waive Flood or Başa sabitle.
- Mavi tik and Gölge ban nonstacking, expire on every new tweet including Gündem değişti. Protection does not undo previous penalties. Protected players cannot be targeted by targeted specials. Gölge ban permits reactions including reaction Retweet, and a last-card Linç Savar outside an attack, which finishes the player without a defense effect.
- DM, Hesap and Takipten cannot target zero-hand players. Played special excluded from transfer; locked comments and statuses remain with owners. Normal DM requires a remaining card; normal Takipten requires another card. If the play is the player's last card and the transfer cannot happen, skip the transfer.
- Topluluk notu targets submitted active players only. Gündem and Topluluk return physical comments but consume support specials and cancel bonuses; custom text disappears. Flood requires two physical comments; Başa sabitle requires one.
- Engelle consumed only when player would otherwise have a normal turn. If all eligible players are blocked, consume skips and continue. No stacking. Reactions unaffected.

## Son Yorum
Whenever hand transitions to exactly one card (including transfers, reactions, bonuses), start a fixed 10-second grace period. The grace clock is independent of the turn clock and of any open card-selection clock. Player may call Son Yorum without spending a turn. After grace, other players can report for +2 once per incident. Late call is allowed until report wins race. An invalid report is rejected and does not penalize the reporter. Report eligibility persists across tweets until hand count changes, call succeeds or player finishes. Last card may be played without calling; finish closes report eligibility. Mavi tik does not protect against report. Server serializes competing operations.

## Timers and selections
- Host configures optional normal, reaction and evaluation timers, plus a voting timer in voting mode, in lobby only; default unlimited. Exception (playtest feedback, approved 2026-12-24): an unset normal timer still caps a normal turn at 2 minutes (`MAX_TURN_MS`), behaving exactly like the 2-minute setting. Settings locked during game, retained on host transfer, editable before rematch.
- Normal expiry: auto draw and end. Reaction expiry: accept penalty. Evaluation expiry: reminder only, never auto-select winner. With normal timer enabled, voluntary draw grants fresh 10-second decision period; expiry keeps card and ends. Because an unset normal timer is capped at 2 minutes, the 10-second decision period always applies.
- Mandatory 15 seconds for target selection, Edit selection, Başa sabitle bonus and Takipten target+card combined. Timeout/disconnect completes missing valid choices randomly. Başa sabitle bonus pauses progression; skip if finished/no cards. Discarded bonus special has no effect.
- Klavye delikanlısı: mandatory 90 seconds, max 280 grapheme clusters, early submit allowed; timeout submits valid draft, otherwise keep card and end turn.
- Pre-confirmation selection may be canceled; card stays in hand, normal timer resumes from remaining time; reopening cannot grant extra time. Server must enforce selection deadlines. Post-confirmation effects cannot be canceled by player.
- A game pause freezes every deadline, including Son Yorum, selection, and keyboard drafts. Resume restores the remaining duration and the private draft.

## Connectivity and room lifecycle
- Temporary disconnect preserves hand and submitted comments. After the 30-second grace, skip the normal turn and remove an outstanding submission obligation for the current tweet. A comment already submitted stays in the contest. Reconnect resumes competition on the next tweet, except when the room is paused for lack of connected competitors: a returning player may act during the current tweet so play can resume, and locked submissions stay locked. Temporarily disconnected players cannot be targeted until they are eligible again. If the current attack target's grace expires while the game is not paused, accept the pending penalty. If the disconnect pauses the game, do not auto-accept; resolve the attack after resume.
- Fewer than two connected active competitors due to disconnect: automatic pause, preserve state, drafts, and remaining timers; resume when at least two connected competitors are available. Reconnect must restore the authoritative snapshot. If all disconnected, pause.
- Permanent leave/kick: discard hand and remove submissions (after the reveal, the revealed comment and any vote stay in the contest), mark left (not winner), end attack if departing player is current target, no penalty. Rejoin only as new player with host approval. One remaining competitor triggers game end, not pause.
- Host may select winner (in voting mode: break ties and pick after zero votes), view history, kick and approve joins, and stop or resume the game (resolution 22); cannot end game, skip turns, cancel effects or change timers during game. Finished host remains judge and manager. On host disconnect, after the 30-second grace, transfer to a connected participant; the new host can complete a pending evaluation.
- Late joins: host approval, enter next tweet, the same starting hand as everyone else (5+1 by default), no inherited effects, maximum 16 players. Joining stays open after the first finish while the game is running. A finished player cannot rejoin the same game as a competitor.
- Rematch resets game, decks, direction, ranks, statuses, Retweet memory and voting state; retains room code, participants, host, evaluation mode and timer settings (editable before start). V1 independent games.

## Deck exhaustion
Recycle discard when draw pile insufficient. If still insufficient, generate unique card instances from the match pool, never reuse cards in hands/locked submissions; Viral cap remains two. Minting uses the sampled comments and the 60 specials, not the comments left out of that match. Tweet deck reshuffles used tweets after exhaustion; avoid immediate repeat when possible. The 60-special weight table is the shipped catalog.

## Technical safeguards
Server-authoritative state machine, serialized and idempotent commands, reject stale or invalid actions, no private data in unauthorized payloads. Latest connection wins for duplicate tabs. Refresh restores the snapshot. Animation is presentation only and does not affect state, timing, or results. If a target becomes invalid during selection, reselect a valid target or cancel when none remains. Host transfer preserves a pending evaluation.

## Single-player

Approved only for rooms whose match mode is single. Multiplayer ranking, completion, and host transfer are unchanged.

One human is the room owner, the only jury, and the only human participant. External joins are refused. Bots are engine players, not sockets, and never become owner or jury. They act through the same validated commands as a human. Difficulty changes decision quality only. A bot sees its own hand, public table information, and its own legal actions. It does not see other hands, unrevealed submissions, private drafts, deck order, or hidden random outcomes.

The match ends as soon as the human legally empties their hand, even while bots still hold cards. Bots who already finished keep those placements. The human receives the next natural finish placement. Each still-active bot is then placed by ascending hand size. Equal hand sizes share one placement, and the next different size skips to the following rank. Those placements are marked as remaining-card placements. They are not described as natural finishes. Pending bot actions, timers, attacks, and choices stop. No penalty or draw is applied after this ending. If only one active competitor remains, the existing automatic finish still applies, including when that competitor is the human and still holds cards.

While the human's connection is down, single-player progression pauses and bot actions do not run. Reconnect restores the same snapshot and remaining deadlines. Rematch keeps the human nickname, bot count, difficulty, speed, and timer settings, and deals a new match with the existing catalog sampling rules.

## V2 backlog (not V1)
Confirmed: series with cumulative scoring/ranking; anonymous judging (separate from the V1 voting mode, which shows comment owners); configurable deck composition; configurable initial hand size. Suggested but not explicitly approved: disable individual special types. No V2 implementation during V1 refactor.

## Implementation constraints and verification
Keep the existing approved dark purple minimalist surface, left player list, central tweet/decks, fanned hand, simple SY backs, host-only history, existing routes, and approved draw/play animations. No visual redesign, new dependencies, or unrelated refactors without approval. Implement in incremental reviewed phases, not one giant change. Preserve unrelated tests until the phase that replaces them. The verified pre-change baseline is 239 tests across 27 files.
