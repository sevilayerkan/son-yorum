import {
  SPECIAL_EFFECT_IDS,
  type GameEvent,
  type GameState,
  type SpecialEffectId,
} from '@son-yorum/engine';
import type { AttackStep } from './attack.js';
import type { RoomSnapshot } from '../rooms/types.js';

const EFFECT_IDS = new Set<string>(SPECIAL_EFFECT_IDS);
const CONTENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

export type ActorKind = 'human' | 'bot';

export interface SpecialDelta {
  effectId: SpecialEffectId;
  actorKind: ActorKind;
  rawPlays: number;
  effectivePlays: number;
  dealt: number;
  drawn: number;
}

export interface WinDelta {
  /** Catalog content id. Null is a custom keyboard comment, stored without text. */
  contentId: string | null;
  custom: boolean;
  flood: boolean;
  actorKind: ActorKind;
}

export interface GameStartDelta {
  humanCount: number;
  botCount: number;
  startingPlayers: number;
  roundCount: number;
  dealt: SpecialDelta[];
}

export interface GameDelta {
  roundCount: number;
  presentations: { contentId: string; count: number }[];
  replacements: number;
  specials: SpecialDelta[];
  wins: WinDelta[];
  evaluatedHuman: number;
  evaluatedBot: number;
  catalogHuman: number;
  catalogBot: number;
  customHuman: number;
  customBot: number;
  floodHuman: number;
  floodBot: number;
  keyboardHuman: number;
  keyboardBot: number;
  attackSteps: AttackStep[];
  sonOpportunitiesHuman: number;
  sonOpportunitiesBot: number;
  sonCallsHuman: number;
  sonCallsBot: number;
  sonMissedHuman: number;
  sonMissedBot: number;
  sonPenaltiesHuman: number;
  sonPenaltiesBot: number;
  firstFinish: boolean;
  completed: boolean;
  joined: number;
  left: number;
  drawn: SpecialDelta[];
}

export interface SoloPreference {
  botCount: number;
  difficulty: string | null;
  speed: string | null;
}

export interface CommitProjection {
  seatedHumans: number;
  timers: { turnMs: number | null; reactionMs: number | null; evaluationMs: number | null };
  solo: SoloPreference | null;
  start: GameStartDelta | null;
  delta: GameDelta | null;
}

/** Seated humans are approved players. Bots and pending requests are excluded. */
export function seatedHumanCount(room: RoomSnapshot): number {
  return room.members.filter((member) => member.role === 'player' && member.bot === undefined)
    .length;
}

export function roomFacts(room: RoomSnapshot): {
  mode: 'multiplayer' | 'single';
  seatedHumans: number;
  timers: CommitProjection['timers'];
  solo: SoloPreference | null;
} {
  return {
    mode: room.mode === 'single' ? 'single' : 'multiplayer',
    seatedHumans: seatedHumanCount(room),
    timers: {
      turnMs: room.settings.timers.normalTurnMs,
      reactionMs: room.settings.timers.reactionMs,
      evaluationMs: room.settings.timers.evaluationMs,
    },
    solo: soloPreference(room),
  };
}

export function projectCommit(
  before: RoomSnapshot,
  after: RoomSnapshot,
  events: readonly GameEvent[],
): CommitProjection {
  const started = events.some((event) => event.type === 'gameStarted');
  const finished = events.some((event) => event.type === 'gameFinished');
  const game = after.game;
  const facts = roomFacts(after);
  const touchGame = game !== null && (started || finished || game.phase !== 'FINISHED');
  return {
    seatedHumans: facts.seatedHumans,
    timers: facts.timers,
    solo: facts.solo,
    start: started && game !== null ? gameStart(after, game) : null,
    delta: touchGame ? gameDelta(before, after, game, events) : null,
  };
}

function soloPreference(room: RoomSnapshot): SoloPreference | null {
  if (room.mode !== 'single') return null;
  const bots = room.members.filter((member) => member.bot !== undefined);
  const first = bots[0]?.bot;
  return {
    botCount: bots.length,
    difficulty: first?.difficulty ?? null,
    speed: first?.speed ?? null,
  };
}

function gameStart(room: RoomSnapshot, game: GameState): GameStartDelta {
  let humanCount = 0;
  let botCount = 0;
  const dealt = new SpecialTotals();
  for (const playerId of game.seatOrder) {
    const kind = actorKind(room, room, playerId);
    if (kind === 'bot') botCount += 1;
    else humanCount += 1;
    for (const effect of effectsIn(game.hands[playerId] ?? [], game)) {
      dealt.add(effect, kind, 'dealt');
    }
  }
  return {
    humanCount,
    botCount,
    startingPlayers: humanCount + botCount,
    roundCount: game.round,
    dealt: dealt.list(),
  };
}

