import type {
  Phase,
  PlayerStatus,
  SelectionStatus,
  SpecialEffectId,
  StatusEffectType,
} from '@son-yorum/engine';
import { effectName } from '../labels.js';
import type { SoundCue } from './audioPolicy.js';
import { t } from '../../i18n';

export interface SeatSnap {
  id: string;
  handCount: number;
  selectionStatus: SelectionStatus | null;
  lastCall: 'called' | 'notCalled' | null;
  status: PlayerStatus;
  rank: number | null;
}

export interface StatusSnap {
  playerId: string;
  type: StatusEffectType;
}

export interface RevealedCardSnap {
  instanceId: string;
  contentId: string;
}

export interface RevealedSnap {
  playerId: string;
  cards: RevealedCardSnap[];
}

export interface AttackSnap {
  initiatorId: string;
  targetId: string;
  total: number;
  latest: 'attack_two' | 'attack_four';
}

/** Public fields only. Comment bodies never enter this snapshot. */
export interface TableSnap {
  version: number;
  phase: Phase;
  round: number;
  tweetContentId: string | null;
  direction: 1 | -1;
  attack: AttackSnap | null;
  winnerId: string | null;
  winningCommentId: string | null;
  lastEffect: SpecialEffectId | null;
  retweetMemory: SpecialEffectId | null;
  discardCount: number;
  drawCount: number;
  pinPlayerId: string | null;
  seats: SeatSnap[];
  statuses: StatusSnap[];
  revealed: RevealedSnap[];
}

export type VisualKind =
  | 'deal'
  | 'draw'
  | 'play'
  | 'reveal'
  | 'attack'
  | 'defense'
  | 'exchange'
  | 'transfer'
  | 'status'
  | 'tweet'
  | 'direction'
  | 'last-call'
  | 'report'
  | 'winner'
  | 'placement'
  | 'match'
  | 'discard';

export interface VisualEvent {
  id: string;
  kind: VisualKind;
  label: string;
  sound: SoundCue | null;
  faceDown: boolean;
  playerId: string | null;
  targetId: string | null;
  amount: number | null;
  count: number | null;
  shown: number | null;
  effect: SpecialEffectId | null;
}

export type PulseKind = 'attack' | 'viral' | 'shield' | 'status' | 'winner' | 'place' | 'exchange';

export interface DealCard {
  id: string;
  playerIndex: number;
  delayMs: number;
  local: boolean;
  badge: string | null;
}

export interface DealPlan {
  cards: DealCard[];
  durationMs: number;
  representative: boolean;
}

const PRIORITY: readonly VisualKind[] = [
  'match',
  'winner',
  'defense',
  'attack',
  'reveal',
  'deal',
  'last-call',
  'report',
  'direction',
  'tweet',
  'exchange',
  'transfer',
  'placement',
  'status',
  'discard',
  'play',
  'draw',
];

const PULSE_ORDER: readonly VisualKind[] = [
  'attack',
  'defense',
  'winner',
  'exchange',
  'transfer',
  'status',
  'placement',
];

function blank(
  partial: Pick<VisualEvent, 'id' | 'kind' | 'label' | 'sound' | 'faceDown'> &
    Partial<Omit<VisualEvent, 'id' | 'kind' | 'label' | 'sound' | 'faceDown'>>,
): VisualEvent {
  return {
    playerId: null,
    targetId: null,
    amount: null,
    count: null,
    shown: null,
    effect: null,
    ...partial,
  };
}

function seatMap(seats: readonly SeatSnap[]): Map<string, SeatSnap> {
  return new Map(seats.map((seat) => [seat.id, seat]));
}

function dealEvent(next: TableSnap): VisualEvent {
  return blank({
    id: `deal:${next.round}:${next.version}`,
    kind: 'deal',
    label: t('Kartlar dağıtıldı.'),
    sound: 'deal',
    faceDown: true,
  });
}

function attackAmount(latest: 'attack_two' | 'attack_four'): number {
  return latest === 'attack_four' ? 4 : 2;
}

function statusLabel(type: StatusEffectType): string {
  if (type === 'verified') return t('Mavi tik açıldı.');
  if (type === 'blocked') return t('Engelle uygulandı.');
  return t('Gölge ban uygulandı.');
}

