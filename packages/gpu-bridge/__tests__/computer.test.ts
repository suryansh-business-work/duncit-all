import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCall } from '../src/call.js';
import { Comfy } from '../src/comfy.js';
import { candidates, comfyUrl, detectComfy } from '../src/detect.js';
import { readJson, stateDir, writeJson } from '../src/files.js';
import { Probe, cleanDeviceName, hardwareOf, parseGpus } from '../src/hardware.js';
import { forgetIdentity, loadIdentity, saveIdentity, serverUrl } from '../src/identity.js';
import { Journal } from '../src/journal.js';
import { lock } from '../src/lock.js';
import { messageOf } from '../src/util.js';
import { FakeComfy, RUN } from './fakes/comfy.js';
import { toolCall } from './fakes/duncit.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'bridge-state-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('where the bridge keeps its state', () => {
  it('is this person’s own folder on each system', () => {
    expect(stateDir({ LOCALAPPDATA: String.raw`C:\Users\a\AppData\Local` }, 'win32', '/home/a')).toBe(path.join(String.raw`C:\Users\a\AppData\Local`, 'DuncitGpuBridge'));
    expect(stateDir({}, 'win32', '/home/a')).toBe(path.join('/home/a', 'AppData', 'Local', 'DuncitGpuBridge'));
    expect(stateDir({}, 'darwin', '/Users/a')).toBe(path.join('/Users/a', 'Library', 'Application Support', 'DuncitGpuBridge'));
    expect(stateDir({}, 'linux', '/home/a')).toBe(path.join('/home/a', '.local', 'state', 'duncit-gpu-bridge'));
    expect(stateDir({ XDG_STATE_HOME: '/state' }, 'linux', '/home/a')).toBe(path.join('/state', 'duncit-gpu-bridge'));
    expect(stateDir({ DUNCIT_BRIDGE_HOME: dir }, 'linux', '/home/a')).toBe(path.resolve(dir));
  });

  it('writes a file whole, leaving no draft behind', () => {
    const file = path.join(dir, 'deep', 'a.json');
    writeJson(file, { a: 1 });
    writeJson(file, { a: 2 });
    expect(readJson(file)).toEqual({ a: 2 });
    expect(readdirSync(path.dirname(file))).toEqual(['a.json']);
  });

  it('keeps the old contents and no draft when the file cannot be replaced', () => {
    const blocked = path.join(dir, 'blocked.json');
    mkdirSync(path.join(blocked, 'in-the-way'), { recursive: true });
    expect(() => writeJson(blocked, { a: 1 })).toThrow();
    expect(readdirSync(dir)).toEqual(['blocked.json']);
  });

  it('reads a missing or broken file as nothing', () => {
    writeFileSync(path.join(dir, 'b.json'), '{"a":');
    expect(readJson(path.join(dir, 'b.json'))).toBeNull();
    expect(readJson(path.join(dir, 'c.json'))).toBeNull();
  });
});

