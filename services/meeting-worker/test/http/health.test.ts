import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SOURCES, cpuMeter, healthRoutes, type LoadSources } from '../../src/http/health.ts';
import { tempDir } from '../helpers/meet.ts';
import { serve } from '../helpers/server.ts';

async function cgroup(files: Record<string, string>): Promise<string> {
  const dir = path.join(await tempDir(), 'cgroup');
  await mkdir(dir);
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(dir, name), content);
  return dir;
}

function sources(cgroupDir: string, workDir: string, clock = { now: 0 }): LoadSources {
  return { ...DEFAULT_SOURCES, cgroupDir, workDir, now: () => clock.now, totalMemory: () => 8_000, cores: () => 4 };
}

describe('GET /health', () => {
  it('answers anybody', async () => {
    const { base } = await serve(healthRoutes(sources('/none', '/none'), () => ({ active: 0, max: 1 })));
    expect(await (await fetch(`${base}/health`)).json()).toEqual({ ok: true });
  });
});

describe('GET /load', () => {
  it('reports the slots, memory against the cgroup limit, CPU since the last reading and free disk', async () => {
    const clock = { now: 1_000 };
    const workDir = await tempDir();
    const dir = await cgroup({ 'memory.current': '1073741824\n', 'memory.max': '4294967296\n', 'cpu.stat': 'usage_usec 1000000\nuser_usec 1\n', 'cpu.max': '200000 100000\n' });
    const { json } = await serve(healthRoutes(sources(dir, workDir, clock), () => ({ active: 1, max: 2 })));
    const first = await json<Record<string, unknown>>('/load');
    expect(first.body).toMatchObject({ active: 1, max: 2, memory_percent: 25, cpu_percent: null });
    expect(first.body.disk_free_gb).toEqual(expect.any(Number));

    clock.now += 1_000;
    await writeFile(path.join(dir, 'cpu.stat'), 'usage_usec 2000000\n');
    // One second of CPU in one second, on a two-core quota.
    expect((await json<Record<string, unknown>>('/load')).body.cpu_percent).toBe(50);
  });

  it('is null for what it cannot read', async () => {
    const { json } = await serve(healthRoutes(sources('/nonexistent/cgroup', '/nonexistent/work'), () => ({ active: 0, max: 1 })));
    expect((await json('/load')).body).toEqual({ active: 0, max: 1, cpu_percent: null, memory_percent: null, disk_free_gb: null });
  });

  it('measures memory against the machine when the cgroup has no limit, and refuses nonsense', async () => {
    const workDir = await tempDir();
    const unlimited = await cgroup({ 'memory.current': '2000', 'memory.max': 'max' });
    const { json } = await serve(healthRoutes(sources(unlimited, workDir), () => ({ active: 0, max: 1 })));
    expect((await json<Record<string, unknown>>('/load')).body.memory_percent).toBe(25);
    const broken = await cgroup({ 'memory.current': 'lots', 'memory.max': '0' });
    const other = await serve(healthRoutes(sources(broken, workDir), () => ({ active: 0, max: 1 })));
    expect((await other.json<Record<string, unknown>>('/load')).body.memory_percent).toBeNull();
  });
});

describe('cpuMeter', () => {
  it('uses the machine’s cores without a quota, and is null when time did not move', async () => {
    const clock = { now: 0 };
    const dir = await cgroup({ 'cpu.stat': 'usage_usec 0\n', 'cpu.max': 'max 100000\n' });
    const meter = cpuMeter(sources(dir, dir, clock));
    expect(await meter()).toBeNull();
    expect(await meter()).toBeNull();
    clock.now = 500;
    await writeFile(path.join(dir, 'cpu.stat'), 'usage_usec 1000000\n');
    // One second of CPU in half a second, on four cores.
    expect(await meter()).toBe(50);
  });

  it('uses the machine’s cores when cpu.max cannot be read', async () => {
    const clock = { now: 0 };
    const dir = await cgroup({ 'cpu.stat': 'usage_usec 0\n' });
    const meter = cpuMeter(sources(dir, dir, clock));
    await meter();
    clock.now = 1_000;
    await writeFile(path.join(dir, 'cpu.stat'), 'usage_usec 400000\n');
    expect(await meter()).toBe(10);
  });

  it('is null when cpu.stat has no usage line', async () => {
    const dir = await cgroup({ 'cpu.stat': 'nr_periods 0\n' });
    expect(await cpuMeter(sources(dir, dir))()).toBeNull();
  });
});

describe('DEFAULT_SOURCES', () => {
  it('reads the container’s own cgroup and the machine', async () => {
    expect(DEFAULT_SOURCES.cgroupDir).toBe('/sys/fs/cgroup');
    expect(DEFAULT_SOURCES.now()).toBeGreaterThan(0);
    expect(DEFAULT_SOURCES.totalMemory()).toBeGreaterThan(0);
    expect(DEFAULT_SOURCES.cores()).toBeGreaterThan(0);
    const dir = await cgroup({ 'memory.max': '42\n' });
    expect(await DEFAULT_SOURCES.read(path.join(dir, 'memory.max'))).toBe('42\n');
  });
});
