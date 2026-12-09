import {
  planDeal,
  planTableVisuals,
  reportVisual,
  type TableSnap,
  type VisualEvent,
} from './motion';

export const FEEL_PLAYERS = [
  { id: 'ada', name: 'Ada' },
  { id: 'bora', name: 'Bora' },
  { id: 'cem', name: 'Cem' },
] as const;

export const FEEL_HAND_SIZES = [1, 5, 6, 7, 8, 12] as const;
export const FEEL_STAGE_WIDTHS = [360, 768, 1024, 1440] as const;

export interface FeelScenario {
  id: string;
  title: string;
  detail: string;
  events: readonly VisualEvent[];
  /** Production flight used when the public snapshot does not itself move a card. */
  flight: 'draw' | 'comment' | 'special' | 'pass' | null;
}

function seat(id: string, handCount: number, extra: Partial<TableSnap['seats'][number]> = {}) {
  return {
    id,
    handCount,
    selectionStatus: null,
    lastCall: null,
    status: 'active' as const,
    rank: null,
    ...extra,
  };
}

function table(version: number, extra: Partial<TableSnap> = {}): TableSnap {
  return {
    version,
    phase: 'TURN',
    round: 1,
    tweetContentId: 'tweet-a',
    direction: 1,
    attack: null,
    winnerId: null,
    winningCommentId: null,
    lastEffect: null,
    retweetMemory: null,
    discardCount: 1,
    drawCount: 180,
    pinPlayerId: null,
    seats: [seat('ada', 6), seat('bora', 6), seat('cem', 6)],
    statuses: [],
    revealed: [],
    ...extra,
  };
}

function diff(prev: TableSnap, extra: Partial<TableSnap>): VisualEvent[] {
  return planTableVisuals(prev, table(prev.version + 1, extra));
}

function scenario(
  id: string,
  title: string,
  detail: string,
  events: readonly VisualEvent[],
  flight: FeelScenario['flight'] = null,
): FeelScenario {
  return { id, title, detail, events, flight };
}

