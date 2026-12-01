import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runBridge, type BridgeDeps, type Ended } from '../src/bridge.js';
import { DuncitClient } from '../src/client.js';
import { framesRunId } from '../src/frames.js';
import { Probe } from '../src/hardware.js';
import { Journal } from '../src/journal.js';
import { FakeComfy, RUN, jpeg, previewMessage, workflow } from './fakes/comfy.js';
import { DEVICE, FakeDuncit, QUICK, SECRET, toolCall } from './fakes/duncit.js';
import { until } from './fakes/server.js';

const OTHER = '11111111-2222-4333-8444-555555555555';
const SMI = () => Promise.resolve('NVIDIA GeForce RTX 5060 Ti, 16311, 13806, 610.88\n');

let comfy: FakeComfy;
let duncit: FakeDuncit;
let dir: string;
let stop: AbortController;
let said: string[];
let loops: Promise<Ended>[];

beforeEach(async () => {
  comfy = await new FakeComfy().start();
  duncit = await new FakeDuncit().start();
  dir = mkdtempSync(path.join(os.tmpdir(), 'bridge-loop-'));
  stop = new AbortController();
  said = [];
  loops = [];
});

afterEach(async () => {
  stop.abort();
  await Promise.all(loops);
  await Promise.all([comfy.stop(), duncit.stop()]);
  rmSync(dir, { recursive: true, force: true });
});

function start(change: Partial<BridgeDeps> = {}): Promise<Ended> {
  const log = (message: string) => {
    said.push(message);
  };
  const loop = runBridge({
    client: new DuncitClient({ server: duncit.url, device_id: DEVICE, secret: SECRET }, log, QUICK.backoff),
    probe: new Probe({ addresses: [comfy.url], log, smi: SMI }),
    identity: { client_id: 'bridge-client' },
    journal: Journal.in(dir),
    dir,
    stop: stop.signal,
    timings: QUICK,
    log,
    freeRamMb: () => 12_000,
    ...change,
  });
  loops.push(loop);
  return loop;
}

/** Stop this bridge as Ctrl+C does, and be ready to start another. */
async function kill(): Promise<void> {
  stop.abort();
  await Promise.all(loops);
  loops = [];
  stop = new AbortController();
}

const handedOver = (times = 1) => until(`handed over ${times}`, () => comfy.submits.length === times);
function render(runId = RUN): void {
  comfy.begin(runId);
  comfy.finish(runId);
}

describe('a clip from the portal', () => {
  it('is rendered here, sent to the one-time link and completed', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    await until('the socket', () => comfy.sockets.length === 1);
    comfy.say('progress', { node: 'sampler', value: 4, max: 30, prompt_id: RUN });
    comfy.sockets[0]?.binary(previewMessage(jpeg()));
    await until('a frame on the page', () => duncit.progress.some((item) => typeof item.body.preview === 'string'));
    comfy.finish(RUN, undefined, 9000);
    await until('completed', () => duncit.completed.length === 1);
    expect(duncit.completed).toEqual([{ id: 'job1', body: { upload_id: 'u1', render_ms: 9000 } }]);
    expect(duncit.clips.get('u1')?.toString()).toBe('a rendered clip');
    expect(duncit.progress.map((item) => item.body.phase)).toEqual(expect.arrayContaining(['QUEUED', 'SAMPLING', 'UPLOADING']));
    expect(duncit.progress.find((item) => item.body.step === 4)?.body).toMatchObject({ phase: 'SAMPLING', steps: 30, queue_position: 0 });
    expect(Buffer.from(String(duncit.progress.find((item) => item.body.preview)?.body.preview), 'base64')).toEqual(jpeg());
    expect(duncit.failed).toEqual([]);
  });

  it('never sends the secret with the clip, and leaves nothing behind', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('completed', () => duncit.completed.length === 1);
    await until('the journal closed', () => Journal.in(dir).entry === null);
    expect(duncit.uploadHeaders).toHaveLength(1);
    expect(JSON.stringify(duncit.uploadHeaders)).not.toContain(SECRET);
    expect(duncit.uploadHeaders[0]?.authorization).toBeUndefined();
    expect(readdirSync(path.join(dir, 'clips'))).toEqual([]);
  });

  it('is followed by the next one', async () => {
    duncit.waiting = [toolCall('job1', RUN), toolCall('job2', OTHER)];
    start();
    await handedOver(1);
    render(RUN);
    await handedOver(2);
    render(OTHER);
    await until('both', () => duncit.completed.length === 2);
    expect(duncit.completed.map((item) => item.id)).toEqual(['job1', 'job2']);
  });

  it('keeps the server hearing from this computer while it renders', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    await until('heartbeats', () => duncit.syncs.filter((body) => body.busy === true).length >= 3);
    await until('reports that keep the lease', () => duncit.progress.length >= 4);
    const measured = duncit.syncs.at(-1);
    expect(measured).toMatchObject({
      busy: true,
      version: '1.0.0',
      hardware: { gpu_name: 'NVIDIA GeForce RTX 5060 Ti', gpu_kind: 'cuda', vram_total_mb: 16_311, driver: '610.88' },
      comfy: { state: 'CONNECTED', version: '0.42.1', queue_running: 1 },
    });
    expect((measured?.comfy as { models: string[] }).models).toEqual(['diffusion_models/wan2.2_ti2v_5B_fp16.safetensors', 'vae/sub/wan2.2_vae.safetensors']);
    comfy.finish(RUN);
    await until('completed', () => duncit.completed.length === 1);
  });

  it('is refused without reaching ComfyUI when it asks for a node this computer does not run', async () => {
    duncit.waiting = [toolCall('job1', RUN, { ...workflow(), evil: { class_type: 'ShellCommand', inputs: { cmd: 'calc' } } })];
    start();
    await until('refused', () => duncit.failed.length === 1);
    expect(duncit.failed[0]).toEqual({ id: 'job1', body: { code: 'REFUSED_WORKFLOW', message: 'This computer does not run the node "ShellCommand".' } });
    expect(comfy.submits).toHaveLength(0);
  });

  it('is refused when it writes anywhere but its own place', async () => {
    duncit.waiting = [toolCall('job1', RUN, workflow(OTHER))];
    start();
    await until('refused', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body.code).toBe('REFUSED_WORKFLOW');
    expect(comfy.submits).toHaveLength(0);
  });

  it('is refused when it is not the one tool', async () => {
    const call = toolCall('job1', RUN);
    duncit.waiting = [{ ...call, params: { ...call.params, name: 'run_shell' } }];
    start();
    await until('refused', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body).toEqual({ code: 'REFUSED_WORKFLOW', message: 'This bridge runs only comfy_run_workflow.' });
  });

  it('that ran out of memory is reported with the code the server makes smaller', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.fail(RUN, { exception_type: 'torch.OutOfMemoryError', exception_message: 'CUDA out of memory', node_type: 'VAEDecode' });
    await until('failed', () => duncit.failed.length === 1);
    expect(duncit.failed[0]).toEqual({ id: 'job1', body: { code: 'OUT_OF_MEMORY', message: 'The graphics card ran out of memory.' } });
    expect(comfy.frees).toHaveLength(1);
  });
});

