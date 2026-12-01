import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RefusedWorkflow } from '../src/allowlist.js';
import { Stopped } from '../src/backoff.js';
import { readRequest } from '../src/call.js';
import { Comfy } from '../src/comfy.js';
import { FrameSaver, type Encoder } from '../src/frames.js';
import { Journal } from '../src/journal.js';
import type { Progress } from '../src/progress.js';
import { RunFailed, runWorkflow, type RunContext } from '../src/run.js';
import { FakeComfy, RUN, jpeg, previewMessage, workflow } from './fakes/comfy.js';
import { QUICK } from './fakes/duncit.js';
import { until } from './fakes/server.js';

const OTHER = '11111111-2222-4333-8444-555555555555';
const request = (graph: unknown = workflow()) => readRequest({ run_id: RUN, workflow: graph, output_node: 'save', sampler_node: 'sampler', min_free_ram_mb: 4000 });

let comfy: FakeComfy;
let dir: string;
let seen: Progress[];
let stop: AbortController;
const encoder: Encoder = { available: () => Promise.resolve(false), encode: () => Promise.reject(new Error('not asked for')) };

beforeEach(async () => {
  comfy = await new FakeComfy().start();
  dir = mkdtempSync(path.join(os.tmpdir(), 'bridge-run-'));
  seen = [];
  stop = new AbortController();
});

afterEach(async () => {
  stop.abort();
  await comfy.stop();
  rmSync(dir, { recursive: true, force: true });
});

function context(change: Partial<RunContext> = {}): RunContext {
  const journal = Journal.in(dir);
  journal.begin({ id: 'job1', request: request() });
  return {
    comfy: () => Promise.resolve(new Comfy(comfy.url)),
    clientId: 'bridge-client',
    journal,
    frames: new FrameSaver(encoder),
    onProgress: (progress) => seen.push(progress),
    signal: stop.signal,
    freeRamMb: () => 12_000,
    timings: QUICK,
    log: () => undefined,
    ...change,
  };
}

const failure = async (work: Promise<unknown>): Promise<RunFailed> => {
  const error = await work.then(
    () => null,
    (reason: unknown) => reason
  );
  expect(error).toBeInstanceOf(RunFailed);
  return error as RunFailed;
};

const phases = (): string[] => seen.map((item) => item.phase).filter((phase, index, all) => phase !== all[index - 1]);

describe('rendering a clip', () => {
  it('hands it over under its own id, follows it, and answers the file and how long it took', async () => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    expect(comfy.submits[0]).toMatchObject({ id: RUN, graph: workflow(), extra: { preview_method: 'latent2rgb', client_id: 'bridge-client' } });
    comfy.begin(RUN);
    await until('the socket', () => comfy.sockets.length === 1);
    expect(comfy.clientIds).toEqual(['bridge-client']);
    comfy.say('executing', { node: 'model', prompt_id: RUN });
    comfy.say('executing', { node: 'sampler', prompt_id: RUN });
    comfy.say('progress', { node: 'sampler', value: 3, max: 30, prompt_id: RUN });
    comfy.sockets[0]?.binary(previewMessage(jpeg()));
    comfy.say('executing', { node: 'decode', prompt_id: RUN });
    comfy.say('executing', { node: 'save', prompt_id: RUN });
    await until('saving', () => seen.at(-1)?.phase === 'SAVING');
    comfy.finish(RUN, undefined, 4200);
    await expect(work).resolves.toEqual({ files: [{ filename: `${RUN}_00001_.mp4`, subfolder: 'duncit', type: 'output' }], fps: 0, renderMs: 4200 });
    expect(phases()).toEqual(['QUEUED', 'LOADING', 'SAMPLING', 'DECODING', 'SAVING']);
    expect(seen.find((item) => item.step === 3)).toMatchObject({ phase: 'SAMPLING', steps: 30 });
    expect(seen.at(-1)?.preview).toEqual(jpeg());
    await until('the socket closed', () => comfy.sockets.length === 0);
  });

  it('says how many prompts are ahead of it, other people’s included', async () => {
    comfy.pending = [{ number: 0.5, id: OTHER, graph: {}, extra: {} }];
    comfy.running = [{ number: 0.1, id: '22222222-2222-4333-8444-555555555555', graph: {}, extra: {} }];
    const work = runWorkflow(request(), context()).catch(() => null);
    await until('its place', () => seen.at(-1)?.queue_position === 2);
    expect(seen.at(-1)?.phase).toBe('QUEUED');
    stop.abort();
    await work;
  });

  it('ignores what the socket says about another run, and what it cannot read', async () => {
    const work = runWorkflow(request(), context()).catch(() => null);
    await until('the socket', () => comfy.sockets.length === 1);
    comfy.say('progress', { node: 'sampler', value: 9, max: 30, prompt_id: OTHER });
    comfy.sockets[0]?.text('not json');
    comfy.sockets[0]?.binary(previewMessage(jpeg(), 'metadata', OTHER));
    comfy.say('progress_state', { prompt_id: RUN, nodes: { sampler: { state: 'running', value: 5, max: 30 }, vae: { state: 'finished', value: 1, max: 1 } } });
    await until('its own', () => seen.at(-1)?.step === 5);
    expect(seen.some((item) => item.step === 9)).toBe(false);
    expect(seen.every((item) => item.preview === null)).toBe(true);
    stop.abort();
    await work;
  });

  it('goes on without the socket, and listens again when it can', async () => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    await until('the socket', () => comfy.sockets.length === 1);
    comfy.begin(RUN);
    comfy.dropSockets();
    await until('listening again', () => comfy.sockets.length === 1);
    comfy.say('progress', { node: 'sampler', value: 12, max: 30, prompt_id: RUN });
    await until('steps again', () => seen.at(-1)?.step === 12);
    comfy.dropSockets();
    comfy.finish(RUN);
    await expect(work).resolves.toMatchObject({ files: [{ subfolder: 'duncit' }], fps: 0 });
  });
});

