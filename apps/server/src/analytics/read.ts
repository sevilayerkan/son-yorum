import { SPECIAL_EFFECT_IDS } from '@son-yorum/engine';
import type pg from 'pg';
import { rate } from './rates.js';
import type {
  AnalyticsFilter,
  CardReport,
  GameReport,
  RoomReport,
  RoomSizeStats,
  TimerPreference,
} from './report.js';

type SqlRow = Record<string, unknown>;

const ROOM_WHERE = `
  ($1::timestamptz IS NULL OR created_at >= $1::timestamptz)
  AND ($2::timestamptz IS NULL OR created_at < $2::timestamptz)
  AND ($3::text = 'all' OR mode = $3::text)
`;

const GAME_WHERE = `
  ($1::timestamptz IS NULL OR g.started_at >= $1::timestamptz)
  AND ($2::timestamptz IS NULL OR g.started_at < $2::timestamptz)
  AND ($3::text = 'all' OR g.mode = $3::text)
`;

/** Multiplayer room cohort. A single-mode filter yields no rows. */
const MULTI_ROOM_WHERE = `
  mode = 'multiplayer'
  AND $3::text <> 'single'
  AND ($1::timestamptz IS NULL OR created_at >= $1::timestamptz)
  AND ($2::timestamptz IS NULL OR created_at < $2::timestamptz)
`;

const MULTI_GAME_WHERE = `
  g.mode = 'multiplayer'
  AND $3::text <> 'single'
  AND ($1::timestamptz IS NULL OR g.started_at >= $1::timestamptz)
  AND ($2::timestamptz IS NULL OR g.started_at < $2::timestamptz)
`;

