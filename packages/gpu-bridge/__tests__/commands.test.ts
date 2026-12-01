import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { diagnose, checkLine } from '../src/doctor.js';
import { framesRunId } from '../src/frames.js';
import { loadIdentity, saveIdentity } from '../src/identity.js';
import { Journal } from '../src/journal.js';
import { main, type World } from '../src/main.js';
import { readCall } from '../src/call.js';
import { VERSION } from '../src/version.js';
import { FakeComfy, RUN, workflow } from './fakes/comfy.js';
import { DEVICE, FakeDuncit, QUICK, SECRET, toolCall } from './fakes/duncit.js';
import { until } from './fakes/server.js';

const OTHER = '11111111-2222-4333-8444-555555555555';
const SMI = () => Promise.resolve('NVIDIA GeForce RTX 5060 Ti, 16311, 13806, 610.88\n');

let comfy: FakeComfy;
let duncit: FakeDuncit;
let dir: string;
let stop: AbortController;
let said: string;
let logged: string[];
let input: PassThrough;

beforeEach(async () => {
  comfy = await new FakeComfy().start();
  duncit = await new FakeDuncit().start();
  dir = mkdtempSync(path.join(os.tmpdir(), 'bridge-cli-'));
  stop = new AbortController();
  said = '';
  logged = [];
  input = new PassThrough();
});

afterEach(async () => {
  stop.abort();
  await Promise.all([comfy.stop(), duncit.stop()]);
  rmSync(dir, { recursive: true, force: true });
});

function run(...argv: string[]): Promise<number> {
  const output = new PassThrough();
  output.on('data', (data: Buffer) => {
    said += data.toString('utf8');
  });
  const world: World = {
    argv,
    env: { DUNCIT_BRIDGE_HOME: dir, DUNCIT_COMFY_URL: comfy.url },
    input,
    output,
    log: (message) => {
      logged.push(message);
    },
    stop: stop.signal,
    timings: QUICK,
    smi: SMI,
    freeRamMb: () => 12_000,
  };
  return main(world);
}

const paired = () => saveIdentity(dir, { server: duncit.url, device_id: DEVICE, secret: SECRET, client_id: 'c1', name: 'Studio PC' }, 'linux');

describe('start', () => {
  it('pairs with the code, renders, and ends cleanly when stopped', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    const running = run('start', '--code', 'ABCDEFGHJK', '--server', duncit.url, '--name', 'Studio PC');
    await until('handed over', () => comfy.submits.length === 1);
    expect(loadIdentity(dir)).toMatchObject({ server: duncit.url, device_id: DEVICE, secret: SECRET, name: 'Studio PC' });
    expect(said).toContain('Paired as "Studio PC".');
    expect(said).not.toContain(SECRET);
    expect(logged.join('\n')).not.toContain(SECRET);
    comfy.begin(RUN);
    comfy.finish(RUN);
    await until('completed', () => duncit.completed.length === 1);
    stop.abort();
    await expect(running).resolves.toBe(0);
  });

  it('carries on as the computer it was paired as, with no code', async () => {
    await paired();
    const running = run('start');
    await until('asking for work', () => duncit.syncs.length > 1);
    expect(duncit.paired).toEqual([]);
    await expect(run('start')).resolves.toBe(1);
    expect(said).toContain('The bridge is already running on this computer.');
    stop.abort();
    await expect(running).resolves.toBe(0);
  });

  it('asks for a code when it has none, and says why a code did not work', async () => {
    await expect(run('start')).resolves.toBe(2);
    expect(said).toContain('This computer is not paired.');
    await expect(run('start', '--code', 'NOPE', '--server', duncit.url)).resolves.toBe(1);
    expect(logged).toContain('That code is wrong, used or out of date.');
    expect(loadIdentity(dir)).toBeNull();
  });

  it('forgets a pairing the server removed', async () => {
    await paired();
    duncit.secret = 'b'.repeat(64);
    await expect(run('start')).resolves.toBe(2);
    expect(loadIdentity(dir)).toBeNull();
  });

  it('does not carry a clip of one pairing into the next', async () => {
    const call = readCall(toolCall('old', OTHER));
    if (call) Journal.in(dir).begin(call);
    const running = run('start', '--code', 'ABCDEFGHJK', '--server', duncit.url);
    await until('asking for work', () => duncit.syncs.length > 1);
    expect(Journal.in(dir).entry).toBeNull();
    expect(comfy.submits).toEqual([]);
    stop.abort();
    await running;
  });

  it('refuses a ComfyUI on another computer', async () => {
    await paired();
    await expect(run('start', '--comfy', 'http://10.0.0.5:8188')).resolves.toBe(1);
    expect(logged).toEqual(['ComfyUI must be on this computer (http://127.0.0.1 and a port).']);
  });
});