/** How often the queue was asked, so a test can wait out several looks. */
const looks = (): number => comfy.asked.filter((line) => line === 'GET /queue').length;
async function severalLooks(): Promise<void> {
  const from = looks();
  await until('several looks', () => looks() >= from + 6);
}

describe('never rendering twice', () => {
  it('leaves a run alone for as long as it is waiting, and for as long as it is rendering', async () => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    await severalLooks();
    expect(comfy.submits).toHaveLength(1);
    comfy.begin(RUN);
    await severalLooks();
    expect(comfy.submits).toHaveLength(1);
    comfy.finish(RUN);
    await work;
  });

  it('does not hand it over again because one look missed it', async () => {
    const log: string[] = [];
    const work = runWorkflow(request(), context({ timings: { ...QUICK, pollMs: 60 }, log: (line) => log.push(line) }));
    await until('handed over', () => comfy.submits.length === 1);
    const kept = comfy.pending;
    comfy.pending = [];
    const from = looks();
    await until('one look that missed it', () => comfy.asked.filter((line) => line === `GET /history/${RUN}`).length > 1 && looks() > from);
    comfy.pending = kept;
    await severalLooks();
    expect(comfy.submits).toHaveLength(1);
    comfy.begin(RUN);
    comfy.finish(RUN);
    await work;
  });

  it('finds a run that is already queued, rendering or finished instead of handing it over', async () => {
    const first = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    const second = runWorkflow(request(), context());
    comfy.begin(RUN);
    comfy.finish(RUN);
    await Promise.all([first, second]);
    await runWorkflow(request(), context());
    expect(comfy.submits).toHaveLength(1);
  });

  it('carries on with a run after this program was killed in the middle of it', async () => {
    const killed = runWorkflow(request(), context()).catch(() => null);
    await until('handed over', () => comfy.submits.length === 1);
    comfy.begin(RUN);
    stop.abort();
    await killed;
    expect(comfy.interrupts).toEqual([]);
    const again = Journal.in(dir);
    expect(again.entry).toMatchObject({ submits: 1, files: [], held: true });
    stop = new AbortController();
    const resumed = runWorkflow(request(), context({ journal: again, signal: stop.signal }));
    comfy.finish(RUN);
    await resumed;
    expect(comfy.submits).toHaveLength(1);
    expect(Journal.in(dir).entry?.files[0]?.filename).toBe(`${RUN}_00001_.mp4`);
  });

  it('does not hand it over again when only the answer was lost', async () => {
    comfy.loseNextAnswer = true;
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    comfy.begin(RUN);
    comfy.finish(RUN);
    await work;
    expect(comfy.submits).toHaveLength(1);
  });

  it('hands it over again when ComfyUI restarted and lost it', async () => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    comfy.begin(RUN);
    await comfy.restart();
    await until('handed over again', () => comfy.submits.length === 2);
    comfy.begin(RUN);
    comfy.finish(RUN);
    await work;
    expect(Journal.in(dir).entry?.submits).toBe(2);
  });

  it('stops handing it over to a ComfyUI that keeps losing it', async () => {
    const work = runWorkflow(request(), context());
    const lost = setInterval(() => {
      comfy.pending = [];
    }, 5);
    const error = await failure(work);
    clearInterval(lost);
    expect(error.code).toBe('COMFY_RESTARTED');
    expect(comfy.submits).toHaveLength(3);
  });
});