function unlockedCount(prev: TableSnap, next: TableSnap): number {
  const nextSeats = seatMap(next.seats);
  let count = 0;
  for (const seat of prev.seats) {
    if (seat.selectionStatus === 'locked' && nextSeats.get(seat.id)?.selectionStatus !== 'locked') {
      count += 1;
    }
  }
  return count;
}

function swappedPair(prev: TableSnap, next: TableSnap): [string, string] | null {
  const before = seatMap(prev.seats);
  const changes: { id: string; from: number; to: number }[] = [];
  for (const seat of next.seats) {
    const prior = before.get(seat.id);
    if (prior === undefined || prior.handCount === seat.handCount) continue;
    changes.push({ id: seat.id, from: prior.handCount, to: seat.handCount });
  }
  if (changes.length !== 2) return null;
  const first = changes[0];
  const second = changes[1];
  if (first === undefined || second === undefined) return null;
  if (first.from === second.to && second.from === first.to) return [first.id, second.id];
  return null;
}

function givePair(prev: TableSnap, next: TableSnap): { from: string; to: string } | null {
  const before = seatMap(prev.seats);
  const down: string[] = [];
  const up: string[] = [];
  for (const seat of next.seats) {
    const prior = before.get(seat.id);
    if (prior === undefined) continue;
    const delta = seat.handCount - prior.handCount;
    if (delta === -1) down.push(seat.id);
    if (delta === 1) up.push(seat.id);
  }
  if (down.length !== 1 || up.length !== 1) return null;
  const from = down[0];
  const to = up[0];
  if (from === undefined || to === undefined) return null;
  return { from, to };
}

function cap(events: VisualEvent[]): VisualEvent[] {
  if (events.length <= 8) return events;
  const draws = events.filter((event) => event.kind === 'draw');
  const rest = events.filter((event) => event.kind !== 'draw');
  return [...rest, ...draws].slice(0, 8);
}

/**
 * Visuals for one authoritative step.
 * A null previous snapshot is hydration: nothing replays.
 * Rematch returns only the deal, not the diff against the finished match.
 */