function gameDelta(
  before: RoomSnapshot,
  after: RoomSnapshot,
  game: GameState,
  events: readonly GameEvent[],
): GameDelta {
  const specials = new SpecialTotals();
  const attackSteps: AttackStep[] = [];
  const presentations = new Map<string, number>();
  let replacements = 0;
  let joined = 0;
  let left = 0;
  let firstFinish = false;
  let completed = false;
  const son = emptySon();
  const kindOf = (playerId: string): ActorKind => actorKind(before, after, playerId);

  for (const event of events) {
    switch (event.type) {
      case 'specialPlayed':
        if (!isEffect(event.effectId)) break;
        notePlay(specials, event.effectId, event.viaRetweet, kindOf(event.playerId));
        if (event.effectId === 'trend') replacements += 1;
        break;
      case 'attackChanged':
        attackSteps.push({ type: 'extend' });
        break;
      case 'attackAccepted':
        attackSteps.push({ type: 'accept', total: event.total });
        break;
      case 'attackShielded':
        attackSteps.push({ type: 'shield' });
        noteShield(specials, before.game, game, event.playerId, kindOf(event.playerId));
        break;
      case 'tweetChanged':
        if (CONTENT_ID.test(event.tweetContentId)) {
          const seen = presentations.get(event.tweetContentId) ?? 0;
          presentations.set(event.tweetContentId, seen + 1);
        }
        break;
      case 'playerJoined':
        joined += 1;
        break;
      case 'playerLeft':
        left += 1;
        break;
      case 'playerFinished':
      case 'placedByCards':
        firstFinish = true;
        break;
      case 'gameFinished':
        completed = true;
        break;
      case 'sonYorumOpened':
        addSon(son, 'opportunities', kindOf(event.playerId));
        break;
      case 'lastCalled':
        addSon(son, 'calls', kindOf(event.playerId));
        break;
      case 'autoActed':
        if (event.kind === 'sonYorum') addSon(son, 'missed', kindOf(event.playerId));
        break;
      case 'lastReported':
        if (event.correct) addSon(son, 'penalties', kindOf(event.targetId));
        break;
      default:
        break;
    }
  }

  const pendingAttack = before.game?.pendingAttack;
  const hadAttack = pendingAttack !== null && pendingAttack !== undefined;
  const resolved = events.some(
    (event) => event.type === 'attackAccepted' || event.type === 'attackShielded',
  );
  if (hadAttack && game.pendingAttack === null && !resolved) attackSteps.push({ type: 'drop' });

  const supports = noteSubmissions(specials, before.game, game, kindOf);
  const evaluated = commentsRevealed(before, after, game, events);
  const drawn = before.game === null ? [] : drawnSpecials(before.game, game, events, kindOf);

  return {
    roundCount: game.round,
    presentations: [...presentations.entries()].map(([contentId, count]) => ({ contentId, count })),
    replacements,
    specials: specials.list(),
    wins: winningComments(before, after, events),
    ...evaluated,
    ...supports,
    ...son,
    attackSteps,
    firstFinish,
    completed,
    joined,
    left,
    drawn,
  };
}

function noteShield(
  totals: SpecialTotals,
  before: GameState | null,
  after: GameState,
  playerId: string,
  kind: ActorKind,
): void {
  const removed = before === null ? [] : removedEffects(before, after, playerId);
  const viaRetweet = removed.includes('retweet') && !removed.includes('shield');
  notePlay(totals, 'shield', viaRetweet, kind);
}

function noteSubmissions(
  totals: SpecialTotals,
  before: GameState | null,
  after: GameState,
  kindOf: (playerId: string) => ActorKind,
): { keyboardHuman: number; keyboardBot: number } {
  const keyboard = { keyboardHuman: 0, keyboardBot: 0 };
  if (before === null) return keyboard;
  for (const [playerId, submission] of Object.entries(after.submissions)) {
    if (before.submissions[playerId] !== undefined) continue;
    const kind = kindOf(playerId);
    if (submission.keyboardText !== null) {
      notePlay(totals, 'keyboard', copiedByRetweet(after, submission.supportIds, 'keyboard'), kind);
      if (kind === 'human') keyboard.keyboardHuman += 1;
      else keyboard.keyboardBot += 1;
    }
    if (submission.flood) {
      notePlay(totals, 'flood', copiedByRetweet(after, submission.supportIds, 'flood'), kind);
    }
    if (submission.pinned) {
      notePlay(totals, 'pin', copiedByRetweet(after, submission.supportIds, 'pin'), kind);
    }
  }
  return keyboard;
}