export async function readRoomReport(pool: pg.Pool, filter: AnalyticsFilter): Promise<RoomReport> {
  const params = filterParams(filter);
  const counts = await pool.query<SqlRow>(
    `SELECT
       COUNT(*)::int AS created,
       COUNT(*) FILTER (WHERE mode = 'multiplayer')::int AS multiplayer,
       COUNT(*) FILTER (WHERE mode = 'single')::int AS solo,
       AVG(games_started)::float8 AS games_per_room
     FROM analytics_rooms
     WHERE ${ROOM_WHERE}`,
    params,
  );
  const current = await pool.query<SqlRow>(
    `SELECT
       COUNT(*) FILTER (WHERE closed_at IS NULL)::int AS open_rooms,
       COUNT(*) FILTER (WHERE closed_at IS NULL AND games_started = 0)::int AS waiting,
       COUNT(*) FILTER (
         WHERE closed_at IS NULL AND games_started > 0 AND NOT EXISTS (
           SELECT 1 FROM analytics_games g
           WHERE g.room_id = analytics_rooms.room_id AND g.outcome IS NULL
         )
       )::int AS finished_open
     FROM analytics_rooms
     WHERE ($1::text = 'all' OR mode = $1::text)`,
    [filter.mode],
  );
  const ongoing = await pool.query<SqlRow>(
    `SELECT COUNT(*)::int AS games
     FROM analytics_games g
     JOIN analytics_rooms r ON r.room_id = g.room_id
     WHERE g.outcome IS NULL AND r.closed_at IS NULL
       AND ($1::text = 'all' OR g.mode = $1::text)`,
    [filter.mode],
  );
  const createdSize = await loadRoomSize(pool, MULTI_ROOM_WHERE, params);
  const startedSize = await loadRoomSize(
    pool,
    `${MULTI_ROOM_WHERE} AND first_game_started_at IS NOT NULL`,
    params,
  );
  const starts = await pool.query<SqlRow>(
    `SELECT AVG(g.human_count)::float8 AS average
     FROM analytics_games g
     WHERE ${MULTI_GAME_WHERE}`,
    params,
  );
  const lobby = await pool.query<SqlRow>(
    `SELECT
       AVG(lobby_wait_ms)::float8 AS average,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY lobby_wait_ms)::float8 AS median,
       COUNT(*)::int AS rooms
     FROM analytics_rooms
     WHERE ${MULTI_ROOM_WHERE}
       AND first_game_started_at IS NOT NULL
       AND lobby_wait_ms IS NOT NULL`,
    params,
  );
  const funnel = await pool.query<SqlRow>(
    `SELECT
       COUNT(*)::int AS created,
       COUNT(*) FILTER (WHERE reached_two_humans_at IS NOT NULL)::int AS two_humans,
       COUNT(*) FILTER (WHERE first_game_started_at IS NOT NULL)::int AS started,
       COUNT(*) FILTER (WHERE first_game_completed_at IS NOT NULL)::int AS completed,
       COUNT(*) FILTER (WHERE first_rematch_started_at IS NOT NULL)::int AS rematch,
       COUNT(*) FILTER (WHERE closed_at IS NULL AND first_game_started_at IS NULL)::int AS pending,
       COUNT(*) FILTER (WHERE closed_at IS NOT NULL AND first_game_started_at IS NULL)::int AS closed_without
     FROM analytics_rooms
     WHERE ${MULTI_ROOM_WHERE}`,
    params,
  );

  const countRow = one(counts.rows);
  const currentRow = one(current.rows);
  const lobbyRow = one(lobby.rows);
  const funnelRow = one(funnel.rows);
  const created = int(funnelRow.created);
  const started = int(funnelRow.started);
  const completed = int(funnelRow.completed);
  const rematch = int(funnelRow.rematch);
  const closedWithout = int(funnelRow.closed_without);
  const createdToStarted = rate(started, created);
  return {
    reportingTimezone: 'UTC',
    roomsCreated: int(countRow.created),
    multiplayerRooms: int(countRow.multiplayer),
    soloRooms: int(countRow.solo),
    current: {
      openRooms: int(currentRow.open_rooms),
      waitingLobbies: int(currentRow.waiting),
      ongoingGames: int(ongoing.rows[0]?.games),
      openFinishedRooms: int(currentRow.finished_open),
    },
    multiplayerRoomSize: createdSize,
    startedMultiplayerRoomSize: startedSize,
    averageHumansAtGameStart: num(starts.rows[0]?.average),
    lobbyWaitMs: {
      average: num(lobbyRow.average),
      median: num(lobbyRow.median),
      rooms: int(lobbyRow.rooms),
    },
    gamesPerRoom: num(countRow.games_per_room),
    funnel: {
      created,
      twoHumans: int(funnelRow.two_humans),
      started,
      completed,
      rematch,
      pendingLobbies: int(funnelRow.pending),
      closedWithoutStarting: closedWithout,
      createdToStarted,
      startedToCompleted: rate(completed, started),
      completedToRematch: rate(rematch, completed),
      roomConversionRate: createdToStarted,
      lobbyAbandonmentRate: rate(closedWithout, closedWithout + started),
    },
  };
}

