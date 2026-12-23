import { access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { SessionManager, freeBytesOf, type ManagerOptions } from '../../src/sessions/manager.ts';
import { FakeMeetPage, SPEC, WAITING, PRE_JOIN, harness, sequence, tempDir, type Harness } from '../helpers/meet.ts';

const MB = 1024 * 1024;

/** Sessions that wait in the waiting room until they are asked to leave. */
function waitingWorld(): Harness {
  const world = harness([new FakeMeetPage(sequence(PRE_JOIN, WAITING))]);
  world.deps.sleep = (_ms, signal) =>
    new Promise((resolve) => {
      if (signal.aborted) resolve();
      signal.addEventListener('abort', () => resolve());
    });
  return world;
}

async function manager(over: Partial<ManagerOptions> = {}): Promise<{ manager: SessionManager; world: Harness; workDir: string }> {
  const world = over.deps ? harness([]) : waitingWorld();
  const workDir = await tempDir();
  const made = new SessionManager({ maxSessions: 1, workDir, minFreeMb: 100, ttlMs: 60_000, deps: world.deps, freeBytes: async () => 500 * MB, ...over });
  return { manager: made, world, workDir };
}

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

describe('SessionManager.create', () => {
  it('starts a session in its own folder', async () => {
    const { manager: sessions, workDir } = await manager();
    const session = await sessions.create(SPEC);
    expect(session.dir).toBe(path.join(workDir, 'sessions', SPEC.id));
    expect(await exists(session.dir)).toBe(true);
    await vi.waitFor(() => expect(session.state).toBe('JOINING'));
    expect(sessions.get(SPEC.id)).toBe(session);
    expect([sessions.active, sessions.max]).toEqual([1, 1]);
    await sessions.shutdown();
  });

  it('refuses a second session with the same id', async () => {
    const { manager: sessions } = await manager({ maxSessions: 2 });
    await sessions.create(SPEC);
    await expect(sessions.create(SPEC)).rejects.toMatchObject({ code: 'DUPLICATE', status: 409 });
    await sessions.shutdown();
  });

  it('refuses a session beyond its slots, and counts only sessions still running', async () => {
    const { manager: sessions } = await manager();
    await sessions.create(SPEC);
    await expect(sessions.create({ ...SPEC, id: 'sess_002' })).rejects.toMatchObject({ code: 'AT_CAPACITY', status: 429 });
    await sessions.leave(SPEC.id);
    expect(sessions.active).toBe(0);
    await sessions.create({ ...SPEC, id: 'sess_002' });
    await sessions.shutdown();
  });

  it('refuses to record when the disk is nearly full', async () => {
    const { manager: sessions } = await manager({ freeBytes: async () => 99 * MB });
    await expect(sessions.create(SPEC)).rejects.toMatchObject({ code: 'DISK_FULL', status: 507 });
    expect(sessions.active).toBe(0);
  });

  it('measures the real disk when not told otherwise', async () => {
    const { manager: sessions, workDir } = await manager({ freeBytes: undefined, minFreeMb: 0 });
    expect(await freeBytesOf(workDir)).toBeGreaterThan(0);
    await sessions.create(SPEC);
    await sessions.shutdown();
  });

  it('drops the session again when its folder cannot be made', async () => {
    const { manager: sessions, workDir } = await manager();
    await writeFile(path.join(workDir, 'sessions'), 'a file where the folder should be');
    await expect(sessions.create(SPEC)).rejects.toThrow();
    expect(() => sessions.get(SPEC.id)).toThrow('Session not found');
  });
});

describe('leaving and removing', () => {
  it('leaves a session and keeps it for its segments', async () => {
    const { manager: sessions } = await manager();
    await sessions.create(SPEC);
    const session = await sessions.leave(SPEC.id);
    expect(session.state).toBe('LEFT');
    expect(sessions.get(SPEC.id)).toBe(session);
  });

  it('removes a session with every file it recorded', async () => {
    const { manager: sessions } = await manager();
    const session = await sessions.create(SPEC);
    await writeFile(path.join(session.dir, 'seg0000.wav'), 'audio');
    await sessions.remove(SPEC.id);
    expect(session.state).toBe('LEFT');
    expect(await exists(session.dir)).toBe(false);
    expect(() => sessions.get(SPEC.id)).toThrow(expect.objectContaining({ code: 'NOT_FOUND', status: 404 }));
  });

  it('answers 404 for a session it does not have', async () => {
    const { manager: sessions } = await manager();
    await expect(sessions.leave('missing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(sessions.remove('missing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('the janitor', () => {
  it('removes sessions that ended longer ago than the TTL, and nothing else', async () => {
    const { manager: sessions, world } = await manager({ maxSessions: 3 });
    const old = await sessions.create(SPEC);
    await sessions.leave(SPEC.id);
    world.clock.now += 30_000;
    const recent = await sessions.create({ ...SPEC, id: 'sess_002' });
    await sessions.leave('sess_002');
    const running = await sessions.create({ ...SPEC, id: 'sess_003' });

    await sessions.sweep(Number(old.endedAt) + 60_001);
    expect(() => sessions.get(SPEC.id)).toThrow();
    expect(await exists(old.dir)).toBe(false);
    expect(sessions.get('sess_002')).toBe(recent);
    expect(sessions.get('sess_003')).toBe(running);

    world.clock.now += 10 * 60_000;
    await sessions.sweep();
    expect(() => sessions.get('sess_002')).toThrow();
    expect(sessions.get('sess_003')).toBe(running);
    await sessions.shutdown();
    expect(running.state).toBe('LEFT');
  });
});