export function planTableVisuals(prev: TableSnap | null, next: TableSnap): VisualEvent[] {
  if (prev === null) return [];
  if (prev.phase === 'FINISHED' && next.phase === 'TURN') return [dealEvent(next)];
  if (next.version <= prev.version) return [];

  const events: VisualEvent[] = [];
  const before = seatMap(prev.seats);
  const deltas: { id: string; delta: number }[] = [];
  for (const seat of next.seats) {
    const prior = before.get(seat.id);
    if (prior === undefined) continue;
    const delta = seat.handCount - prior.handCount;
    if (delta !== 0) deltas.push({ id: seat.id, delta });
  }

  const tweetChanged = next.tweetContentId !== null && next.tweetContentId !== prev.tweetContentId;
  const trendNow = next.lastEffect === 'trend' && prev.lastEffect !== 'trend';
  if (tweetChanged) {
    const returned = trendNow && unlockedCount(prev, next) > 0;
    events.push(
      blank({
        id: `tweet:${next.tweetContentId ?? 'none'}:${next.version}`,
        kind: 'tweet',
        label: trendNow
          ? returned
            ? t('Gündem değişti. Kilitli yorumlar geri döndü.')
            : t('Gündem değişti.')
          : '',
        sound: null,
        faceDown: true,
        effect: trendNow ? 'trend' : null,
      }),
    );
  }

  if (next.direction !== prev.direction) {
    events.push(
      blank({
        id: `dir:${next.version}:${next.direction}`,
        kind: 'direction',
        label: next.direction === 1 ? t('Yön düz.') : t('Yön ters.'),
        sound: 'direction',
        faceDown: true,
        effect: 'reverse',
      }),
    );
  }

  if (
    next.attack &&
    (prev.attack === null ||
      next.attack.total > prev.attack.total ||
      next.attack.targetId !== prev.attack.targetId)
  ) {
    const amount = attackAmount(next.attack.latest);
    const name = next.attack.latest === 'attack_four' ? t('Viral oldu') : t('Linç');
    events.push(
      blank({
        id: `attack:${next.version}:${next.attack.targetId}:${next.attack.total}`,
        kind: 'attack',
        label: t('{0} +{1}. Zincir +{2}.', name, amount, next.attack.total),
        sound: 'attack',
        faceDown: true,
        playerId: next.attack.initiatorId,
        targetId: next.attack.targetId,
        amount,
        count: next.attack.total,
        effect: next.attack.latest,
      }),
    );
  }

  if (prev.attack && next.attack === null && next.lastEffect === 'shield') {
    events.push(
      blank({
        id: `shield:${next.version}`,
        kind: 'defense',
        label: t('Linç Savar zinciri iptal etti.'),
        sound: 'defense',
        faceDown: true,
        playerId: prev.attack.targetId,
        targetId: prev.attack.targetId,
        effect: 'shield',
      }),
    );
  }

  const effectChanged = next.lastEffect !== null && next.lastEffect !== prev.lastEffect;
  if (effectChanged && next.lastEffect === 'retweet') {
    const copied = next.retweetMemory;
    events.push(
      blank({
        id: `retweet:${next.version}`,
        kind: 'play',
        label: copied ? t('Retweet: {0}.', effectName(copied)) : t('Retweet.'),
        sound: 'play',
        faceDown: true,
        effect: 'retweet',
      }),
    );
  }
  if (effectChanged && next.lastEffect === 'flood') {
    events.push(
      blank({
        id: `flood:${next.version}`,
        kind: 'play',
        label: t('Flood iki yorum kilitledi.'),
        sound: 'play',
        faceDown: true,
        effect: 'flood',
      }),
    );
  }
  if (effectChanged && next.lastEffect === 'keyboard') {
    events.push(
      blank({
        id: `keyboard:${next.version}`,
        kind: 'play',
        label: t('Klavye delikanlısı gönderildi.'),
        sound: 'play',
        faceDown: true,
        effect: 'keyboard',
      }),
    );
  }
  if (effectChanged && (next.lastEffect === 'dm' || next.lastEffect === 'hacked')) {
    const pair = swappedPair(prev, next);
    events.push(
      blank({
        id: `${next.lastEffect}:${next.version}`,
        kind: 'exchange',
        label: next.lastEffect === 'dm' ? t('DM kutusu kart değiştirdi.') : t('Eller değişti.'),
        sound: 'exchange',
        faceDown: true,
        playerId: pair?.[0] ?? null,
        targetId: pair?.[1] ?? null,
        effect: next.lastEffect,
      }),
    );
  }
  if (effectChanged && next.lastEffect === 'unfollow') {
    const pair = givePair(prev, next);
    events.push(
      blank({
        id: `unfollow:${next.version}`,
        kind: 'transfer',
        label: t('Takipten çık bir kart verdi.'),
        sound: 'exchange',
        faceDown: true,
        playerId: pair?.from ?? null,
        targetId: pair?.to ?? null,
        effect: 'unfollow',
      }),
    );
  }
  if (effectChanged && next.lastEffect === 'edit') {
    events.push(
      blank({
        id: `edit:${next.version}`,
        kind: 'transfer',
        label: t('Edit kartları değiştirdi.'),
        sound: 'exchange',
        faceDown: true,
        effect: 'edit',
      }),
    );
  }
  if (effectChanged && next.lastEffect === 'note') {
    events.push(
      blank({
        id: `note:${next.version}`,
        kind: 'transfer',
        label: t('Topluluk notu yorumu geri verdi.'),
        sound: 'exchange',
        faceDown: true,
        effect: 'note',
      }),
    );
  }

  const prevStatus = new Set(prev.statuses.map((status) => `${status.playerId}:${status.type}`));
  for (const status of next.statuses) {
    const key = `${status.playerId}:${status.type}`;
    if (prevStatus.has(key)) continue;
    events.push(
      blank({
        id: `status:${key}:${next.round}:${next.version}`,
        kind: 'status',
        label: statusLabel(status.type),
        sound: status.type === 'verified' ? 'defense' : 'play',
        faceDown: true,
        playerId: status.playerId,
        effect:
          status.type === 'verified' ? 'verified' : status.type === 'blocked' ? 'block' : 'shadow',
      }),
    );
  }

  if (prev.phase !== 'EVALUATION' && next.phase === 'EVALUATION') {
    events.push(
      blank({
        id: `reveal:${next.round}:${next.version}`,
        kind: 'reveal',
        label: t('Yorumlar açıldı.'),
        sound: 'reveal',
        faceDown: false,
      }),
    );
  }

  if (next.winnerId !== null && next.winnerId !== prev.winnerId) {
    events.push(
      blank({
        id: `winner:${next.round}:${next.winnerId}:${next.winningCommentId ?? ''}`,
        kind: 'winner',
        label: t('Tur kazananı belli.'),
        sound: 'winner',
        faceDown: false,
        playerId: next.winnerId,
      }),
    );
  }

  if (next.phase === 'FINISHED' && prev.phase !== 'FINISHED') {
    events.push(
      blank({
        id: `match:${next.version}`,
        kind: 'match',
        label: t('Oyun bitti.'),
        sound: 'match',
        faceDown: true,
      }),
    );
  }

  for (const seat of next.seats) {
    const prior = before.get(seat.id);
    if (prior === undefined) continue;
    if (seat.lastCall === 'called' && prior.lastCall !== 'called') {
      events.push(
        blank({
          id: `last:${seat.id}:${next.round}`,
          kind: 'last-call',
          label: t('Son Yorum!'),
          sound: 'last-call',
          faceDown: true,
          playerId: seat.id,
        }),
      );
    }
    if (seat.rank !== null && prior.rank === null && seat.status === 'finished') {
      events.push(
        blank({
          id: `place:${seat.id}:${seat.rank}`,
          kind: 'placement',
          label: t('{0}. sıra.', seat.rank),
          sound: null,
          faceDown: true,
          playerId: seat.id,
          amount: seat.rank,
        }),
      );
    }
  }

  if (next.phase === 'PIN_BONUS' && next.discardCount > prev.discardCount) {
    events.push(
      blank({
        id: `pin:${next.version}`,
        kind: 'discard',
        label: t('Başa sabitle bir kart attı.'),
        sound: 'play',
        faceDown: true,
        playerId: next.pinPlayerId,
        effect: 'pin',
      }),
    );
  }

  const skipDraw = new Set<string>();
  if (prev.attack && next.attack === null && next.lastEffect !== 'shield') {
    const target = prev.attack.targetId;
    const grown = deltas.find((item) => item.id === target && item.delta > 0);
    if (grown !== undefined) {
      skipDraw.add(target);
      const shown = Math.min(3, grown.delta);
      events.push(
        blank({
          id: `penalty:${next.version}:${target}`,
          kind: 'draw',
          label: t('Saldırı cezası: {0} kart.', grown.delta),
          sound: 'draw',
          faceDown: true,
          playerId: target,
          count: grown.delta,
          shown,
        }),
      );
    }
  }

  const transferEffect =
    effectChanged &&
    (next.lastEffect === 'edit' ||
      next.lastEffect === 'dm' ||
      next.lastEffect === 'hacked' ||
      next.lastEffect === 'unfollow' ||
      next.lastEffect === 'note');
  if (!transferEffect) {
    for (const delta of deltas) {
      if (delta.delta <= 0 || skipDraw.has(delta.id)) continue;
      events.push(
        blank({
          id: `draw:${delta.id}:${next.version}`,
          kind: 'draw',
          label: delta.delta === 1 ? t('Kart çekildi.') : t('{0} kart çekildi.', delta.delta),
          sound: 'draw',
          faceDown: true,
          playerId: delta.id,
          count: delta.delta,
          shown: Math.min(3, delta.delta),
        }),
      );
    }
  }

  return cap(events);
}