export async function readGameReport(pool: pg.Pool, filter: AnalyticsFilter): Promise<GameReport> {
  const params = filterParams(filter);
  const summary = await pool.query<SqlRow>(
    `SELECT
       COUNT(*)::int AS started,
       COUNT(*) FILTER (WHERE outcome = 'completed')::int AS completed,
       COUNT(*) FILTER (WHERE outcome = 'abandoned')::int AS abandoned,
       COUNT(*) FILTER (WHERE outcome IS NULL)::int AS ongoing,
       COUNT(*) FILTER (WHERE mode = 'multiplayer')::int AS multiplayer,
       COUNT(*) FILTER (WHERE mode = 'single')::int AS solo,
       AVG(human_count)::float8 AS average_humans,
       AVG(bot_count)::float8 AS average_bots,
       AVG(starting_players)::float8 AS average_starting,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY starting_players)::float8 AS median_starting,
       AVG(peak_players)::float8 AS average_peak,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY peak_players)::float8 AS median_peak,
       COUNT(*) FILTER (WHERE ordinal > 1)::int AS rematches,
       COUNT(*) FILTER (
         WHERE outcome = 'completed'
           AND EXISTS (
             SELECT 1 FROM analytics_games later
             WHERE later.room_id = g.room_id AND later.ordinal = g.ordinal + 1
           )
       )::int AS followed
     FROM analytics_games g
     WHERE ${GAME_WHERE}`,
    params,
  );
  const completedDuration = await durationStats(pool, params, 'completed');
  const abandonedDuration = await durationStats(pool, params, 'abandoned');
  const finishes = await pool.query<SqlRow>(
    `SELECT
       AVG(EXTRACT(EPOCH FROM (first_finish_at - started_at)) * 1000)::float8 AS average,
       percentile_cont(0.5) WITHIN GROUP (
         ORDER BY EXTRACT(EPOCH FROM (first_finish_at - started_at)) * 1000
       )::float8 AS median,
       COUNT(*)::int AS games
     FROM analytics_games g
     WHERE ${GAME_WHERE} AND first_finish_at IS NOT NULL`,
    params,
  );
  const rounds = await pool.query<SqlRow>(
    `SELECT
       AVG(round_count)::float8 AS average,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY round_count)::float8 AS median,
       COUNT(*)::int AS games
     FROM analytics_games g
     WHERE ${GAME_WHERE} AND outcome IS NOT NULL`,
    params,
  );
  const byPlayers = await pool.query<{
    player_count: number;
    games: number;
    average: number | null;
    median: number | null;
  }>(
    `SELECT
       starting_players::int AS player_count,
       COUNT(*)::int AS games,
       AVG(duration_ms)::float8 AS average,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms)::float8 AS median
     FROM analytics_games g
     WHERE ${GAME_WHERE} AND outcome = 'completed' AND duration_ms IS NOT NULL
     GROUP BY starting_players
     ORDER BY starting_players`,
    params,
  );
  const solo = await pool.query<SqlRow>(
    `SELECT
       COUNT(*)::int AS rooms,
       AVG(solo_bot_count)::float8 AS average_bots,
       COUNT(*) FILTER (WHERE solo_difficulty = 'easy')::int AS easy,
       COUNT(*) FILTER (WHERE solo_difficulty = 'normal')::int AS normal_difficulty,
       COUNT(*) FILTER (WHERE solo_difficulty = 'hard')::int AS hard,
       COUNT(*) FILTER (WHERE solo_difficulty IS NULL)::int AS difficulty_unset,
       COUNT(*) FILTER (WHERE solo_speed = 'fast')::int AS fast,
       COUNT(*) FILTER (WHERE solo_speed = 'normal')::int AS normal_speed,
       COUNT(*) FILTER (WHERE solo_speed = 'slow')::int AS slow,
       COUNT(*) FILTER (WHERE solo_speed IS NULL)::int AS speed_unset
     FROM analytics_rooms
     WHERE mode = 'single'
       AND ($3::text = 'all' OR $3::text = 'single')
       AND ($1::timestamptz IS NULL OR created_at >= $1::timestamptz)
       AND ($2::timestamptz IS NULL OR created_at < $2::timestamptz)`,
    params,
  );
  const timerRows = await pool.query<{ kind: string; ms: number | null; games: number }>(
    `SELECT 'turn' AS kind, turn_timer_ms AS ms, COUNT(*)::int AS games
     FROM analytics_games g WHERE ${GAME_WHERE} GROUP BY turn_timer_ms
     UNION ALL
     SELECT 'reaction', reaction_timer_ms, COUNT(*)::int
     FROM analytics_games g WHERE ${GAME_WHERE} GROUP BY reaction_timer_ms
     UNION ALL
     SELECT 'evaluation', evaluation_timer_ms, COUNT(*)::int
     FROM analytics_games g WHERE ${GAME_WHERE} GROUP BY evaluation_timer_ms`,
    params,
  );

  const row = one(summary.rows);
  const finish = one(finishes.rows);
  const round = one(rounds.rows);
  const soloRow = one(solo.rows);
  const completed = int(row.completed);
  const abandoned = int(row.abandoned);
  return {
    reportingTimezone: 'UTC',
    started: int(row.started),
    completed,
    abandoned,
    ongoing: int(row.ongoing),
    multiplayer: int(row.multiplayer),
    soloGames: int(row.solo),
    averageHumans: num(row.average_humans),
    averageBots: num(row.average_bots),
    startingPlayers: { average: num(row.average_starting), median: num(row.median_starting) },
    peakPlayers: { average: num(row.average_peak), median: num(row.median_peak) },
    durationMs: completedDuration,
    abandonedDurationMs: abandonedDuration,
    timeToFirstFinishMs: {
      average: num(finish.average),
      median: num(finish.median),
      games: int(finish.games),
    },
    rounds: { average: num(round.average), median: num(round.median), games: int(round.games) },
    durationByStartingPlayers: byPlayers.rows.map((item) => ({
      playerCount: int(item.player_count),
      games: int(item.games),
      averageDurationMs: num(item.average),
      medianDurationMs: num(item.median),
    })),
    completionRate: rate(completed, completed + abandoned),
    abandonmentRate: rate(abandoned, completed + abandoned),
    rematchCount: int(row.rematches),
    completedFollowedByRematch: int(row.followed),
    rematchRate: rate(int(row.followed), completed),
    soloPreferences: {
      rooms: int(soloRow.rooms),
      averageBots: num(soloRow.average_bots),
      difficulty: {
        easy: int(soloRow.easy),
        normal: int(soloRow.normal_difficulty),
        hard: int(soloRow.hard),
        unset: int(soloRow.difficulty_unset),
      },
      speed: {
        fast: int(soloRow.fast),
        normal: int(soloRow.normal_speed),
        slow: int(soloRow.slow),
        unset: int(soloRow.speed_unset),
      },
    },
    timers: {
      turn: timerPreference(timerRows.rows.filter((item) => item.kind === 'turn')),
      reaction: timerPreference(timerRows.rows.filter((item) => item.kind === 'reaction')),
      evaluation: timerPreference(timerRows.rows.filter((item) => item.kind === 'evaluation')),
    },
  };
}

