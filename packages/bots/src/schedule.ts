import { toPrivateView, type GameState } from '@son-yorum/engine';

const TURN_ACTIONS = new Set([
  'playComment',
  'playSpecial',
  'drawCard',
  'submitKeyboard',
  'keepDrawn',
  'playDrawn',
]);

/**
 * Which bot should act next. Reads private views only to see that bot's own actions.
 * Returns an id, never a hand.
 */
export function nextBotId(
  state: GameState,
  botIds: ReadonlySet<string>,
  skip: ReadonlySet<string> = new Set(),
): string | null {
  if (state.phase === 'FINISHED' || state.phase === 'EVALUATION') return null;
  const bot = (id: string | null | undefined): string | null => {
    if (id === null || id === undefined || skip.has(id) || !botIds.has(id)) return null;
    return state.players[id]?.status === 'active' ? id : null;
  };
  const urgent = [
    bot(state.pendingAttack?.targetId),
    bot(state.choice?.playerId),
    bot(state.keyboard?.playerId),
    bot(state.drawDecision?.playerId),
    bot(state.pin?.playerId),
  ];
  for (const id of urgent) {
    if (id !== null) return id;
  }
  for (const id of state.seatOrder) {
    if (skip.has(id) || !botIds.has(id) || state.players[id]?.status !== 'active') continue;
    if (toPrivateView(state, id).allowedActions.includes('callLast')) return id;
  }
  for (const id of state.seatOrder) {
    if (skip.has(id) || !botIds.has(id) || state.players[id]?.status !== 'active') continue;
    if (toPrivateView(state, id).allowedActions.includes('reportLast')) return id;
  }
  const turn = bot(state.phase === 'TURN' ? state.turnPlayerId : null);
  if (turn !== null) {
    const actions = toPrivateView(state, turn).allowedActions;
    if (actions.some((action) => TURN_ACTIONS.has(action))) return turn;
  }
  return null;
}