export function shouldResetSeen(prev: TableSnap | null, next: TableSnap): boolean {
  return prev !== null && prev.phase === 'FINISHED' && next.phase === 'TURN';
}

export function acceptVisuals(
  seen: ReadonlySet<string>,
  events: readonly VisualEvent[],
  maxSeen = 200,
): { fresh: VisualEvent[]; seen: Set<string> } {
  const next = new Set(seen);
  const fresh: VisualEvent[] = [];
  for (const event of events) {
    if (next.has(event.id)) continue;
    next.add(event.id);
    fresh.push(event);
  }
  const bounded = next.size > maxSeen ? new Set([...next].slice(-maxSeen)) : next;
  return { fresh, seen: bounded };
}

export function primaryLabel(events: readonly VisualEvent[]): string | null {
  const labeled = events.filter((event) => event.label.length > 0);
  if (labeled.length === 0) return null;
  const rank = (kind: VisualKind): number => {
    const index = PRIORITY.indexOf(kind);
    return index === -1 ? PRIORITY.length : index;
  };
  const sorted = [...labeled].sort((a, b) => rank(a.kind) - rank(b.kind));
  return sorted[0]?.label ?? null;
}

export function pulseFrom(
  events: readonly VisualEvent[],
): { ids: string[]; kind: PulseKind } | null {
  for (const kind of PULSE_ORDER) {
    const event = events.find((item) => item.kind === kind);
    if (event === undefined) continue;
    if (kind === 'attack' && event.targetId !== null) {
      return { ids: [event.targetId], kind: event.amount === 4 ? 'viral' : 'attack' };
    }
    if (kind === 'defense' && event.targetId !== null)
      return { ids: [event.targetId], kind: 'shield' };
    if (kind === 'winner' && event.playerId !== null)
      return { ids: [event.playerId], kind: 'winner' };
    if ((kind === 'exchange' || kind === 'transfer') && event.playerId && event.targetId) {
      return { ids: [event.playerId, event.targetId], kind: 'exchange' };
    }
    if (kind === 'status' && event.playerId !== null)
      return { ids: [event.playerId], kind: 'status' };
    if (kind === 'placement' && event.playerId !== null)
      return { ids: [event.playerId], kind: 'place' };
  }
  return null;
}