/** Local snapshots. Labels and sounds come from the production planner. */
export function feelScenarios(): FeelScenario[] {
  const opening = table(1, { phase: 'FINISHED', round: 0 });
  const dealt = table(2, { phase: 'TURN', round: 1 });
  const attack = { initiatorId: 'bora', targetId: 'cem', total: 2, latest: 'attack_two' as const };
  const stacked = { initiatorId: 'ada', targetId: 'cem', total: 6, latest: 'attack_four' as const };
  return [
    scenario(
      'deal',
      'Açılış dağıtımı',
      'Kartlar çekme destesinden üç koltuğa gider.',
      planTableVisuals(opening, dealt),
    ),
    scenario(
      'draw-one',
      'Tek kart çekme',
      'Bir kapalı kart ele uçar.',
      diff(table(2), { seats: [seat('ada', 7), seat('bora', 6), seat('cem', 6)] }),
      'draw',
    ),
    scenario(
      'draw-many',
      'Çoklu kart çekme',
      'Birden fazla çekişte temsilci kart ve toplam sayı görünür.',
      diff(table(3), { seats: [seat('ada', 10), seat('bora', 6), seat('cem', 6)] }),
      'draw',
    ),
    scenario(
      'comment',
      'Yorum gönderme',
      'Yorum kartı kapanıp ortaya iner. Bu adımda oyun ses çalmaz.',
      [],
      'comment',
    ),
    scenario(
      'reveal',
      'Yorumların açılması',
      'Üç yorum arka yüzden yüze döner.',
      diff(table(4), { phase: 'EVALUATION' }),
    ),
    scenario(
      'special',
      'Özel kart',
      'Klavye delikanlısı kapanmadan ortaya gider.',
      diff(table(5), { lastEffect: 'keyboard', discardCount: 2 }),
      'special',
    ),
    scenario('linc', 'Linç', 'Hedefte +2 ve zincir toplamı görünür.', diff(table(6), { attack })),
    scenario(
      'viral',
      'Viral oldu',
      'Hedefte +4 görünür.',
      diff(table(7), {
        attack: { initiatorId: 'bora', targetId: 'cem', total: 4, latest: 'attack_four' },
      }),
    ),
    scenario('stack', 'Saldırı yığılması', 'Linçin üstüne Viral oldu eklenir.', [
      ...diff(table(8), { attack }),
      ...diff(table(9, { attack }), { attack: stacked }),
    ]),
    scenario(
      'shield',
      'Linç Savar',
      'Açık zincir kalkar.',
      diff(table(10, { attack }), { attack: null, lastEffect: 'shield' }),
    ),
    scenario(
      'penalty',
      'Saldırı cezası',
      'Kabul edilen zincir hedefe kapalı kart çektirir.',
      diff(table(11, { attack }), {
        attack: null,
        lastEffect: 'attack_two',
        seats: [seat('ada', 6), seat('bora', 6), seat('cem', 8)],
      }),
      'draw',
    ),
    scenario(
      'exchange',
      'Kart değişimi',
      'DM kutusu iki el arasında kapalı kart değiştirir.',
      planTableVisuals(
        table(12, { seats: [seat('ada', 6), seat('bora', 8), seat('cem', 6)] }),
        table(13, {
          lastEffect: 'dm',
          seats: [seat('ada', 8), seat('bora', 6), seat('cem', 6)],
        }),
      ),
      'pass',
    ),
    scenario(
      'transfer',
      'Kart aktarımı',
      'Takipten çık bir kartı başka ele verir.',
      diff(table(13), {
        lastEffect: 'unfollow',
        seats: [seat('ada', 5), seat('bora', 7), seat('cem', 6)],
      }),
      'pass',
    ),
    scenario(
      'tweet',
      'Tweet değişimi',
      'Eski gönderi çıkar, yenisi girer. Bu adımda oyun ses çalmaz.',
      diff(table(14), { tweetContentId: 'tweet-b' }),
    ),
    scenario(
      'direction',
      'Yön değişimi',
      'Yön yazısı tersine döner.',
      diff(table(15), { direction: -1, lastEffect: 'reverse' }),
    ),
    scenario(
      'last-call',
      'Son Yorum',
      'Son Yorum düğmesi kısa süre vurgulanır.',
      diff(table(16), {
        seats: [seat('ada', 1, { lastCall: 'called' }), seat('bora', 6), seat('cem', 6)],
      }),
    ),
    scenario(
      'report',
      'Son Yorum ihbarı',
      'Tutan ihbar hedefe iki kapalı kart çektirir.',
      [reportVisual('cem', 18)],
      'draw',
    ),
    scenario(
      'winner',
      'Tur kazananı',
      'Kazanan yorum vurgulanır.',
      diff(table(18, { phase: 'EVALUATION' }), {
        phase: 'EVALUATION',
        winnerId: 'ada',
        winningCommentId: 'comment-ada',
      }),
    ),
    scenario(
      'placement',
      'Oyuncu bitişi',
      'Eli biten oyuncunun sırası yazılır. Bu adımda oyun ses çalmaz.',
      diff(table(19), {
        seats: [seat('ada', 0, { status: 'finished', rank: 1 }), seat('bora', 6), seat('cem', 6)],
      }),
    ),
    scenario(
      'match',
      'Oyun sonu',
      'Maç bitti yazısı ve oyun sonu sesi.',
      diff(table(20), { phase: 'FINISHED' }),
    ),
    scenario(
      'status',
      'Mavi tik',
      'Durum çipi kısa süre vurgulanır.',
      diff(table(21), { statuses: [{ playerId: 'cem', type: 'verified' }] }),
    ),
    scenario(
      'discard',
      'Başa sabitle atışı',
      'Kazanılan sabitlemede bir kart atılır.',
      diff(table(22, { phase: 'PIN_BONUS', pinPlayerId: 'ada' }), {
        phase: 'PIN_BONUS',
        pinPlayerId: 'ada',
        discardCount: 2,
        lastEffect: 'pin',
      }),
    ),
  ];
}

export function feelScenario(id: string): FeelScenario | null {
  return feelScenarios().find((item) => item.id === id) ?? null;
}

/** Three players, six cards each, local seat first. Same plan the table uses. */
export function feelDealPlan() {
  return planDeal(FEEL_PLAYERS.length, 0);
}