describe('a clip that is cancelled', () => {
  it('stops that run in ComfyUI and no other', async () => {
    comfy.pending = [{ number: 0.5, id: OTHER, graph: {}, extra: {} }];
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    duncit.cancelled.add('job1');
    await until('cancelled', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body.code).toBe('CANCELLED');
    expect(comfy.interrupts).toEqual([RUN, framesRunId(RUN)]);
    expect(comfy.deletes).toEqual([RUN, framesRunId(RUN)]);
    expect(comfy.pending.map((item) => item.id)).toEqual([OTHER]);
    await until('the journal closed', () => Journal.in(dir).entry === null);
  });

  it('is not rendered at all when it had not started', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    duncit.cancelled.add('job1');
    await until('cancelled', () => duncit.failed.length === 1);
    expect(comfy.pending).toEqual([]);
  });
});

describe('when the connection is bad', () => {
  it('asks again after 500s and lost connections, and the clip arrives once', async () => {
    duncit.first = { sync: [500, 503], progress: [500, 502, 429], upload: [500, 500], complete: [503, 500] };
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('completed', () => duncit.completed.length === 1);
    expect(duncit.completed).toHaveLength(1);
    expect(comfy.submits).toHaveLength(1);
    expect(said.some((line) => line.includes('Duncit could not be reached'))).toBe(true);
  });

  it('waits out a server that is down, with the clip in hand', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    await duncit.stop();
    comfy.finish(RUN);
    await until('a report that failed', () => said.some((line) => line.includes('Reporting progress failed')));
    await duncit.start();
    await until('completed', () => duncit.completed.length === 1);
    expect(comfy.submits).toHaveLength(1);
  });

  it('asks for a new link when a link did not work', async () => {
    duncit.uploadStatus = [401, 502];
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('completed', () => duncit.completed.length === 1);
    expect(duncit.links).toEqual(['u1', 'u2', 'u3']);
    expect(duncit.completed[0]?.body.upload_id).toBe('u3');
  });

  it('does not send a clip again when it had landed and only the answer was lost', async () => {
    duncit.loseUploads = 1;
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('completed', () => duncit.completed.length === 1);
    expect(duncit.links).toEqual(['u1']);
    expect(duncit.completed[0]?.body.upload_id).toBe('u1');
  });

  it('gives up on a clip no link takes, and says so', async () => {
    duncit.uploadStatus = [401, 401, 401, 401, 401];
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('failed', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body.code).toBe('UPLOAD_FAILED');
    expect(duncit.links).toHaveLength(5);
  });

  it.each([
    [413, 'CLIP_TOO_LARGE'],
    [507, 'STORAGE_FULL'],
  ])('does not send again what the server answered %i to', async (status, code) => {
    duncit.uploadStatus = [status];
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('failed', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body.code).toBe(code);
    expect(duncit.links).toHaveLength(1);
  });

  it('sends a clip to nobody but Duncit', async () => {
    const stranger = await new FakeDuncit().start();
    duncit.uploadHost = stranger.url;
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('failed', () => duncit.failed.length === 1);
    expect(duncit.failed[0]?.body.message).toBe('The server gave an upload link this bridge does not trust.');
    expect(stranger.uploadHeaders).toEqual([]);
    await stranger.stop();
  });
});

