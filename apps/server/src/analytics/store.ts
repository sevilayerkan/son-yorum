import { randomUUID } from 'node:crypto';
import type { GameEvent } from '@son-yorum/engine';
import type pg from 'pg';
import type { RoomSnapshot } from '../rooms/types.js';
import { foldAttack } from './attack.js';
import type { AnalyticsPersistence } from './contract.js';
import {
  projectCommit,
  roomFacts,
  seatedHumanCount,
  type GameDelta,
  type SpecialDelta,
  type WinDelta,
} from './project.js';
import type { AnalyticsFilter } from './report.js';
import {
  readCardReport,
  readGameActivity,
  readGameReport,
  readPresentedTweets,
  readRoomReport,
  type GameActivityDay,
  type PresentedTweet,
} from './read.js';
import type { CardReport, GameReport, RoomReport } from './report.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export class AnalyticsStore implements AnalyticsPersistence {
  constructor(private readonly pool: pg.Pool) {}

  async insertRoom(client: pg.PoolClient, room: RoomSnapshot, at: Date): Promise<void> {
    const facts = roomFacts(room);
    await client.query(
      `INSERT INTO analytics_rooms (
         room_id, mode, created_at, peak_seated_humans, seated_humans, reached_two_humans_at,
         solo_bot_count, solo_difficulty, solo_speed,
         turn_timer_ms, reaction_timer_ms, evaluation_timer_ms, updated_at
       ) VALUES (
         $1, $2, $3::timestamptz, $4, $4,
         CASE WHEN $4 >= 2 THEN $3::timestamptz ELSE NULL::timestamptz END,
         $5, $6, $7, $8, $9, $10, $3::timestamptz
       )`,
      [
        room.id,
        facts.mode,
        at,
        facts.seatedHumans,
        facts.solo?.botCount ?? null,
        facts.solo?.difficulty ?? null,
        facts.solo?.speed ?? null,
        facts.timers.turnMs,
        facts.timers.reactionMs,
        facts.timers.evaluationMs,
      ],
    );
  }

  async applyCommit(
    client: pg.PoolClient,
    before: RoomSnapshot,
    after: RoomSnapshot,
    events: readonly GameEvent[],
    at: Date,
  ): Promise<void> {
    const projection = projectCommit(before, after, events);
    const updated = await client.query(
      `UPDATE analytics_rooms SET
         seated_humans = $2,
         peak_seated_humans = GREATEST(peak_seated_humans, $2),
         reached_two_humans_at = CASE
           WHEN reached_two_humans_at IS NULL AND $2 >= 2 THEN $3 ELSE reached_two_humans_at
         END,
         turn_timer_ms = $4,
         reaction_timer_ms = $5,
         evaluation_timer_ms = $6,
         solo_bot_count = COALESCE($7, solo_bot_count),
         solo_difficulty = COALESCE($8, solo_difficulty),
         solo_speed = COALESCE($9, solo_speed),
         updated_at = $3
       WHERE room_id = $1`,
      [
        after.id,
        projection.seatedHumans,
        at,
        projection.timers.turnMs,
        projection.timers.reactionMs,
        projection.timers.evaluationMs,
        projection.solo?.botCount ?? null,
        projection.solo?.difficulty ?? null,
        projection.solo?.speed ?? null,
      ],
    );
    if (updated.rowCount !== 1) return;

    let startedId: string | null = null;
    if (projection.start) {
      startedId = await this.insertGame(client, after, projection.start, projection, at);
      if (startedId === null) return;
      await insertSpecials(client, startedId, projection.start.dealt);
    }
    if (projection.delta) await this.applyDelta(client, after.id, startedId, projection.delta, at);
  }

  async closeRoom(client: pg.PoolClient, room: RoomSnapshot, at: Date): Promise<void> {
    const abandoned = await client.query(
      `UPDATE analytics_games SET
         outcome = 'abandoned',
         ended_at = $2,
         duration_ms = (EXTRACT(EPOCH FROM ($2::timestamptz - started_at)) * 1000)::bigint
       WHERE room_id = $1 AND outcome IS NULL
       RETURNING game_id`,
      [room.id, at],
    );
    await client.query(
      `UPDATE analytics_rooms SET
         closed_at = COALESCE(closed_at, $2),
         seated_humans = $3,
         games_abandoned = games_abandoned + $4,
         updated_at = $2
       WHERE room_id = $1`,
      [room.id, at, seatedHumanCount(room), abandoned.rowCount ?? 0],
    );
  }

  /** Deletes analytics for rooms that have been closed longer than the retention window. */
  async purgeExpired(now: Date, retentionDays: number): Promise<number> {
    const cutoff = new Date(now.getTime() - retentionDays * DAY_MS);
    const result = await this.pool.query(
      'DELETE FROM analytics_rooms WHERE closed_at IS NOT NULL AND closed_at < $1',
      [cutoff],
    );
    return result.rowCount ?? 0;
  }

  roomReport(filter: AnalyticsFilter): Promise<RoomReport> {
    return readRoomReport(this.pool, filter);
  }

  gameReport(filter: AnalyticsFilter): Promise<GameReport> {
    return readGameReport(this.pool, filter);
  }

  cardReport(filter: AnalyticsFilter): Promise<CardReport> {
    return readCardReport(this.pool, filter);
  }

  gameActivity(filter: AnalyticsFilter): Promise<GameActivityDay[]> {
    return readGameActivity(this.pool, filter);
  }

  presentedTweets(filter: AnalyticsFilter): Promise<PresentedTweet[]> {
    return readPresentedTweets(this.pool, filter);
  }

  private async insertGame(
    client: pg.PoolClient,
    room: RoomSnapshot,
    start: NonNullable<ReturnType<typeof projectCommit>['start']>,
    projection: ReturnType<typeof projectCommit>,
    at: Date,
  ): Promise<string | null> {
    const facts = roomFacts(room);
    const existing = await client.query<{
      games_started: number | string;
      games_completed: number | string;
    }>('SELECT games_started, games_completed FROM analytics_rooms WHERE room_id = $1 FOR UPDATE', [
      room.id,
    ]);
    const row = existing.rows[0];
    if (row === undefined) return null;
    const ordinal = Number(row.games_started) + 1;
    const gameId = randomUUID();
    const inserted = await client.query(
      `INSERT INTO analytics_games (
         game_id, room_id, ordinal, mode, started_at, human_count, bot_count,
         starting_players, peak_players, current_players, round_count,
         turn_timer_ms, reaction_timer_ms, evaluation_timer_ms,
         solo_bot_count, solo_difficulty, solo_speed
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $8, $8, $9, $10, $11, $12, $13, $14, $15
       )
       ON CONFLICT (room_id, ordinal) DO NOTHING
       RETURNING game_id`,
      [
        gameId,
        room.id,
        ordinal,
        facts.mode,
        at,
        start.humanCount,
        start.botCount,
        start.startingPlayers,
        start.roundCount,
        projection.timers.turnMs,
        projection.timers.reactionMs,
        projection.timers.evaluationMs,
        facts.mode === 'single' ? (projection.solo?.botCount ?? null) : null,
        facts.mode === 'single' ? (projection.solo?.difficulty ?? null) : null,
        facts.mode === 'single' ? (projection.solo?.speed ?? null) : null,
      ],
    );
    if (inserted.rowCount !== 1) return null;
    await client.query(
      `UPDATE analytics_rooms SET
         games_started = games_started + 1,
         first_game_started_at = COALESCE(first_game_started_at, $2),
         lobby_wait_ms = CASE
           WHEN first_game_started_at IS NULL
             THEN (EXTRACT(EPOCH FROM ($2::timestamptz - created_at)) * 1000)::bigint
           ELSE lobby_wait_ms
         END,
         first_rematch_started_at = CASE
           WHEN games_completed > 0 AND first_rematch_started_at IS NULL THEN $2
           ELSE first_rematch_started_at
         END,
         updated_at = $2
       WHERE room_id = $1`,
      [room.id, at],
    );
    return gameId;
  }

  private async applyDelta(
    client: pg.PoolClient,
    roomId: string,
    startedId: string | null,
    delta: GameDelta,
    at: Date,
  ): Promise<void> {
    const open =
      startedId === null
        ? await client.query<{ game_id: string; open_attack_cards: number }>(
            `SELECT game_id, open_attack_cards FROM analytics_games
             WHERE room_id = $1 AND outcome IS NULL
             ORDER BY ordinal DESC
             LIMIT 1
             FOR UPDATE`,
            [roomId],
          )
        : await client.query<{ game_id: string; open_attack_cards: number }>(
            'SELECT game_id, open_attack_cards FROM analytics_games WHERE game_id = $1 FOR UPDATE',
            [startedId],
          );
    const game = open.rows[0];
    if (game === undefined) return;
    const attack = foldAttack(game.open_attack_cards, delta.attackSteps);
    const finished = await client.query<{ outcome: string | null }>(
      `UPDATE analytics_games SET
         round_count = GREATEST(round_count, $2),
         current_players = GREATEST(0, current_players + $3 - $4),
         peak_players = GREATEST(peak_players, GREATEST(0, current_players + $3 - $4)),
         tweets_presented = tweets_presented + $5,
         tweets_replaced = tweets_replaced + $6,
         evaluated_human = evaluated_human + $7,
         evaluated_bot = evaluated_bot + $8,
         catalog_human = catalog_human + $9,
         catalog_bot = catalog_bot + $10,
         custom_human = custom_human + $11,
         custom_bot = custom_bot + $12,
         flood_human = flood_human + $13,
         flood_bot = flood_bot + $14,
         keyboard_human = keyboard_human + $15,
         keyboard_bot = keyboard_bot + $16,
         son_opportunities_human = son_opportunities_human + $17,
         son_opportunities_bot = son_opportunities_bot + $18,
         son_calls_human = son_calls_human + $19,
         son_calls_bot = son_calls_bot + $20,
         son_missed_human = son_missed_human + $21,
         son_missed_bot = son_missed_bot + $22,
         son_penalties_human = son_penalties_human + $23,
         son_penalties_bot = son_penalties_bot + $24,
         attack_chains = attack_chains + $25,
         attack_length_sum = attack_length_sum + $26,
         attack_penalty_sum = attack_penalty_sum + $27,
         attack_accepted = attack_accepted + $28,
         attack_shielded = attack_shielded + $29,
         open_attack_cards = $30,
         first_finish_at = CASE WHEN first_finish_at IS NULL AND $31 THEN $33 ELSE first_finish_at END,
         outcome = CASE WHEN $32 AND outcome IS NULL THEN 'completed' ELSE outcome END,
         ended_at = CASE WHEN $32 AND outcome IS NULL THEN $33 ELSE ended_at END,
         duration_ms = CASE
           WHEN $32 AND outcome IS NULL
             THEN (EXTRACT(EPOCH FROM ($33::timestamptz - started_at)) * 1000)::bigint
           ELSE duration_ms
         END
       WHERE game_id = $1 AND outcome IS NULL
       RETURNING outcome`,
      [
        game.game_id,
        delta.roundCount,
        delta.joined,
        delta.left,
        delta.presentations.reduce((sum, item) => sum + item.count, 0),
        delta.replacements,
        delta.evaluatedHuman,
        delta.evaluatedBot,
        delta.catalogHuman,
        delta.catalogBot,
        delta.customHuman,
        delta.customBot,
        delta.floodHuman,
        delta.floodBot,
        delta.keyboardHuman,
        delta.keyboardBot,
        delta.sonOpportunitiesHuman,
        delta.sonOpportunitiesBot,
        delta.sonCallsHuman,
        delta.sonCallsBot,
        delta.sonMissedHuman,
        delta.sonMissedBot,
        delta.sonPenaltiesHuman,
        delta.sonPenaltiesBot,
        attack.chains,
        attack.lengthSum,
        attack.penaltySum,
        attack.accepted,
        attack.shielded,
        attack.openCards,
        delta.firstFinish,
        delta.completed,
        at,
      ],
    );
    await insertSpecials(client, game.game_id, mergeSpecials([...delta.specials, ...delta.drawn]));
    await insertPresentations(client, game.game_id, delta.presentations);
    await insertWins(client, game.game_id, delta.wins);
    if (finished.rows[0]?.outcome === 'completed') {
      await client.query(
        `UPDATE analytics_rooms SET
           games_completed = games_completed + 1,
           first_game_completed_at = COALESCE(first_game_completed_at, $2),
           updated_at = $2
         WHERE room_id = $1`,
        [roomId, at],
      );
    }
  }
}

