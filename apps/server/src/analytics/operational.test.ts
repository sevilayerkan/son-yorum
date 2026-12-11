import { describe, expect, it } from 'vitest';
import { LATENCY_BOUNDS_MS, OperationalMetrics, isUnexpectedDisconnect } from './operational.js';

describe('operational metrics', () => {
  it('keeps a fixed histogram and does not treat a client close as unexpected', () => {
    const metrics = new OperationalMetrics();
    expect(isUnexpectedDisconnect('transport close')).toBe(true);
    expect(isUnexpectedDisconnect('ping timeout')).toBe(true);
    expect(isUnexpectedDisconnect('client namespace disconnect')).toBe(false);
    expect(isUnexpectedDisconnect('server shutting down')).toBe(false);

    for (let i = 0; i < 1000; i += 1) metrics.recordLatency(i);
    metrics.recordLatency(50_000);
    const presence = {
      connectedHumanPlayers: 2,
      connectedPendingHumans: 1,
      activeRooms: 1,
      pausedRooms: 0,
      waitingLobbies: 3,
      finishedRooms: 0,
    };
    const pool = { options: { max: 10 }, totalCount: 2, idleCount: 1, waitingCount: 0 };
    const first = metrics.snapshot(pool as never, presence);
    expect(first.latency.boundsMs).toEqual(LATENCY_BOUNDS_MS);
    expect(first.latency.boundsMs).toHaveLength(LATENCY_BOUNDS_MS.length);
    expect(first.latency.count).toBe(1001);
    expect(first.latency.overflow).toBe(1);
    expect(first.latency.p50Ms).not.toBeNull();
    expect(first.latency.p99Ms).not.toBeNull();
    expect(first.processCpuPercentOfOneCore).toBeNull();
    expect(first.serviceAvailabilityPercent).toBeNull();
    expect(first.hostCpuPercent).toBeNull();
    expect(first.hostMemoryBytes).toBeNull();
    expect(first.processUptimeSeconds).toBeGreaterThan(0);
    expect(first.processMemory.rssBytes).toBeGreaterThan(0);
    expect(first.pool.utilization).toBe(0.2);
    expect(first.connectedHumanPlayers).toBe(2);
    expect(first.sockets).toBe(0);

    const second = metrics.snapshot(pool as never, presence);
    expect(second.processCpuPercentOfOneCore).toEqual(expect.any(Number));
  });
});