export function flightEvents(
  events: readonly VisualEvent[],
  motionOn: boolean,
): readonly VisualEvent[] {
  return motionOn ? events : [];
}

export function reportVisual(targetId: string, version: number): VisualEvent {
  return blank({
    id: `report:${targetId}:${version}`,
    kind: 'report',
    label: t('İhbar tuttu. Hedef 2 kart çeker.'),
    sound: 'draw',
    faceDown: true,
    targetId,
    playerId: targetId,
    count: 2,
    shown: 2,
  });
}

/** Content id of an already revealed winning comment. Unknown ids stay hidden. */
export function publicWinningContent(
  entries: readonly RevealedSnap[],
  winnerId: string,
  commentInstanceId: string,
): string | null {
  const entry = entries.find((item) => item.playerId === winnerId);
  if (entry === undefined) return null;
  return entry.cards.find((card) => card.instanceId === commentInstanceId)?.contentId ?? null;
}

export function callCountdownLabel(open: boolean, seconds: number | null): string | null {
  if (!open || seconds === null) return null;
  return t('{0} sn', seconds);
}

export function planDeal(playerCount: number, localIndex: number): DealPlan {
  const players = Math.min(16, Math.max(1, Math.floor(playerCount)));
  const local = Math.min(Math.max(0, localIndex), players - 1);
  const representative = players > 4;
  const copies = representative ? 1 : 6;
  const stagger = representative ? 48 : 36;
  const flightMs = 320;
  const cards: DealCard[] = [];
  for (let playerIndex = 0; playerIndex < players; playerIndex += 1) {
    for (let copy = 0; copy < copies; copy += 1) {
      cards.push({
        id: `deal-p${playerIndex}-c${copy}`,
        playerIndex,
        delayMs: cards.length * stagger,
        local: playerIndex === local,
        badge: representative ? '6' : null,
      });
    }
  }
  const last = cards[cards.length - 1];
  const lastDelay = last?.delayMs ?? 0;
  if (lastDelay + flightMs > 1200 && lastDelay > 0) {
    const scale = (1200 - flightMs) / lastDelay;
    for (const card of cards) card.delayMs = Math.round(card.delayMs * scale);
  }
  const scaledLast = cards[cards.length - 1]?.delayMs ?? 0;
  const durationMs = Math.max(600, scaledLast + flightMs);
  return { cards, durationMs, representative };
}

export function emptyTransient(): { flights: number; deal: false; pulse: null } {
  return { flights: 0, deal: false, pulse: null };
}
