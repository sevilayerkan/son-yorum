import { discardCards, reshuffleDiscardIntoDrawPile } from './deck.js';
import type { GameEvent } from './events.js';
import { INITIAL_COMMENTS, INITIAL_SPECIALS, MAX_PLAYERS } from './limits.js';
import { participantIds } from './players.js';
import type { AwaitKind, GameState } from './types.js';

export interface AwaitedAction {
  playerId: string;
  kind: AwaitKind;
}

/** Who the game is waiting for right now. */
export function awaitedActions(state: GameState): AwaitedAction[] {
  const single = (playerId: string | null, kind: AwaitKind): AwaitedAction[] =>
    playerId === null ? [] : [{ playerId, kind }];
  switch (state.phase) {
    case 'SPECIAL_TURNS':
      return state.pendingAttack
        ? single(state.pendingAttack.targetId, 'attack')
        : participantIds(state)
            .filter((id) => !state.turn.actedPlayerIds.includes(id))
            .map((playerId) => ({ playerId, kind: 'specialTurn' as const }));
    case 'COMMENT_SELECTION':
      return Object.entries(state.selections)
        .filter(([, selection]) => !selection.locked && !selection.passed)
        .map(([playerId]) => ({ playerId, kind: 'selection' }));
    case 'NOTE_WINDOW':
      return state.noteReselect
        ? single(state.noteReselect.targetId, 'noteReselect')
        : single(state.turn.currentPlayerId, 'noteTurn');
    case 'DISCUSSION':
      return single(state.ownerId, 'discussion');
    case 'RESOLUTION':
      return single(state.pendingPinPlayerId, 'pin');
    case 'ROUND_END':
      return single(state.ownerId, 'nextRound');
    case 'FINISHED':
      return [];
  }
}

const AUTO_KINDS: ReadonlySet<AwaitKind> = new Set([
  'specialTurn',
  'attack',
  'selection',
  'noteTurn',
  'noteReselect',
  'pin',
]);

/** The automatic action the server may take for this player, if any. */
export function autoActionFor(state: GameState, playerId: string): AwaitKind | null {
  const awaited = awaitedActions(state).find((action) => action.playerId === playerId);
  return awaited && AUTO_KINDS.has(awaited.kind) ? awaited.kind : null;
}

/**
 * Restarts the wait clock whenever the game starts waiting for something new. The selection
 * phase keeps one clock for everybody, so locking a comment does not reset it.
 */
export function refreshAwait(state: GameState, now: number): void {
  const awaited = awaitedActions(state);
  const key =
    state.phase === 'COMMENT_SELECTION' ||
    (state.phase === 'SPECIAL_TURNS' && state.pendingAttack === null)
      ? `${state.phase}:${String(state.phaseSeq)}`
      : JSON.stringify([
          state.phaseSeq,
          awaited,
          state.turn.actedPlayerIds.length,
          state.pendingAttack?.cardIds.length ?? 0,
        ]);
  if (key !== state.awaitKey) {
    state.awaitKey = key;
    state.awaitStartedAt = now;
  }
}

export function seatedPlayerCount(state: GameState): number {
  const seated = Object.values(state.players).filter((player) => player.status !== 'left');
  return seated.length + state.pendingJoins.length;
}

export function canQueueJoin(state: GameState): boolean {
  return state.rankings.length === 0 && seatedPlayerCount(state) < MAX_PLAYERS;
}

function takeFromDrawPile(state: GameState, kind: 'comment' | 'special', count: number): string[] {
  const taken: string[] = [];
  for (let i = state.drawPile.length - 1; i >= 0 && taken.length < count; i--) {
    const id = state.drawPile[i];
    if (id !== undefined && state.cards[id]?.kind === kind) taken.push(id);
  }
  state.drawPile = state.drawPile.filter((id) => !taken.includes(id));
  return taken;
}

function countAvailable(state: GameState, kind: 'comment' | 'special'): number {
  return [...state.drawPile, ...state.discardPile].filter((id) => state.cards[id]?.kind === kind)
    .length;
}

/** Seats approved late joiners with 5 comments + 1 special; those who cannot be dealt wait. */
export function admitPendingJoins(state: GameState, events: GameEvent[]): void {
  const waiting = [];
  for (const join of state.pendingJoins) {
    if (
      countAvailable(state, 'comment') < INITIAL_COMMENTS ||
      countAvailable(state, 'special') < INITIAL_SPECIALS
    ) {
      waiting.push(join);
      continue;
    }
    const inDrawPile = (kind: 'comment' | 'special'): number =>
      state.drawPile.filter((id) => state.cards[id]?.kind === kind).length;
    if (inDrawPile('comment') < INITIAL_COMMENTS || inDrawPile('special') < INITIAL_SPECIALS) {
      reshuffleDiscardIntoDrawPile(state, events);
    }
    const hand = [
      ...takeFromDrawPile(state, 'comment', INITIAL_COMMENTS),
      ...takeFromDrawPile(state, 'special', INITIAL_SPECIALS),
    ];
    state.players[join.id] = {
      id: join.id,
      nickname: join.nickname,
      joinOrder: state.seatOrder.length,
      status: 'active',
      rank: null,
    };
    state.seatOrder.push(join.id);
    state.hands[join.id] = hand;
    events.push({ type: 'playerJoined', playerId: join.id });
  }
  state.pendingJoins = waiting;
}

/** Removes a leaving player's cards and any pending decision that waited on them. */
export function removeLeavingPlayer(state: GameState, playerId: string): void {
  const player = state.players[playerId];
  if (player === undefined) return;
  player.status = 'left';
  state.leftPlayerIds.push(playerId);
  discardCards(state, state.hands[playerId] ?? []);
  state.hands[playerId] = [];
  const entry = state.table[playerId];
  if (entry) {
    discardCards(state, [...entry.commentIds, ...entry.specialIds]);
    Reflect.deleteProperty(state.table, playerId);
  }
  Reflect.deleteProperty(state.selections, playerId);
  Reflect.deleteProperty(state.lastCalls, playerId);
}
