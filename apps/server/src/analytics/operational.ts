import type pg from 'pg';

/** Histogram ceilings in milliseconds. The last bucket counts everything slower. */
export const LATENCY_BOUNDS_MS = [
  1, 2, 5, 10, 20, 50, 100, 250, 500, 1000, 2500, 5000, 10_000,
] as const;

export interface PresenceGauges {
  /** Seated humans with a live socket. Pending requests and bots are excluded. */
  connectedHumanPlayers: number;
  connectedPendingHumans: number;
  /** A game in progress with at least two connected active participants. */
  activeRooms: number;
  /** A game in progress that the engine has paused. */
  pausedRooms: number;
  waitingLobbies: number;
  finishedRooms: number;
}

export interface OperationalSnapshot {
  processUptimeSeconds: number;
  /** No probe history is stored, so a service-availability percentage is unavailable. */
  serviceAvailabilityPercent: null;
  /** Node.js process CPU since the previous snapshot, as a percent of one core. */
  processCpuPercentOfOneCore: number | null;
  hostCpuPercent: null;
  processMemory: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    externalBytes: number;
  };
  hostMemoryBytes: null;
  pool: {
    max: number;
    total: number;
    idle: number;
    waiting: number;
    /** Share of the node-pg pool that is checked out or idle. Not Postgres max_connections. */
    utilization: number | null;
  };
  sockets: number;
  connectedHumanPlayers: number;
  connectedPendingHumans: number;
  activeRooms: number;
  pausedRooms: number;
  waitingLobbies: number;
  finishedRooms: number;
  reconnects: { attempts: number; successes: number; failures: number };
  unexpectedDisconnects: number;
  commands: { accepted: number; rejected: number };
  internalErrors: number;
  latency: {
    count: number;
    p50Ms: number | null;
    p95Ms: number | null;
    p99Ms: number | null;
    overflow: number;
    boundsMs: readonly number[];
  };
}

/** Transport drops and ping timeouts. An intentional client close is not unexpected. */
export function isUnexpectedDisconnect(reason: string): boolean {
  return reason === 'transport close' || reason === 'ping timeout';
}

/**
 * Process-local counters and a fixed latency histogram.
 * These reset when the process starts. They are not a durability or uptime record.
 */
export class OperationalMetrics {
  private sockets = 0;
  private reconnectAttempts = 0;
  private reconnectSuccesses = 0;
  private reconnectFailures = 0;
  private unexpectedDisconnects = 0;
  private commandsAccepted = 0;
  private commandsRejected = 0;
  private internalErrors = 0;
  private readonly latencyCounts: number[] = Array.from(
    { length: LATENCY_BOUNDS_MS.length + 1 },
    () => 0,
  );
  private latencyTotal = 0;
  private cpuLast: { usage: NodeJS.CpuUsage; at: bigint } | null = null;

  addSocket(): void {
    this.sockets += 1;
  }

  removeSocket(): void {
    this.sockets = Math.max(0, this.sockets - 1);
  }

  recordReconnectAttempt(): void {
    this.reconnectAttempts += 1;
  }

  recordReconnectSuccess(): void {
    this.reconnectSuccesses += 1;
  }

  recordReconnectFailure(): void {
    this.reconnectFailures += 1;
  }

  recordUnexpectedDisconnect(): void {
    this.unexpectedDisconnects += 1;
  }

  recordCommand(accepted: boolean): void {
    if (accepted) this.commandsAccepted += 1;
    else this.commandsRejected += 1;
  }

  recordInternalError(): void {
    this.internalErrors += 1;
  }

  recordLatency(milliseconds: number): void {
    const sample = Number.isFinite(milliseconds) && milliseconds > 0 ? milliseconds : 0;
    this.latencyTotal += 1;
    const index = LATENCY_BOUNDS_MS.findIndex((bound) => sample <= bound);
    const bucket = index === -1 ? LATENCY_BOUNDS_MS.length : index;
    this.latencyCounts[bucket] = (this.latencyCounts[bucket] ?? 0) + 1;
  }

  snapshot(pool: pg.Pool, presence: PresenceGauges): OperationalSnapshot {
    const memory = process.memoryUsage();
    const max = pool.options.max;
    return {
      processUptimeSeconds: process.uptime(),
      serviceAvailabilityPercent: null,
      processCpuPercentOfOneCore: this.cpuSincePreviousSample(),
      hostCpuPercent: null,
      processMemory: {
        rssBytes: memory.rss,
        heapUsedBytes: memory.heapUsed,
        heapTotalBytes: memory.heapTotal,
        externalBytes: memory.external,
      },
      hostMemoryBytes: null,
      pool: {
        max,
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
        utilization: max > 0 ? pool.totalCount / max : null,
      },
      sockets: this.sockets,
      connectedHumanPlayers: presence.connectedHumanPlayers,
      connectedPendingHumans: presence.connectedPendingHumans,
      activeRooms: presence.activeRooms,
      pausedRooms: presence.pausedRooms,
      waitingLobbies: presence.waitingLobbies,
      finishedRooms: presence.finishedRooms,
      reconnects: {
        attempts: this.reconnectAttempts,
        successes: this.reconnectSuccesses,
        failures: this.reconnectFailures,
      },
      unexpectedDisconnects: this.unexpectedDisconnects,
      commands: { accepted: this.commandsAccepted, rejected: this.commandsRejected },
      internalErrors: this.internalErrors,
      latency: {
        count: this.latencyTotal,
        p50Ms: this.percentile(0.5),
        p95Ms: this.percentile(0.95),
        p99Ms: this.percentile(0.99),
        overflow: this.latencyCounts[LATENCY_BOUNDS_MS.length] ?? 0,
        boundsMs: LATENCY_BOUNDS_MS,
      },
    };
  }

  private percentile(fraction: number): number | null {
    if (this.latencyTotal === 0) return null;
    const target = Math.ceil(fraction * this.latencyTotal);
    let seen = 0;
    for (let index = 0; index < this.latencyCounts.length; index += 1) {
      seen += this.latencyCounts[index] ?? 0;
      if (seen < target) continue;
      return LATENCY_BOUNDS_MS[index] ?? null;
    }
    return null;
  }

  private cpuSincePreviousSample(): number | null {
    const usage = process.cpuUsage();
    const at = process.hrtime.bigint();
    const previous = this.cpuLast;
    this.cpuLast = { usage, at };
    if (previous === null) return null;
    const elapsedMicros = Number(at - previous.at) / 1000;
    if (elapsedMicros <= 0) return null;
    const usedMicros = usage.user - previous.usage.user + (usage.system - previous.usage.system);
    return (usedMicros / elapsedMicros) * 100;
  }
}