describe('who the bridge is', () => {
  const identity = { server: 'https://server.duncit.com', device_id: 'd1', secret: 's'.repeat(64), client_id: 'c1', name: 'PC' };

  it('is saved, read back and forgotten', async () => {
    expect(loadIdentity(dir)).toBeNull();
    await saveIdentity(dir, identity, 'linux');
    expect(loadIdentity(dir)).toEqual(identity);
    if (process.platform !== 'win32') expect(statSync(path.join(dir, 'identity.json')).mode & 0o077).toBe(0);
    forgetIdentity(dir);
    expect(loadIdentity(dir)).toBeNull();
  });

  it('grants the file to this person before taking what it inherited away', async () => {
    const run = vi.fn().mockResolvedValue(true);
    await saveIdentity(dir, identity, 'win32', run);
    const file = path.join(dir, 'identity.json');
    expect(run.mock.calls).toEqual([
      ['icacls', [file, '/grant:r', `${os.userInfo().username}:F`]],
      ['icacls', [file, '/inheritance:r']],
    ]);
  });

  it('never locks this person out when the grant fails', async () => {
    const run = vi.fn().mockResolvedValue(false);
    await saveIdentity(dir, identity, 'win32', run);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('is still readable after the real lock-down on this computer', async () => {
    await saveIdentity(dir, identity);
    expect(loadIdentity(dir)).toEqual(identity);
  });

  it('is nobody when a part is missing', () => {
    writeJson(path.join(dir, 'identity.json'), { server: identity.server, device_id: 'd1' });
    expect(loadIdentity(dir)).toBeNull();
  });

  it('talks to https, or to a developer’s own computer', () => {
    expect(serverUrl('https://server.duncit.com/')).toBe('https://server.duncit.com');
    expect(serverUrl('http://localhost:2001')).toBe('http://localhost:2001');
    expect(() => serverUrl('http://server.duncit.com')).toThrow('must start with https://');
    expect(() => serverUrl('server')).toThrow('is not a server address');
  });
});

describe('the journal', () => {
  const call = readCall(toolCall('job1', RUN));

  it('survives this program, and forgets when it is done', () => {
    if (!call) throw new Error('no call');
    const journal = Journal.in(dir);
    journal.begin(call);
    journal.submitting();
    journal.rendered({ files: [{ filename: `${RUN}_00001_.mp4`, subfolder: 'duncit', type: 'output' }], fps: 0, renderMs: 900 });
    const again = Journal.in(dir);
    expect(again.entry).toEqual({ call, submits: 1, files: [{ filename: `${RUN}_00001_.mp4`, subfolder: 'duncit', type: 'output' }], fps: 0, render_ms: 900, held: true });
    expect(again.begin(call).files).toHaveLength(1);
    again.release();
    expect(Journal.in(dir).entry?.held).toBe(false);
    again.clear();
    expect(Journal.in(dir).entry).toBeNull();
    expect(existsSync(path.join(dir, 'journal.json'))).toBe(false);
  });

  it('starts afresh for another run, and does nothing with no run in hand', () => {
    if (!call) throw new Error('no call');
    const journal = new Journal();
    journal.submitting();
    journal.rendered({ files: [{ filename: 'x', subfolder: '', type: '' }], fps: 0, renderMs: 1 });
    journal.release();
    expect(journal.entry).toBeNull();
    journal.begin(call);
    journal.submitting();
    expect(journal.begin({ ...call, request: { ...call.request, run_id: '11111111-2222-4333-8444-555555555555' } })).toMatchObject({ submits: 0, files: [] });
    journal.clear();
  });

  it('reads only a tools/call of the one tool as a job', () => {
    expect(call).toMatchObject({ id: 'job1', request: { run_id: RUN, output_node: 'save', sampler_node: 'sampler', min_free_ram_mb: 4000 } });
    const raw = toolCall('job1', RUN);
    expect(readCall({ ...raw, method: 'tools/list' })).toBeNull();
    expect(readCall({ ...raw, id: '' })).toBeNull();
    expect(readCall({ ...raw, params: { name: 'other', arguments: {} } })).toBeNull();
    expect(readCall(null)).toBeNull();
    expect(readCall({ ...raw, params: { name: 'comfy_run_workflow', arguments: { run_id: RUN } } })?.request).toMatchObject({ output_node: 'save', sampler_node: 'sampler', min_free_ram_mb: 4000 });
  });
});

describe('one bridge per computer', () => {
  it('refuses a second, and takes over from one that died', () => {
    const release = lock(dir);
    expect(release).toBeTypeOf('function');
    expect(lock(dir)).toBeNull();
    release?.();
    writeFileSync(path.join(dir, 'bridge.lock'), '2147480000');
    const next = lock(dir);
    expect(next).toBeTypeOf('function');
    next?.();
    writeFileSync(path.join(dir, 'bridge.lock'), 'not a process');
    lock(dir)?.();
    expect(existsSync(path.join(dir, 'bridge.lock'))).toBe(false);
  });
});

describe('finding ComfyUI', () => {
  it('looks only on this computer', () => {
    expect(comfyUrl('http://127.0.0.1:8188/')).toBe('http://127.0.0.1:8188');
    expect(comfyUrl('localhost:9000')).toBe('http://localhost:9000');
    expect(comfyUrl('http://[::1]:8188')).toBe('http://[::1]:8188');
    expect(() => comfyUrl('http://192.168.1.9:8188')).toThrow('must be on this computer');
    expect(() => comfyUrl('https://127.0.0.1:8188')).toThrow('must be on this computer');
    expect(() => comfyUrl('http://127.0.0.1.evil.example')).toThrow('must be on this computer');
    expect(() => comfyUrl('http://')).toThrow('is not an address');
  });

  it('tries the usual ports, or only the one it was given', () => {
    expect(candidates(undefined)).toEqual(['http://127.0.0.1:8188', ...Array.from({ length: 10 }, (_unused, index) => `http://127.0.0.1:${8000 + index}`)]);
    expect(candidates('127.0.0.1:9999')).toEqual(['http://127.0.0.1:9999']);
  });

  it('takes the first that is ComfyUI, and the last good one before the rest', async () => {
    const [first, second] = await Promise.all([new FakeComfy().start(), new FakeComfy().start()]);
    const both = [first.url, second.url];
    await expect(detectComfy(both)).resolves.toBe(first.url);
    await expect(detectComfy(both, second.url)).resolves.toBe(second.url);
    first.asked = [];
    await detectComfy(both, second.url);
    expect(first.asked).toEqual([]);
    await second.stop();
    await expect(detectComfy(both, second.url)).resolves.toBe(first.url);
    await first.stop();
    await expect(detectComfy(both)).resolves.toBeNull();
  });
});

describe('what this computer is', () => {
  const CSV = 'NVIDIA GeForce GT 710, 2048, 1000, 470.1\r\nNVIDIA GeForce RTX 5060 Ti, 16311, 13806, 610.88\n';

  it('reads nvidia-smi, the largest card first, and nothing from nothing', () => {
    expect(parseGpus(CSV).map((gpu) => gpu.name)).toEqual(['NVIDIA GeForce RTX 5060 Ti', 'NVIDIA GeForce GT 710']);
    expect(parseGpus('')).toEqual([]);
    expect(parseGpus('a, b, c, d')).toEqual([{ name: 'a', total: 0, free: 0, driver: 'd' }]);
  });

  it('takes the card ComfyUI renders on, not the largest there is', () => {
    const stats = { devices: [{ name: 'cuda:0 NVIDIA GeForce GT 710 : native', type: 'cuda', vram_total: 2_147_483_648, vram_free: 1_073_741_824 }] };
    expect(hardwareOf(stats, parseGpus(CSV))).toMatchObject({ gpu_name: 'NVIDIA GeForce GT 710', gpu_kind: 'cuda', vram_total_mb: 2048, vram_free_mb: 1024, driver: '470.1' });
  });

  it('keeps ComfyUI’s own name for a card nvidia-smi does not list', () => {
    const stats = { devices: [{ name: 'cuda:0 AMD Radeon RX 9070', type: 'cuda', vram_total: 17_179_869_184 }] };
    expect(hardwareOf(stats, parseGpus(CSV))).toMatchObject({ gpu_name: 'AMD Radeon RX 9070', vram_total_mb: 16_384, driver: '' });
    expect(cleanDeviceName('cpu')).toBe('cpu');
  });

  it('says what it can before ComfyUI runs, but not what kind of device it would use', () => {
    const hardware = hardwareOf(null, parseGpus(CSV));
    expect(hardware).toMatchObject({ gpu_name: 'NVIDIA GeForce RTX 5060 Ti', gpu_kind: '', vram_total_mb: 16_311 });
    expect(hardware.cpu_cores).toBe(os.cpus().length);
    expect(hardware.ram_total_mb).toBeGreaterThan(0);
    expect(hardware.os).toContain(os.release());
  });

  it('asks ComfyUI for its files and nodes only now and then', async () => {
    const comfy = await new FakeComfy().start();
    comfy.nodes = new Set(['KSampler', 'SaveVideo', 'SomebodyElses']);
    let now = 0;
    const probe = new Probe({ addresses: [comfy.url], log: () => undefined, smi: () => Promise.resolve(CSV), now: () => now });
    const first = await probe.measure();
    expect(first.comfy).toMatchObject({ state: 'CONNECTED', url: comfy.url, version: '0.42.1', queue_running: 0, queue_pending: 0, nodes: ['KSampler', 'SaveVideo'] });
    comfy.models = { vae: ['new.safetensors'] };
    await expect(probe.measure()).resolves.toMatchObject({ comfy: { models: first.comfy.models } });
    now = 60_000;
    await expect(probe.measure()).resolves.toMatchObject({ comfy: { models: ['vae/new.safetensors'] } });
    await comfy.stop();
  });

  it('says ComfyUI is not there when it is not, or stops answering half-way', async () => {
    const comfy = await new FakeComfy().start();
    const log = vi.fn();
    const probe = new Probe({ addresses: [comfy.url], log, smi: () => Promise.resolve('') });
    vi.spyOn(Comfy.prototype, 'queueCounts').mockRejectedValueOnce(new Error('gone'));
    await expect(probe.measure()).resolves.toMatchObject({ hardware: { gpu_kind: '' }, comfy: { state: 'NOT_DETECTED', url: comfy.url } });
    expect(log).toHaveBeenCalledWith('ComfyUI stopped answering: gone');
    await comfy.stop();
    await expect(probe.measure()).resolves.toMatchObject({ comfy: { state: 'NOT_DETECTED' } });
  });

  it('measures without nvidia-smi when there is none, or with the real one', async () => {
    const probe = new Probe({ addresses: ['http://127.0.0.1:1'], log: () => undefined });
    const { hardware } = await probe.measure();
    expect(hardware.vram_total_mb).toBeGreaterThanOrEqual(0);
  });
});

describe('an error in one line', () => {
  it('carries its cause', () => {
    expect(messageOf(new Error('a', { cause: new Error('b') }))).toBe('a: b');
    expect(messageOf(new Error('a'))).toBe('a');
    expect(messageOf('plain')).toBe('plain');
  });
});