function mergeSpecials(rows: readonly SpecialDelta[]): SpecialDelta[] {
  const merged = new Map<string, SpecialDelta>();
  for (const row of rows) {
    const key = `${row.effectId}:${row.actorKind}`;
    const current = merged.get(key);
    if (current === undefined) {
      merged.set(key, { ...row });
      continue;
    }
    current.rawPlays += row.rawPlays;
    current.effectivePlays += row.effectivePlays;
    current.dealt += row.dealt;
    current.drawn += row.drawn;
  }
  return [...merged.values()];
}

async function insertSpecials(
  client: pg.PoolClient,
  gameId: string,
  rows: readonly SpecialDelta[],
): Promise<void> {
  for (const row of rows) {
    if (row.rawPlays === 0 && row.effectivePlays === 0 && row.dealt === 0 && row.drawn === 0) {
      continue;
    }
    await client.query(
      `INSERT INTO analytics_special_stats (
         game_id, effect_id, actor_kind, raw_plays, effective_plays, dealt, drawn
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (game_id, effect_id, actor_kind) DO UPDATE SET
         raw_plays = analytics_special_stats.raw_plays + EXCLUDED.raw_plays,
         effective_plays = analytics_special_stats.effective_plays + EXCLUDED.effective_plays,
         dealt = analytics_special_stats.dealt + EXCLUDED.dealt,
         drawn = analytics_special_stats.drawn + EXCLUDED.drawn`,
      [gameId, row.effectId, row.actorKind, row.rawPlays, row.effectivePlays, row.dealt, row.drawn],
    );
  }
}

async function insertPresentations(
  client: pg.PoolClient,
  gameId: string,
  rows: readonly { contentId: string; count: number }[],
): Promise<void> {
  for (const row of rows) {
    if (row.count === 0) continue;
    await client.query(
      `INSERT INTO analytics_tweet_stats (game_id, content_id, presentations)
       VALUES ($1, $2, $3)
       ON CONFLICT (game_id, content_id) DO UPDATE SET
         presentations = analytics_tweet_stats.presentations + EXCLUDED.presentations`,
      [gameId, row.contentId, row.count],
    );
  }
}

async function insertWins(
  client: pg.PoolClient,
  gameId: string,
  wins: readonly WinDelta[],
): Promise<void> {
  for (const win of wins) {
    await client.query(
      `INSERT INTO analytics_comment_wins (game_id, content_id, custom, flood, actor_kind, wins)
       VALUES ($1, $2, $3, $4, $5, 1)
       ON CONFLICT (game_id, content_id, custom, flood, actor_kind) DO UPDATE SET
         wins = analytics_comment_wins.wins + 1`,
      [gameId, win.contentId ?? '', win.custom, win.flood, win.actorKind],
    );
  }
}