export async function readCardReport(pool: pg.Pool, filter: AnalyticsFilter): Promise<CardReport> {
  const params = filterParams(filter);
  const started = await pool.query<{ games: number }>(
    `SELECT COUNT(*)::int AS games FROM analytics_games g WHERE ${GAME_WHERE}`,
    params,
  );
  const startedGames = int(started.rows[0]?.games);
  const specials = await pool.query<{
    effect_id: string;
    actor_kind: 'human' | 'bot';
    raw_plays: number;
    effective_plays: number;
    dealt: number;
    drawn: number;
  }>(
    `SELECT effect_id, actor_kind,
            COALESCE(SUM(raw_plays), 0)::int AS raw_plays,
            COALESCE(SUM(effective_plays), 0)::int AS effective_plays,
            COALESCE(SUM(dealt), 0)::int AS dealt,
            COALESCE(SUM(drawn), 0)::int AS drawn
     FROM analytics_special_stats s
     JOIN analytics_games g ON g.game_id = s.game_id
     WHERE ${GAME_WHERE}
     GROUP BY effect_id, actor_kind`,
    params,
  );
  const comments = await pool.query<SqlRow>(
    `SELECT
       COALESCE(SUM(evaluated_human + evaluated_bot), 0)::int AS evaluated,
       COALESCE(SUM(catalog_human + catalog_bot), 0)::int AS catalog,
       COALESCE(SUM(custom_human + custom_bot), 0)::int AS custom,
       COALESCE(SUM(evaluated_human), 0)::int AS evaluated_human,
       COALESCE(SUM(evaluated_bot), 0)::int AS evaluated_bot,
       COALESCE(SUM(catalog_human), 0)::int AS catalog_human,
       COALESCE(SUM(catalog_bot), 0)::int AS catalog_bot,
       COALESCE(SUM(custom_human), 0)::int AS custom_human,
       COALESCE(SUM(custom_bot), 0)::int AS custom_bot,
       COALESCE(SUM(flood_human + flood_bot), 0)::int AS flood,
       COALESCE(SUM(keyboard_human), 0)::int AS keyboard_human,
       COALESCE(SUM(keyboard_bot), 0)::int AS keyboard_bot,
       COALESCE(SUM(tweets_presented), 0)::int AS presentations,
       COALESCE(SUM(tweets_replaced), 0)::int AS replacements,
       COALESCE(SUM(attack_chains), 0)::int AS chains,
       COALESCE(SUM(attack_length_sum), 0)::int AS length_sum,
       COALESCE(SUM(attack_penalty_sum), 0)::int AS penalty_sum,
       COALESCE(SUM(attack_accepted), 0)::int AS accepted,
       COALESCE(SUM(attack_shielded), 0)::int AS shielded,
       COALESCE(SUM(son_opportunities_human + son_opportunities_bot), 0)::int AS opportunities,
       COALESCE(SUM(son_calls_human + son_calls_bot), 0)::int AS calls,
       COALESCE(SUM(son_missed_human + son_missed_bot), 0)::int AS missed,
       COALESCE(SUM(son_penalties_human + son_penalties_bot), 0)::int AS penalties,
       COALESCE(SUM(son_opportunities_human), 0)::int AS opportunities_human,
       COALESCE(SUM(son_opportunities_bot), 0)::int AS opportunities_bot,
       COALESCE(SUM(son_calls_human), 0)::int AS calls_human,
       COALESCE(SUM(son_calls_bot), 0)::int AS calls_bot,
       COALESCE(SUM(son_missed_human), 0)::int AS missed_human,
       COALESCE(SUM(son_missed_bot), 0)::int AS missed_bot,
       COALESCE(SUM(son_penalties_human), 0)::int AS penalties_human,
       COALESCE(SUM(son_penalties_bot), 0)::int AS penalties_bot
     FROM analytics_games g
     WHERE ${GAME_WHERE}`,
    params,
  );
  const wins = await pool.query<{
    content_id: string;
    custom: boolean;
    flood: boolean;
    actor_kind: 'human' | 'bot';
    wins: number;
  }>(
    `SELECT content_id, custom, flood, actor_kind, COALESCE(SUM(wins), 0)::int AS wins
     FROM analytics_comment_wins w
     JOIN analytics_games g ON g.game_id = w.game_id
     WHERE ${GAME_WHERE}
     GROUP BY content_id, custom, flood, actor_kind
     ORDER BY wins DESC, content_id ASC`,
    params,
  );

  const found = new Map(specials.rows.map((row) => [`${row.effect_id}:${row.actor_kind}`, row]));
  const specialRows: CardReport['specials'] = [];
  for (const effectId of SPECIAL_EFFECT_IDS) {
    for (const actorKind of ['human', 'bot'] as const) {
      const row = found.get(`${effectId}:${actorKind}`);
      const rawPlays = row?.raw_plays ?? 0;
      const effectivePlays = row?.effective_plays ?? 0;
      const dealt = row?.dealt ?? 0;
      const drawn = row?.drawn ?? 0;
      specialRows.push({
        effectId,
        actorKind,
        rawPlays,
        effectivePlays,
        dealt,
        drawn,
        rawPerStartedGame: rate(rawPlays, startedGames),
        effectivePerStartedGame: rate(effectivePlays, startedGames),
        acquiredPerStartedGame: rate(dealt + drawn, startedGames),
      });
    }
  }
  const comment = one(comments.rows);
  const winRows = wins.rows.map((row) => ({
    contentId: row.custom || row.content_id === '' ? null : row.content_id,
    custom: row.custom,
    flood: row.flood,
    actorKind: row.actor_kind,
    wins: row.wins,
  }));
  const winTotal = winRows.reduce((sum, row) => sum + row.wins, 0);
  const catalogWins = winRows.filter((row) => !row.custom).reduce((sum, row) => sum + row.wins, 0);
  const customWins = winTotal - catalogWins;
  const floodWins = winRows.filter((row) => row.flood).reduce((sum, row) => sum + row.wins, 0);
  const opportunities = int(comment.opportunities);
  const missed = int(comment.missed);
  const presentations = int(comment.presentations);
  const chains = int(comment.chains);
  const accepted = int(comment.accepted);
  return {
    reportingTimezone: 'UTC',
    startedGames,
    specials: specialRows,
    comments: {
      evaluatedSubmissions: int(comment.evaluated),
      catalogComments: int(comment.catalog),
      customSubmissions: int(comment.custom),
      wins: winTotal,
      catalogWins,
      customWins,
      winRate: rate(winTotal, int(comment.evaluated)),
      human: {
        evaluated: int(comment.evaluated_human),
        catalog: int(comment.catalog_human),
        custom: int(comment.custom_human),
      },
      bot: {
        evaluated: int(comment.evaluated_bot),
        catalog: int(comment.catalog_bot),
        custom: int(comment.custom_bot),
      },
    },
    winsByContent: winRows,
    tweets: {
      presentations,
      replacements: int(comment.replacements),
      replacementRate: rate(int(comment.replacements), presentations),
    },
    attacks: {
      resolvedChains: chains,
      chainLengthSum: int(comment.length_sum),
      averageChainLength: rate(int(comment.length_sum), chains),
      penaltySum: int(comment.penalty_sum),
      accepted,
      averagePenalty: rate(int(comment.penalty_sum), accepted),
      shieldUses: int(comment.shielded),
      shieldCancellations: int(comment.shielded),
    },
    sonYorum: {
      opportunities,
      calls: int(comment.calls),
      missed,
      penalties: int(comment.penalties),
      callRate: rate(int(comment.calls), opportunities),
      missRate: rate(missed, opportunities),
      penaltyRate: rate(int(comment.penalties), missed),
      human: {
        opportunities: int(comment.opportunities_human),
        calls: int(comment.calls_human),
        missed: int(comment.missed_human),
        penalties: int(comment.penalties_human),
      },
      bot: {
        opportunities: int(comment.opportunities_bot),
        calls: int(comment.calls_bot),
        missed: int(comment.missed_bot),
        penalties: int(comment.penalties_bot),
      },
    },
    flood: {
      submissions: int(comment.flood),
      wins: floodWins,
      winRate: rate(floodWins, int(comment.flood)),
    },
    keyboard: { human: int(comment.keyboard_human), bot: int(comment.keyboard_bot) },
  };
}

