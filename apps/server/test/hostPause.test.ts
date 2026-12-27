import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeAll, roomWithPlayers, startTestServer, sync, type TestServer } from './harness.js';

let ctx: TestServer;

beforeAll(async () => {
  ctx = await startTestServer();
});

afterAll(async () => {
  await ctx.server.close();
  await ctx.pool.end();
});

describe('host pause', () => {
  it('stops play for everyone, keeps the timer, and resumes', async () => {
    const clients = await roomWithPlayers(ctx.url, 3);
    const [owner, second, third] = clients;
    if (!owner || !second || !third) throw new Error('setup');
    await owner.must('room:updateSettings', {
      timers: { normalTurnMs: 10_000, reactionMs: null, evaluationMs: null },
    });
    await sync(clients, await owner.must('game:start', {}));
    const deadline = owner.publicState?.deadlineAt ?? 0;
    const remaining = deadline - (Date.now() + ctx.clock.offset);

    expect(await second.send('room:pause', { paused: true })).toMatchObject({
      ok: false,
      errorCode: 'NOT_OWNER',
    });

    const commandId = randomUUID();
    const expectedVersion = owner.room?.version ?? 0;
    const first = await owner.send('room:pause', { paused: true }, { commandId, expectedVersion });
    const again = await owner.send('room:pause', { paused: true }, { commandId, expectedVersion });
    expect(first).toMatchObject({ ok: true });
    expect(again).toEqual(first);
    for (const client of clients) {
      await client.until(() => client.room?.hostPaused === true);
      expect(client.room?.paused).toBe(true);
    }

    const turnId = owner.publicState?.currentPlayerId;
    const actor = clients.find((client) => client.id === turnId);
    if (!actor) throw new Error('setup');
    const versionWhilePaused = owner.room?.version;
    expect(await actor.send('game:draw', {})).toMatchObject({
      ok: false,
      errorCode: 'GAME_PAUSED',
    });
    expect(owner.room?.version).toBe(versionWhilePaused);

    // Longer than the turn timer: a stopped game must not time out.
    ctx.clock.offset += 15_000;
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(owner.publicState?.currentPlayerId).toBe(turnId);

    await sync(clients, await owner.must('room:pause', { paused: false }));
    for (const client of clients) {
      await client.until(() => client.room?.hostPaused === false);
      expect(client.room?.paused).toBe(false);
    }
    const resumedRemaining = (owner.publicState?.deadlineAt ?? 0) - (Date.now() + ctx.clock.offset);
    expect(Math.abs(resumedRemaining - remaining)).toBeLessThan(600);
    expect(await actor.send('game:draw', {})).toMatchObject({ ok: true });
    closeAll(clients);
  });

  it('refuses a pause in the lobby', async () => {
    const clients = await roomWithPlayers(ctx.url, 2);
    const [owner] = clients;
    if (!owner) throw new Error('setup');
    expect(await owner.send('room:pause', { paused: true })).toMatchObject({
      ok: false,
      errorCode: 'GAME_NOT_RUNNING',
    });
    expect(owner.room?.hostPaused).toBe(false);
    closeAll(clients);
  });
});