describe('a clip that cannot be rendered', () => {
  it('gives the card its memory back when it ran out, and says so', async () => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    comfy.fail(RUN, { exception_type: 'torch.OutOfMemoryError', exception_message: 'Allocation on device 0 would exceed', node_type: 'KSampler' });
    expect(await failure(work)).toMatchObject({ code: 'OUT_OF_MEMORY', message: 'The graphics card ran out of memory.' });
    expect(comfy.frees).toEqual([{ unload_models: true, free_memory: true }]);
  });

  it('says which node stopped and why', async () => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    comfy.fail(RUN, { exception_type: 'ValueError', exception_message: 'bad shape', node_type: 'VAEDecode' });
    expect(await failure(work)).toMatchObject({ code: 'RENDER_FAILED', message: 'ComfyUI stopped in VAEDecode: ValueError bad shape' });
    expect(comfy.frees).toEqual([]);
  });

  it('says it was stopped when somebody stopped it in ComfyUI', async () => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    comfy.interrupted(RUN);
    expect((await failure(work)).code).toBe('CANCELLED');
  });

  it.each([
    ['another run’s file', { filename: `${OTHER}_00001_.mp4`, subfolder: 'duncit', type: 'output' }],
    ['a file somewhere else', { filename: `${RUN}_00001_.mp4`, subfolder: '', type: 'output' }],
    ['a temporary file', { filename: `${RUN}_00001_.mp4`, subfolder: 'duncit', type: 'temp' }],
  ])('takes nothing but its own saved clip: %s is no clip', async (_name, file) => {
    const work = runWorkflow(request(), context());
    await until('handed over', () => comfy.submits.length === 1);
    comfy.finish(RUN, file);
    expect((await failure(work)).code).toBe('NO_OUTPUT');
  });

  it('is one ComfyUI does not accept, with its own words', async () => {
    comfy.refuse = [{ status: 400, body: { error: { type: 'prompt_outputs_failed_validation', message: 'Prompt outputs failed validation' }, node_errors: { model: {} } } }];
    expect(await failure(runWorkflow(request(), context()))).toMatchObject({
      code: 'INVALID_WORKFLOW',
      message: 'ComfyUI did not accept the workflow: Prompt outputs failed validation (model)',
    });
  });

  it('is never sent to ComfyUI when it is not allowed', async () => {
    const graph = { ...workflow(), evil: { class_type: 'LoadImage', inputs: {} } };
    await expect(runWorkflow(request(graph), context())).rejects.toBeInstanceOf(RefusedWorkflow);
    expect(comfy.asked).toEqual([]);
  });
});

describe('waiting', () => {
  it('waits for memory before handing a clip over, saying so once', async () => {
    let free = 900;
    const log = vi.fn();
    const work = runWorkflow(request(), context({ freeRamMb: () => free, log }));
    await until('waiting', () => seen.filter((item) => item.phase === 'WAITING_MEMORY').length > 3);
    expect(comfy.submits).toHaveLength(0);
    expect(log.mock.calls.filter(([said]) => String(said).startsWith('Waiting for memory'))).toEqual([['Waiting for memory: 900 MB free, 4000 MB needed. Close other programs.']]);
    free = 8000;
    await until('handed over', () => comfy.submits.length === 1);
    comfy.begin(RUN);
    comfy.finish(RUN);
    await work;
  });

  it('waits for a ComfyUI that went away and comes back on another port', async () => {
    let where: FakeComfy | null = null;
    const work = runWorkflow(request(), context({ comfy: () => Promise.resolve(where ? new Comfy(where.url) : null) }));
    await new Promise((resolve) => setTimeout(resolve, 60));
    where = comfy;
    await until('handed over', () => comfy.submits.length === 1);
    const moved = await new FakeComfy().start();
    moved.history = {};
    where = moved;
    await until('listening there', () => moved.sockets.length === 1);
    await until('handed over there', () => moved.submits.length === 1);
    moved.begin(RUN);
    moved.finish(RUN);
    await work;
    await moved.stop();
  });

  it('gives up on one that never comes back', async () => {
    const error = await failure(runWorkflow(request(), context({ comfy: () => Promise.resolve(null), timings: { ...QUICK, comfyGoneMs: 60 } })));
    expect(error.code).toBe('COMFY_UNREACHABLE');
  });

  it('keeps asking one that answers with errors, and gives up on it too', async () => {
    const url = comfy.url;
    await comfy.stop();
    const error = await failure(runWorkflow(request(), context({ comfy: () => Promise.resolve(new Comfy(url)), timings: { ...QUICK, comfyGoneMs: 60 } })));
    expect(error.code).toBe('COMFY_UNREACHABLE');
  });

  it('stops at once when told to', async () => {
    const work = runWorkflow(request(), context({ timings: { ...QUICK, pollMs: 60_000 } }));
    await until('handed over', () => comfy.submits.length === 1);
    stop.abort();
    await expect(work).rejects.toBeInstanceOf(Stopped);
    await expect(runWorkflow(request(), context())).rejects.toBeInstanceOf(Stopped);
  });
});