describe('the small commands', () => {
  it('status says who it is and what it holds', async () => {
    await expect(run('status')).resolves.toBe(2);
    await paired();
    await expect(run('status')).resolves.toBe(0);
    expect(said).toContain('Paired as "Studio PC"');
    expect(said).toContain('No clip in hand.');
    const call = readCall(toolCall('job1', RUN));
    if (!call) throw new Error('no call');
    const journal = Journal.in(dir);
    journal.begin(call);
    journal.rendered({ files: [{ filename: 'x', subfolder: 'duncit', type: 'output' }], fps: 0, renderMs: 1 });
    await run('status');
    expect(said).toContain(`In the middle of clip ${RUN} (rendered, being sent).`);
    expect(duncit.syncs).toEqual([]);
  });

  it('unpair gives the access up on the server and forgets everything here', async () => {
    await paired();
    writeFileSync(path.join(dir, 'journal.json'), '{}');
    await expect(run('unpair')).resolves.toBe(0);
    expect(duncit.unpaired).toBe(1);
    expect(loadIdentity(dir)).toBeNull();
    expect(said).toContain('This computer is no longer paired.');
  });

  it('unpair on a computer the server already removed is simply done', async () => {
    await paired();
    duncit.secret = 'b'.repeat(64);
    await expect(run('unpair')).resolves.toBe(0);
    expect(loadIdentity(dir)).toBeNull();
    expect(said).toContain('This computer is no longer paired.');
  });

  it('unpair with no answer forgets here and says what is left to do', async () => {
    await paired();
    duncit.first = { unpair: [503] };
    await expect(run('unpair')).resolves.toBe(0);
    expect(duncit.unpaired).toBe(0);
    expect(loadIdentity(dir)).toBeNull();
    expect(said).toContain('Remove this computer in Video Generation as well');
  });

  it('help and version answer, and an unknown command is a mistake', async () => {
    await expect(run('--version')).resolves.toBe(0);
    expect(said.trim()).toBe(VERSION);
    await expect(run('--help')).resolves.toBe(0);
    await expect(run()).resolves.toBe(0);
    expect(said).toContain('It calls out to Duncit over HTTPS and opens no port.');
    await expect(run('dance')).resolves.toBe(1);
    await expect(run('start', '--nope')).resolves.toBe(1);
    expect(logged.at(-1)).toContain('--nope');
  });
});