async function durationStats(
  pool: pg.Pool,
  params: [Date | null, Date | null, string],
  outcome: 'completed' | 'abandoned',
): Promise<{ average: number | null; median: number | null; games: number }> {
  const result = await pool.query<SqlRow>(
    `SELECT
       AVG(duration_ms)::float8 AS average,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms)::float8 AS median,
       COUNT(*)::int AS games
     FROM analytics_games g
     WHERE ${GAME_WHERE} AND outcome = $4 AND duration_ms IS NOT NULL`,
    [...params, outcome],
  );
  const row = one(result.rows);
  return { average: num(row.average), median: num(row.median), games: int(row.games) };
}

function timerPreference(rows: readonly { ms: number | null; games: number }[]): TimerPreference {
  const values: { ms: number; games: number }[] = [];
  let unlimited = 0;
  for (const row of rows) {
    if (row.ms === null) unlimited += row.games;
    else values.push({ ms: row.ms, games: row.games });
  }
  values.sort((left, right) => left.ms - right.ms);
  return { unlimited, values };
}

function sizeDistribution(
  rows: readonly { size: number; rooms: number }[],
): Record<string, number> {
  const distribution: Record<string, number> = {};
  for (let size = 2; size <= 16; size += 1) distribution[String(size)] = 0;
  for (const row of rows) {
    if (row.size < 2 || row.size > 16) continue;
    distribution[String(row.size)] = row.rooms;
  }
  return distribution;
}