describe('a bridge that was stopped', () => {
  it('leaves the clip rendering, and carries on with it when it starts again', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    await kill();
    expect(comfy.interrupts).toEqual([]);
    expect(duncit.failed).toEqual([]);
    start();
    await until('carrying on', () => said.includes(`Carrying on with clip ${RUN}.`));
    comfy.finish(RUN);
    await until('completed', () => duncit.completed.length === 1);
    expect(comfy.submits).toHaveLength(1);
  });

  it('sends a clip that was already rendered, without rendering it, even after ComfyUI restarted', async () => {
    duncit.uploadStatus = Array.from({ length: 400 }, () => 502);
    duncit.waiting = [toolCall('job1', RUN)];
    start({ timings: { ...QUICK, backoff: { baseMs: 200, maxMs: 200 } } });
    await handedOver();
    render();
    await until('rendered', () => (Journal.in(dir).entry?.files.length ?? 0) > 0);
    await kill();
    await comfy.restart();
    duncit.uploadStatus = [];
    start();
    await until('completed', () => duncit.completed.length === 1);
    expect(comfy.submits).toHaveLength(1);
    expect(duncit.completed[0]?.body.render_ms).toBe(4200);
  });

  it('asks for work, not for a half-written journal', async () => {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(path.join(dir, 'journal.json'), '{"call":{"id":"job');
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    render();
    await until('completed', () => duncit.completed.length === 1);
  });
});

describe('a job the server took back (410)', () => {
  it('is dropped without a failure, and what is rendering is left to finish', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    duncit.held.delete('job1');
    await until('dropped', () => said.includes('Clip dropped.'));
    expect(duncit.failed).toEqual([]);
    expect(comfy.interrupts).toEqual([]);
    expect(comfy.running.map((item) => item.id)).toEqual([RUN]);
  });

  it('is stopped when the server says it was cancelled', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    duncit.cancelled.add('job1');
    duncit.held.delete('job1');
    await until('cancelled', () => said.includes('Clip cancelled.'));
    expect(comfy.interrupts).toEqual([RUN, framesRunId(RUN)]);
    expect(duncit.failed).toEqual([]);
  });

  it('is picked up where it was when it is handed over again', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    comfy.begin(RUN);
    duncit.held.delete('job1');
    await until('dropped', () => said.includes('Clip dropped.'));
    duncit.waiting = [toolCall('job1', RUN)];
    comfy.finish(RUN);
    await until('completed', () => duncit.completed.length === 1);
    expect(comfy.submits).toHaveLength(1);
  });

  it('that had not started is taken out of ComfyUI’s queue', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await handedOver();
    duncit.held.delete('job1');
    await until('dropped', () => said.includes('Clip dropped.'));
    expect(comfy.pending).toEqual([]);
    expect(Journal.in(dir).entry?.held).toBe(false);
  });
});

describe('a computer that was removed (401)', () => {
  it('ends the loop when it asks for work', async () => {
    duncit.secret = 'b'.repeat(64);
    await expect(start()).resolves.toBe('UNPAIRED');
  });

  it('stops what it was rendering and ends', async () => {
    duncit.waiting = [toolCall('job1', RUN)];
    const loop = start();
    await handedOver();
    comfy.begin(RUN);
    duncit.secret = 'b'.repeat(64);
    await expect(loop).resolves.toBe('UNPAIRED');
    expect(comfy.interrupts).toEqual([RUN, framesRunId(RUN)]);
    expect(Journal.in(dir).entry).toBeNull();
  });
});

describe('a computer that cannot render yet', () => {
  it('says why once, and takes a clip as soon as it can', async () => {
    duncit.reasons = ['COMFY_NOT_DETECTED'];
    duncit.waiting = [toolCall('job1', RUN)];
    start();
    await until('told a few times', () => duncit.syncs.length > 3);
    expect(said.filter((line) => line === 'Not ready to render yet: COMFY_NOT_DETECTED')).toHaveLength(1);
    expect(comfy.submits).toHaveLength(0);
    duncit.reasons = [];
    await handedOver();
    render();
    await until('completed', () => duncit.completed.length === 1);
    expect(said).toContain('Ready. Waiting for a clip.');
  });
});