describe('doctor', () => {
  it('is all OK on a computer that is ready', async () => {
    await paired();
    const code = await run('doctor');
    const lines = said.trim().split('\n');
    expect(lines.filter((line) => !line.startsWith('FIX  Memory')).every((line) => line.startsWith('OK'))).toBe(true);
    expect(lines.some((line) => line.includes('Duncit: Paired and ready'))).toBe(true);
    expect([0, 1]).toContain(code);
    expect(duncit.syncs.every((body) => body.busy === true)).toBe(true);
  });

  const report = (change: { hardware?: object; comfy?: object } = {}) => ({
    hardware: { gpu_name: 'RTX', gpu_kind: 'cuda', vram_total_mb: 16_311, vram_free_mb: 1, driver: '', cpu_name: '', cpu_cores: 8, ram_total_mb: 32_000, ram_free_mb: 16_000, os: '', ...change.hardware },
    comfy: { state: 'CONNECTED' as const, url: 'http://127.0.0.1:8188', version: '1', models: ['vae/a'], nodes: ['KSampler'], ...change.comfy },
  });
  const find = async (name: string, change: Parameters<typeof report>[0] = {}, node = '24.0.0') => (await diagnose(report(change), null, node)).find((item) => item.name === name);

  it('says how to fix each thing that is wrong', async () => {
    await expect(find('Node.js', {}, '20.1.0')).resolves.toMatchObject({ ok: false, detail: expect.stringContaining('Install Node.js 22') as string });
    await expect(find('ComfyUI', { comfy: { state: 'NOT_DETECTED' } })).resolves.toMatchObject({ ok: false, detail: expect.stringContaining('Start ComfyUI') as string });
    await expect(find('Graphics card', { hardware: { gpu_kind: 'cpu' } })).resolves.toMatchObject({ ok: false });
    await expect(find('Graphics card', { hardware: { vram_total_mb: 4096 } })).resolves.toMatchObject({ ok: false, detail: expect.stringContaining('8 GB or more') as string });
    await expect(find('Graphics card', { hardware: { gpu_name: '', vram_total_mb: 0 }, comfy: { state: 'NOT_DETECTED' } })).resolves.toMatchObject({ ok: false, detail: expect.stringContaining('none found') as string });
    await expect(find('Memory', { hardware: { ram_free_mb: 900 } })).resolves.toMatchObject({ ok: false, detail: expect.stringContaining('Close other programs') as string });
    await expect(find('Models', { comfy: { models: undefined, nodes: undefined } })).resolves.toMatchObject({ ok: false, detail: expect.stringContaining('No model files') as string });
    await expect(find('Models')).resolves.toMatchObject({ ok: true, detail: expect.stringContaining('nodes not installed: ') as string });
    await expect(find('Duncit')).resolves.toMatchObject({ ok: false, detail: expect.stringContaining('Not paired') as string });
  });

  it('tells a removed computer, a locked one and no connection apart', async () => {
    await paired();
    duncit.reasons = ['LOW_VRAM'];
    await expect(run('doctor')).resolves.toBe(1);
    expect(said).toContain('FIX  Duncit: Paired, not ready: LOW_VRAM');
    duncit.secret = 'b'.repeat(64);
    await run('doctor');
    expect(said).toContain('This computer was removed. Pair it again');
    await duncit.stop();
    await run('doctor');
    expect(said).toContain('Check this computer’s internet connection');
    expect(checkLine({ ok: true, name: 'A', detail: 'b' })).toBe('OK   A: b');
  });
});