async function loadRoomSize(
  pool: pg.Pool,
  whereSql: string,
  params: [Date | null, Date | null, string],
): Promise<RoomSizeStats> {
  const size = await pool.query<SqlRow>(
    `SELECT
       AVG(peak_seated_humans)::float8 AS average,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY peak_seated_humans)::float8 AS median,
       MAX(peak_seated_humans)::int AS maximum,
       COUNT(*)::int AS rooms,
       COUNT(*) FILTER (WHERE peak_seated_humans = 1)::int AS size1
     FROM analytics_rooms
     WHERE ${whereSql}`,
    params,
  );
  const sizes = await pool.query<{ size: number; rooms: number }>(
    `SELECT peak_seated_humans::int AS size, COUNT(*)::int AS rooms
     FROM analytics_rooms
     WHERE ${whereSql}
     GROUP BY peak_seated_humans`,
    params,
  );
  const common = await pool.query<{ size: number }>(
    `SELECT peak_seated_humans::int AS size
     FROM analytics_rooms
     WHERE ${whereSql}
     GROUP BY peak_seated_humans
     ORDER BY COUNT(*) DESC, peak_seated_humans ASC
     LIMIT 1`,
    params,
  );
  const sizeRow = one(size.rows);
  return {
    average: num(sizeRow.average),
    median: num(sizeRow.median),
    mostCommon: common.rows[0] === undefined ? null : int(common.rows[0].size),
    maximum: num(sizeRow.maximum),
    distribution: sizeDistribution(sizes.rows),
    size1Rooms: int(sizeRow.size1),
    rooms: int(sizeRow.rooms),
  };
}