/** A support card is a Retweet copy when the original effect is not itself in the supports. */
function copiedByRetweet(
  game: GameState,
  supportIds: readonly string[],
  effect: SpecialEffectId,
): boolean {
  let sawEffect = false;
  let sawRetweet = false;
  for (const id of supportIds) {
    const card = game.cards[id]?.effectId;
    if (card === effect) sawEffect = true;
    if (card === 'retweet') sawRetweet = true;
  }
  return sawRetweet && !sawEffect;
}

function commentsRevealed(
  before: RoomSnapshot,
  after: RoomSnapshot,
  game: GameState,
  events: readonly GameEvent[],
): Pick<
  GameDelta,
  | 'evaluatedHuman'
  | 'evaluatedBot'
  | 'catalogHuman'
  | 'catalogBot'
  | 'customHuman'
  | 'customBot'
  | 'floodHuman'
  | 'floodBot'
  | 'keyboardHuman'
  | 'keyboardBot'
> {
  const totals = {
    evaluatedHuman: 0,
    evaluatedBot: 0,
    catalogHuman: 0,
    catalogBot: 0,
    customHuman: 0,
    customBot: 0,
    floodHuman: 0,
    floodBot: 0,
    keyboardHuman: 0,
    keyboardBot: 0,
  };
  if (!events.some((event) => event.type === 'commentsRevealed')) return totals;
  for (const [playerId, submission] of Object.entries(game.submissions)) {
    const kind = actorKind(before, after, playerId);
    if (kind === 'human') {
      totals.evaluatedHuman += 1;
      totals.catalogHuman += submission.commentIds.length;
      if (submission.keyboardText !== null) totals.customHuman += 1;
      if (submission.flood) totals.floodHuman += 1;
    } else {
      totals.evaluatedBot += 1;
      totals.catalogBot += submission.commentIds.length;
      if (submission.keyboardText !== null) totals.customBot += 1;
      if (submission.flood) totals.floodBot += 1;
    }
  }
  return totals;
}

function winningComments(
  before: RoomSnapshot,
  after: RoomSnapshot,
  events: readonly GameEvent[],
): WinDelta[] {
  if (!events.some((event) => event.type === 'winnerChosen')) return [];
  const previous = before.game;
  const result = after.game?.lastRoundResult;
  if (previous === null || result === undefined || result === null) return [];
  const submission = previous.submissions[result.winnerId];
  if (submission === undefined) return [];
  const instanceId = result.commentInstanceId;
  const kind = actorKind(before, after, result.winnerId);
  const keyboard = submission.keyboardText !== null && submission.supportIds.includes(instanceId);
  if (keyboard) return [{ contentId: null, custom: true, flood: false, actorKind: kind }];
  if (!submission.commentIds.includes(instanceId)) return [];
  const contentId = previous.cards[instanceId]?.contentId;
  if (contentId === undefined || !CONTENT_ID.test(contentId)) return [];
  return [{ contentId, custom: false, flood: submission.flood, actorKind: kind }];
}

function drawnSpecials(
  before: GameState,
  after: GameState,
  events: readonly GameEvent[],
  kindOf: (playerId: string) => ActorKind,
): SpecialDelta[] {
  const drawing = events.some(
    (event) => event.type === 'cardsDrawn' || event.type === 'cardsMinted',
  );
  if (!drawing) return [];
  const totals = new SpecialTotals();
  const playingBefore = playingIds(before);
  const owners = playingOwners(after);
  const drawBefore = new Set(before.drawPile);
  const discardBefore = new Set(before.discardPile);
  const acquired = new Set<string>();
  const drawers = [
    ...new Set(events.flatMap((event) => (event.type === 'cardsDrawn' ? [event.playerId] : []))),
  ];

  for (const [id, playerId] of owners) {
    if (playingBefore.has(id)) continue;
    const known = before.cards[id] !== undefined;
    const fromStock = drawBefore.has(id) || discardBefore.has(id) || !known;
    if (!fromStock) continue;
    const effect = after.cards[id]?.effectId;
    if (effect === undefined) continue;
    acquired.add(id);
    totals.add(effect, kindOf(playerId), 'drawn');
  }

  for (const id of after.discardPile) {
    if (acquired.has(id) || playingBefore.has(id) || !drawBefore.has(id)) continue;
    const effect = after.cards[id]?.effectId ?? before.cards[id]?.effectId;
    const drawer = drawers.length === 1 ? drawers[0] : undefined;
    if (effect === undefined || drawer === undefined) continue;
    acquired.add(id);
    totals.add(effect, kindOf(drawer), 'drawn');
  }

  for (const [id, card] of Object.entries(after.cards)) {
    if (before.cards[id] !== undefined || card.effectId === undefined || acquired.has(id)) continue;
    const owner = owners.get(id);
    if (owner !== undefined) {
      totals.add(card.effectId, kindOf(owner), 'drawn');
      continue;
    }
    const drawer = drawers.length === 1 ? drawers[0] : undefined;
    if (drawer !== undefined && after.discardPile.includes(id)) {
      totals.add(card.effectId, kindOf(drawer), 'drawn');
    }
  }
  return totals.list();
}

