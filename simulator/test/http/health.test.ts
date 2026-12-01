import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cpuMeter, healthRoutes, type WorkerLoad } from '../../src/http/health.ts';
import { tempDir } from '../helpers/files.ts';
import { serve } from '../helpers/server.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('cpuMeter', () => {
  it('reads the share of one core used since the last reading', () => {
    vi.spyOn(process, 'cpuUsage').mockImplementation((before) => (before ? { user: 400_000, system: 100_000 } : { user: 0, system: 0 }));
    let now = 0n;
    vi.spyOn(process.hrtime, 'bigint').mockImplementation(() => now);
    const read = cpuMeter();
    now = 1_000_000_000n;
    expect(read()).toBe(50);
    now = 1_250_000_000n;
    expect(read()).toBe(200);
  });

  it('is nothing when no time has passed', () => {
    vi.spyOn(process.hrtime, 'bigint').mockReturnValue(5n);
    expect(cpuMeter()()).toBe(0);
  });
});

describe('healthRoutes', () => {
  const MB = 1024 * 1024;

  it('says it is alive to anybody', async () => {
    const { base } = await serve(healthRoutes({ role: 'browser', workDir: '/', maxSessions: 2 }, '1.0.0', () => 0));
    const answer = await fetch(`${base}/health`);
    expect(await answer.json()).toEqual({ ok: true });
  });

  it('says what it is using only to the API server', async () => {
    vi.spyOn(process, 'constrainedMemory').mockReturnValue(512 * MB);
    vi.spyOn(process, 'uptime').mockReturnValue(61.4);
    const { base, json } = await serve(healthRoutes({ role: 'browser', workDir: await tempDir(), maxSessions: 3 }, '1.2.3', () => 2));
    expect((await fetch(`${base}/load`)).status).toBe(401);
    const { body } = await json<WorkerLoad>('/load');
    expect(body).toMatchObject({ role: 'browser', version: '1.2.3', uptime_s: 61, memory_limit_mb: 512, active: 2, capacity: 3 });
    expect(body.memory_mb).toBeGreaterThan(0);
    expect(body.disk_free_mb).toBeGreaterThan(0);
    expect(body.cpu_percent).toBeGreaterThanOrEqual(0);
  });

  it('takes one render at a time, whatever the session limit is', async () => {
    const { json } = await serve(healthRoutes({ role: 'render', workDir: '/', maxSessions: 3 }, '1.0.0', () => 1));
    expect((await json<WorkerLoad>('/load')).body).toMatchObject({ role: 'render', active: 1, capacity: 1 });
  });

  it('reads the machine’s memory when the container has no limit, and no disk when its folder is gone', async () => {
    vi.spyOn(process, 'constrainedMemory').mockReturnValue(0);
    vi.spyOn(os, 'totalmem').mockReturnValue(2_048 * MB);
    const { json } = await serve(healthRoutes({ role: 'browser', workDir: path.join(await tempDir(), 'gone'), maxSessions: 1 }, '1.0.0', () => 0));
    expect((await json<WorkerLoad>('/load')).body).toMatchObject({ memory_limit_mb: 2_048, disk_free_mb: 0 });
  });
});