function one(rows: readonly SqlRow[]): SqlRow {
  return rows[0] ?? {};
}

export interface GameActivityDay {
  day: string;
  started: number;
  completed: number;
  abandoned: number;
}

export interface PresentedTweet {
  contentId: string;
  presentations: number;
}

export async function readGameActivity(
  pool: pg.Pool,
  filter: AnalyticsFilter,
): Promise<GameActivityDay[]> {
  const result = await pool.query<SqlRow>(
    `SELECT
       to_char(g.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
       COUNT(*)::int AS started,
       COUNT(*) FILTER (WHERE g.outcome = 'completed')::int AS completed,
       COUNT(*) FILTER (WHERE g.outcome = 'abandoned')::int AS abandoned
     FROM analytics_games g
     WHERE ${GAME_WHERE}
     GROUP BY 1
     ORDER BY 1`,
    filterParams(filter),
  );
  return result.rows.map((row) => ({
    day: String(row.day),
    started: int(row.started),
    completed: int(row.completed),
    abandoned: int(row.abandoned),
  }));
}

export async function readPresentedTweets(
  pool: pg.Pool,
  filter: AnalyticsFilter,
): Promise<PresentedTweet[]> {
  const result = await pool.query<SqlRow>(
    `SELECT t.content_id, COALESCE(SUM(t.presentations), 0)::int AS presentations
     FROM analytics_tweet_stats t
     JOIN analytics_games g ON g.game_id = t.game_id
     WHERE ${GAME_WHERE}
     GROUP BY t.content_id
     ORDER BY presentations DESC, t.content_id ASC
     LIMIT 10`,
    filterParams(filter),
  );
  return result.rows.map((row) => ({
    contentId: String(row.content_id),
    presentations: int(row.presentations),
  }));
}

function filterParams(filter: AnalyticsFilter): [Date | null, Date | null, string] {
  return [filter.from, filter.to, filter.mode];
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function int(value: unknown): number {
  return num(value) ?? 0;
}
