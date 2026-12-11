import type { ContentCatalog } from '@son-yorum/engine';
import type { OperationalSnapshot } from '../analytics/operational.js';
import type { CardReport, GameReport, RoomReport, RoomSizeStats } from '../analytics/report.js';
import type { ActivityDay } from './query.js';
import type { PresentedTweet } from '../analytics/read.js';

export function commentText(catalog: ContentCatalog): Map<string, string> {
  return new Map(catalog.comments.map((comment) => [comment.id, comment.text]));
}

export function tweetText(catalog: ContentCatalog): Map<string, string> {
  return new Map(catalog.tweets.map((tweet) => [tweet.id, tweet.text]));
}

function sizeBody(size: RoomSizeStats) {
  return {
    average: size.average,
    median: size.median,
    mostCommon: size.mostCommon,
    maximum: size.maximum,
    distribution: size.distribution,
    size1Rooms: size.size1Rooms,
    rooms: size.rooms,
  };
}

export function roomBody(report: RoomReport) {
  return {
    reportingTimezone: report.reportingTimezone,
    roomsCreated: report.roomsCreated,
    multiplayerRooms: report.multiplayerRooms,
    soloRooms: report.soloRooms,
    current: report.current,
    primaryRoomSize: sizeBody(report.startedMultiplayerRoomSize),
    allCreatedRoomSize: sizeBody(report.multiplayerRoomSize),
    neverStartedRooms: report.multiplayerRoomSize.rooms - report.startedMultiplayerRoomSize.rooms,
    averageHumansAtGameStart: report.averageHumansAtGameStart,
    lobbyWaitMs: report.lobbyWaitMs,
    gamesPerRoom: report.gamesPerRoom,
    funnel: report.funnel,
    dateFilterIgnoresCurrent: true,
  };
}

export function gameBody(report: GameReport) {
  return {
    reportingTimezone: report.reportingTimezone,
    started: report.started,
    completed: report.completed,
    abandoned: report.abandoned,
    ongoing: report.ongoing,
    multiplayer: report.multiplayer,
    soloGames: report.soloGames,
    averageHumans: report.averageHumans,
    averageBots: report.averageBots,
    startingPlayers: report.startingPlayers,
    peakPlayers: report.peakPlayers,
    durationMs: report.durationMs,
    durationIncludesPausedTime: true,
    pauseExcludedDurationAvailable: false,
    abandonedDurationMs: report.abandonedDurationMs,
    timeToFirstFinishMs: report.timeToFirstFinishMs,
    rounds: report.rounds,
    durationByStartingPlayers: report.durationByStartingPlayers,
    completionRate: report.completionRate,
    abandonmentRate: report.abandonmentRate,
    rematchCount: report.rematchCount,
    completedFollowedByRematch: report.completedFollowedByRematch,
    rematchRate: report.rematchRate,
    soloPreferences: report.soloPreferences,
    timers: report.timers,
  };
}

export function cardBody(
  report: CardReport,
  tweets: readonly PresentedTweet[],
  comments: ReadonlyMap<string, string>,
  tweetCatalog: ReadonlyMap<string, string>,
) {
  return {
    reportingTimezone: report.reportingTimezone,
    startedGames: report.startedGames,
    specials: report.specials,
    comments: report.comments,
    wins: report.winsByContent.map((win) => {
      const text =
        win.custom || win.contentId === null ? null : (comments.get(win.contentId) ?? null);
      return {
        custom: win.custom,
        flood: win.flood,
        actorKind: win.actorKind,
        wins: win.wins,
        text,
        contentId: win.custom ? null : win.contentId,
      };
    }),
    commentSubmissionRanking: null,
    presentedTweets: tweets.map((tweet) => ({
      contentId: tweet.contentId,
      presentations: tweet.presentations,
      text: tweetCatalog.get(tweet.contentId) ?? null,
    })),
    tweetReplacementRanking: null,
    tweets: report.tweets,
    attacks: report.attacks,
    sonYorum: report.sonYorum,
    flood: report.flood,
    keyboard: report.keyboard,
  };
}

export function systemBody(snapshot: OperationalSnapshot) {
  return {
    resetsOnRestart: true,
    followsDateFilter: false,
    processCpuIsHostCpu: false,
    serviceAvailabilityAvailable: false,
    serviceAvailabilityPercent: snapshot.serviceAvailabilityPercent,
    hostCpuPercent: snapshot.hostCpuPercent,
    hostMemoryBytes: snapshot.hostMemoryBytes,
    processUptimeSeconds: snapshot.processUptimeSeconds,
    processCpuPercentOfOneCore: snapshot.processCpuPercentOfOneCore,
    processMemory: snapshot.processMemory,
    pool: snapshot.pool,
    sockets: snapshot.sockets,
    connectedHumanPlayers: snapshot.connectedHumanPlayers,
    connectedPendingHumans: snapshot.connectedPendingHumans,
    activeRooms: snapshot.activeRooms,
    pausedRooms: snapshot.pausedRooms,
    waitingLobbies: snapshot.waitingLobbies,
    finishedRooms: snapshot.finishedRooms,
    reconnects: snapshot.reconnects,
    unexpectedDisconnects: snapshot.unexpectedDisconnects,
    commands: snapshot.commands,
    internalErrors: snapshot.internalErrors,
    latency: {
      count: snapshot.latency.count,
      p50Ms: snapshot.latency.p50Ms,
      p95Ms: snapshot.latency.p95Ms,
      p99Ms: snapshot.latency.p99Ms,
      overflow: snapshot.latency.overflow,
    },
  };
}

export function overviewBody(
  games: GameReport,
  activity: readonly ActivityDay[],
  live: {
    connectedHumanPlayers: number;
    activeRooms: number;
    pausedRooms: number;
    waitingLobbies: number;
  },
) {
  return {
    reportingTimezone: 'UTC' as const,
    live: { ...live, followsDateFilter: false, resetsOnRestart: true },
    games: {
      started: games.started,
      completed: games.completed,
      abandoned: games.abandoned,
      ongoing: games.ongoing,
      multiplayer: games.multiplayer,
      soloGames: games.soloGames,
    },
    activity,
    external: {
      googleAnalytics: 'https://analytics.google.com/',
      cloudflare: 'https://dash.cloudflare.com/',
      combinedVisitorTotal: null,
    },
  };
}