describe('mcp', () => {
  type Message = { id?: unknown; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { code: number; message: string } };
  const messages = (): Message[] => said.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Message);
  const answer = (id: unknown): Message | undefined => messages().find((item) => item.id === id);
  const send = (message: object | string) => input.write(`${typeof message === 'string' ? message : JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
  const call = (id: number, name: string, args: object, meta?: object) => send({ id, method: 'tools/call', params: { name, arguments: args, ...(meta ? { _meta: meta } : {}) } });
  const textOf = (id: unknown): string => ((answer(id)?.result?.content as { text: string }[] | undefined)?.[0]?.text ?? '');

  it('speaks MCP: initialize, ping, the tools, and nothing but JSON lines', async () => {
    const running = run('mcp');
    send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
    send({ method: 'notifications/initialized' });
    send({ id: 2, method: 'ping' });
    send({ id: 3, method: 'tools/list' });
    send({ id: 4, method: 'resources/list' });
    send({ id: 5, method: 'initialize', params: { protocolVersion: '1999-01-01' } });
    send('this is not json');
    send('');
    await until('all answered', () => messages().length === 6);
    expect(answer(1)?.result).toMatchObject({ protocolVersion: '2025-03-26', serverInfo: { name: 'duncit-gpu-bridge', version: VERSION } });
    expect(answer(5)?.result).toMatchObject({ protocolVersion: '2025-06-18' });
    expect(answer(2)?.result).toEqual({});
    expect((answer(3)?.result?.tools as { name: string }[]).map((tool) => tool.name)).toEqual(['comfy_status', 'comfy_run_workflow', 'comfy_cancel_run']);
    expect(answer(4)?.error).toMatchObject({ code: -32_601 });
    expect(answer(null)?.error).toMatchObject({ code: -32_700 });
    input.end();
    await expect(running).resolves.toBe(0);
  });

  it('renders a clip through the same handler, with its progress, and answers where it is', async () => {
    const running = run('mcp');
    call(1, 'comfy_run_workflow', { run_id: RUN, workflow: workflow() }, { progressToken: 'p1' });
    await until('handed over', () => comfy.submits.length === 1);
    comfy.begin(RUN);
    await until('the socket', () => comfy.sockets.length === 1);
    comfy.say('progress', { node: 'sampler', value: 6, max: 30, prompt_id: RUN });
    await until('told', () => messages().some((item) => item.params?.progress === 6));
    comfy.finish(RUN);
    await until('answered', () => answer(1) !== undefined);
    expect(JSON.parse(textOf(1))).toEqual({ run_id: RUN, filename: `${RUN}_00001_.mp4`, subfolder: 'duncit', type: 'output', render_ms: 4200 });
    expect(messages().find((item) => item.params?.progress === 6)?.params).toEqual({ progressToken: 'p1', progress: 6, total: 30, message: 'SAMPLING' });
    expect(duncit.syncs).toEqual([]);
    input.end();
    await running;
  });

  it('refuses a node and an escape exactly as a portal job is refused', async () => {
    const running = run('mcp');
    call(1, 'comfy_run_workflow', { run_id: RUN, workflow: { ...workflow(), x: { class_type: 'LoadImage', inputs: {} } } });
    call(2, 'comfy_run_workflow', { run_id: RUN, workflow: workflow(OTHER) });
    await until('answered', () => Boolean(answer(1) && answer(2)));
    expect(answer(1)?.result?.isError).toBe(true);
    expect(textOf(1)).toBe('REFUSED_WORKFLOW: This computer does not run the node "LoadImage".');
    expect(textOf(2)).toBe(`REFUSED_WORKFLOW: Node save writes outside duncit/${RUN}.`);
    expect(comfy.submits).toEqual([]);
    input.end();
    await running;
  });

  it('answers what this computer is, and a failure in words', async () => {
    const running = run('mcp');
    call(1, 'comfy_status', {});
    call(2, 'comfy_run_workflow', { run_id: RUN, workflow: workflow() });
    call(3, 'no_such_tool', {});
    await until('handed over', () => comfy.submits.length === 1);
    comfy.fail(RUN, { exception_type: 'torch.OutOfMemoryError', exception_message: 'x' });
    await until('answered', () => Boolean(answer(1) && answer(2) && answer(3)));
    expect(JSON.parse(textOf(1))).toMatchObject({ hardware: { gpu_kind: 'cuda' }, comfy: { state: 'CONNECTED' } });
    expect(textOf(2)).toBe('OUT_OF_MEMORY: The graphics card ran out of memory.');
    expect(answer(3)?.error).toMatchObject({ code: -32_602 });
    input.end();
    await running;
  });

  it('stops one run when the chat cancels it, by tool or by notification', async () => {
    const running = run('mcp');
    call(1, 'comfy_run_workflow', { run_id: RUN, workflow: workflow() });
    await until('handed over', () => comfy.submits.length === 1);
    comfy.begin(RUN);
    send({ method: 'notifications/cancelled', params: { requestId: 1 } });
    await until('stopped', () => answer(1) !== undefined);
    expect(textOf(1)).toBe('CANCELLED: The run was stopped.');
    expect(comfy.interrupts).toEqual([RUN, framesRunId(RUN)]);
    call(2, 'comfy_cancel_run', { run_id: OTHER });
    call(3, 'comfy_cancel_run', { run_id: 'x' });
    await until('answered', () => Boolean(answer(2) && answer(3)));
    expect(JSON.parse(textOf(2))).toEqual({ run_id: OTHER, stopped: true });
    expect(textOf(3)).toBe('The run id is not a UUID.');
    await comfy.stop();
    call(4, 'comfy_cancel_run', { run_id: OTHER });
    await until('answered', () => answer(4) !== undefined);
    expect(textOf(4)).toBe('ComfyUI is not running');
    input.end();
    await running;
  });

  it('stops what it was rendering when the chat client goes away', async () => {
    const running = run('mcp');
    call(1, 'comfy_run_workflow', { run_id: RUN, workflow: workflow() });
    await until('handed over', () => comfy.submits.length === 1);
    comfy.begin(RUN);
    input.end();
    await expect(running).resolves.toBe(0);
    expect(comfy.interrupts).toEqual([RUN, framesRunId(RUN)]);
  });
});