function playingIds(game: GameState): Set<string> {
  const ids = new Set<string>();
  for (const hand of Object.values(game.hands)) for (const id of hand) ids.add(id);
  for (const submission of Object.values(game.submissions)) {
    for (const id of submission.commentIds) ids.add(id);
    for (const id of submission.supportIds) ids.add(id);
  }
  return ids;
}

function playingOwners(game: GameState): Map<string, string> {
  const owners = new Map<string, string>();
  for (const [playerId, hand] of Object.entries(game.hands)) {
    for (const id of hand) owners.set(id, playerId);
  }
  for (const [playerId, submission] of Object.entries(game.submissions)) {
    for (const id of [...submission.commentIds, ...submission.supportIds]) {
      if (!owners.has(id)) owners.set(id, playerId);
    }
  }
  return owners;
}

function removedEffects(before: GameState, after: GameState, playerId: string): string[] {
  const afterCounts = effectCounts(after, playerId);
  const removed: string[] = [];
  for (const [effect, count] of effectCounts(before, playerId)) {
    const left = afterCounts.get(effect) ?? 0;
    const spent = count - left;
    for (let i = 0; i < spent; i += 1) removed.push(effect);
  }
  return removed;
}

function effectCounts(game: GameState, playerId: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const effect of effectsIn(game.hands[playerId] ?? [], game)) {
    counts.set(effect, (counts.get(effect) ?? 0) + 1);
  }
  return counts;
}

function effectsIn(ids: readonly string[], game: GameState): SpecialEffectId[] {
  const effects: SpecialEffectId[] = [];
  for (const id of ids) {
    const effect = game.cards[id]?.effectId;
    if (effect !== undefined) effects.push(effect);
  }
  return effects;
}

function actorKind(before: RoomSnapshot, after: RoomSnapshot, playerId: string): ActorKind {
  const member =
    before.members.find((item) => item.id === playerId) ??
    after.members.find((item) => item.id === playerId);
  return member?.bot === undefined ? 'human' : 'bot';
}

function notePlay(
  totals: SpecialTotals,
  effectId: SpecialEffectId,
  viaRetweet: boolean,
  kind: ActorKind,
): void {
  if (viaRetweet) {
    totals.add('retweet', kind, 'rawPlays');
    totals.add(effectId, kind, 'effectivePlays');
    return;
  }
  totals.add(effectId, kind, 'rawPlays');
  totals.add(effectId, kind, 'effectivePlays');
}

function isEffect(value: string): value is SpecialEffectId {
  return EFFECT_IDS.has(value);
}

interface SonCounts {
  sonOpportunitiesHuman: number;
  sonOpportunitiesBot: number;
  sonCallsHuman: number;
  sonCallsBot: number;
  sonMissedHuman: number;
  sonMissedBot: number;
  sonPenaltiesHuman: number;
  sonPenaltiesBot: number;
}

function emptySon(): SonCounts {
  return {
    sonOpportunitiesHuman: 0,
    sonOpportunitiesBot: 0,
    sonCallsHuman: 0,
    sonCallsBot: 0,
    sonMissedHuman: 0,
    sonMissedBot: 0,
    sonPenaltiesHuman: 0,
    sonPenaltiesBot: 0,
  };
}

function addSon(
  totals: SonCounts,
  field: 'opportunities' | 'calls' | 'missed' | 'penalties',
  kind: ActorKind,
): void {
  if (field === 'opportunities' && kind === 'human') totals.sonOpportunitiesHuman += 1;
  else if (field === 'opportunities') totals.sonOpportunitiesBot += 1;
  else if (field === 'calls' && kind === 'human') totals.sonCallsHuman += 1;
  else if (field === 'calls') totals.sonCallsBot += 1;
  else if (field === 'missed' && kind === 'human') totals.sonMissedHuman += 1;
  else if (field === 'missed') totals.sonMissedBot += 1;
  else if (kind === 'human') totals.sonPenaltiesHuman += 1;
  else totals.sonPenaltiesBot += 1;
}

class SpecialTotals {
  private readonly rows = new Map<string, SpecialDelta>();

  add(
    effectId: SpecialEffectId,
    actorKind: ActorKind,
    field: 'rawPlays' | 'effectivePlays' | 'dealt' | 'drawn',
  ): void {
    const key = `${effectId}:${actorKind}`;
    const current = this.rows.get(key) ?? {
      effectId,
      actorKind,
      rawPlays: 0,
      effectivePlays: 0,
      dealt: 0,
      drawn: 0,
    };
    current[field] += 1;
    this.rows.set(key, current);
  }

  list(): SpecialDelta[] {
    return [...this.rows.values()];
  }
}
