import fs from 'node:fs';
import { logs } from '@observability/log';
import { mediaPath } from '../../recordings/simulatorMedia';
import { SimulatorRecordingModel } from '../../recordings/simulatorRecording.model';
import { SimulatorRenderModel, type ISimulatorRender } from '../../renders/simulatorRender.model';
import { pumpRenders } from '../../renders/simulatorRender.queue';
import { simulatorRenderService } from '../../renders/simulatorRender.service';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { SimulatorProjectModel, type ProjectAsset } from '../../studio/simulatorProject.model';
import { simulatorProjectService } from '../../studio/simulatorProject.service';
import { WorkerRefusal, isWorkerConfigured, workerFetch, workerJson } from '../../worker/simulatorWorker.client';
import type { WorkerRender } from '../../worker/simulatorWorker.types';
import { actor, admin, calls, events, facts, fileResponse, newId, recording, refusal, settings, sha256, useMediaDirs, workerAnswers } from '../support/simulator.studio-support';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerJson: jest.fn(),
  workerFetch: jest.fn(),
  isWorkerConfigured: jest.fn(),
}));
jest.mock('@modules/platform/upload/diskStore', () => ({ ...jest.requireActual('@modules/platform/upload/diskStore'), hasRoomIn: jest.fn(async () => true) }));

const worker = workerJson as jest.Mock;
const fetchFile = workerFetch as jest.Mock;
const configured = isWorkerConfigured as jest.Mock;
const person = actor();
const dirs = useMediaDirs();

const state = (over: Partial<WorkerRender> = {}): WorkerRender => ({ id: 'r', phase: 'RENDERING', progress: 40, code: '', message: '', facts: null, checksum: '', ...over });
const ready = () => state({ phase: 'READY', progress: 100, facts: facts({ duration_ms: 10_100 }), checksum: sha256('mp4') });

let warn: jest.SpyInstance;

beforeAll(() => SimulatorRenderModel.init());

beforeEach(() => {
  clearSimulatorSettings();
  worker.mockReset();
  fetchFile.mockReset().mockImplementation(async (_kind: string, target: string) => fileResponse(target.endsWith('/file') ? 'mp4' : 'jpg'));
  configured.mockReset().mockResolvedValue(true);
  workerAnswers(worker, { 'POST /renders': state({ phase: 'PREPARING', progress: 0 }) });
  warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
});

afterEach(() => warn.mockRestore());

async function video(patch: Record<string, unknown> = {}, owner = person) {
  const source = await recording(owner, { file_id: 'vps-private:raw.mp4', interactions: [{ at_ms: 5, type: 'CLICK', actor: 'HUMAN', x: 0.1, y: 0.2, label: 'Join' }] });
  const { id } = await simulatorProjectService.create({ name: 'How to join', recording_ids: [String(source._id)], auto_edit: false }, owner);
  if (Object.keys(patch).length > 0) await simulatorProjectService.patchTimeline(id, JSON.stringify(patch), '', owner);
  return { id, source };
}

const load = async (id: string): Promise<ISimulatorRender> => (await SimulatorRenderModel.findById(id)) as ISimulatorRender;
const queued = async (patch: Record<string, unknown> = {}) => simulatorRenderService.request((await video(patch)).id, {}, person);
/** A job the worker has, as it is between two ticks. */
async function running(patch: Record<string, unknown> = {}) {
  const job = await queued(patch);
  await pumpRenders();
  return job;
}

describe('asking for a render', () => {
  it('queues one revision in one shape', async () => {
    const { id } = await video();
    const job = await simulatorRenderService.request(id, {}, person);
    expect(job).toMatchObject({ status: 'QUEUED', project_id: id, project_name: 'How to join', revision: 1, width: 1080, height: 1920, fps: 30, duration_ms: 10_000, attempts: 0, url: '', owner_id: person.id, started_at: null });
    expect((await load(job.id)).crf).toBe(20);
    const other = await simulatorRenderService.request(id, { preset: '720P', aspect: '16:9', fps: 60, quality: 'HIGH' }, person);
    expect(other).toMatchObject({ width: 1280, height: 720, fps: 60 });
    expect(await load(other.id)).toMatchObject({ crf: 17, timeline: { width: 1280, height: 720, fps: 60 } });
    expect(await simulatorRenderService.request(id, { preset: '720P' }, person)).toMatchObject({ width: 720, height: 1280 });
    expect((await events({ type: 'RENDER_QUEUED' }))[0]).toMatchObject({ actor_id: person.id, project_id: id });
  });

  it('is the same job when asked twice, until the video changes or the job failed', async () => {
    const { id } = await video();
    const first = await simulatorRenderService.request(id, {}, person);
    expect((await simulatorRenderService.request(id, {}, person)).id).toBe(first.id);
    await SimulatorRenderModel.updateOne({ _id: first.id }, { status: 'COMPLETED' });
    expect((await simulatorRenderService.request(id, {}, person)).id).toBe(first.id);
    await SimulatorRenderModel.updateOne({ _id: first.id }, { status: 'FAILED' });
    const second = await simulatorRenderService.request(id, {}, person);
    expect(second.id).not.toBe(first.id);
    await simulatorProjectService.patchTimeline(id, '{"background":"#000000"}', '', person);
    expect((await simulatorRenderService.request(id, {}, person)).revision).toBe(2);
  });

  it('is one job for two clicks at once, even beside an older one that failed', async () => {
    const { id } = await video();
    const failed = await simulatorRenderService.request(id, {}, person);
    await SimulatorRenderModel.updateOne({ _id: failed.id }, { status: 'DEAD' });
    const twin = await simulatorRenderService.request(id, {}, person);
    const blind = jest.spyOn(SimulatorRenderModel, 'findOne').mockResolvedValueOnce(null as never);
    expect((await simulatorRenderService.request(id, {}, person)).id).toBe(twin.id);
    blind.mockRestore();
    expect(await SimulatorRenderModel.countDocuments()).toBe(2);
  });

  it('passes on a failure that is not a twin', async () => {
    const { id } = await video();
    const create = jest.spyOn(SimulatorRenderModel, 'create').mockRejectedValueOnce(new Error('no database') as never);
    await expect(simulatorRenderService.request(id, {}, person)).rejects.toThrow('no database');
    create.mockRestore();
  });

  it('is refused over a person’s own limit, for an empty video and for somebody else’s', async () => {
    await settings({ limits: { max_renders_per_user: 1 } });
    await queued();
    expect(await refusal(queued())).toMatchObject({ reason: 'USER_LIMIT' });
    const other = actor();
    const theirs = await video({}, other);
    expect(await simulatorRenderService.request(theirs.id, {}, other)).toMatchObject({ status: 'QUEUED' });
    expect(await refusal(simulatorRenderService.request(theirs.id, {}, person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(queued({ clips: [] }))).toMatchObject({ reason: 'EMPTY_TIMELINE' });
  });

  it('is refused over fifteen minutes, the intro and outro included', async () => {
    const { id, source } = await video();
    await SimulatorRecordingModel.updateOne({ _id: source._id }, { duration_ms: 900_000 });
    const whole = { clips: [{ id: 'c1', recording_id: String(source._id), start_ms: 0, end_ms: 900_000 }] };
    await simulatorProjectService.patchTimeline(id, JSON.stringify(whole), '', person);
    expect(await simulatorRenderService.request(id, {}, person)).toMatchObject({ duration_ms: 900_000 });
    const card = { enabled: true, title: '', subtitle: '', duration_ms: 800 };
    await simulatorProjectService.patchTimeline(id, JSON.stringify({ brand: { color: '#000000', watermark: false, intro: card, outro: { ...card, enabled: false } } }), '', person);
    expect(await refusal(simulatorRenderService.request(id, {}, person))).toMatchObject({ code: 'CONFLICT', reason: 'TOO_LONG' });
  });

  it('is refused for somebody else’s video and for a quality that does not exist', async () => {
    const other = actor();
    const theirs = await video({}, other);
    expect(await refusal(simulatorRenderService.request(theirs.id, { quality: 'BEST' }, other))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('reading and stopping renders', () => {
  it('is for their owner, and for whoever runs the simulator', async () => {
    const job = await queued();
    expect(await simulatorRenderService.get(job.id, admin())).toMatchObject({ id: job.id });
    const other = actor();
    for (const work of [simulatorRenderService.get, simulatorRenderService.cancel, simulatorRenderService.retry]) {
      expect(await refusal(work(job.id, other))).toMatchObject({ code: 'NOT_FOUND' });
    }
    expect((await simulatorRenderService.table(null, other)).total).toBe(0);
    expect((await simulatorRenderService.table({ search: 'join' }, person)).rows).toHaveLength(1);
    expect((await simulatorRenderService.table(null, admin())).total).toBe(1);
    expect(await refusal(simulatorRenderService.get('x', person))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('cancels one that waits without asking the worker, and one that runs by asking it', async () => {
    const waiting = await queued();
    expect(await simulatorRenderService.cancel(waiting.id, person)).toMatchObject({ status: 'CANCELLED', finished_at: expect.any(String) });
    expect(worker).not.toHaveBeenCalled();
    const job = await running();
    workerAnswers(worker, { 'POST /renders/:id/cancel': state({ phase: 'CANCELLED' }) });
    expect(await simulatorRenderService.cancel(job.id, person)).toMatchObject({ status: 'CANCELLED', started_at: expect.any(String) });
    expect(calls(worker, 'POST', /cancel$/)).toHaveLength(1);
    expect(await refusal(simulatorRenderService.cancel(job.id, person))).toMatchObject({ reason: 'NOT_RUNNING' });
    expect(await events({ type: 'RENDER_CANCELLED' })).toHaveLength(2);
  });

  it('cancels though the worker does not answer', async () => {
    const job = await running();
    workerAnswers(worker, { 'POST /renders/:id/cancel': new Error('no answer') });
    expect(await simulatorRenderService.cancel(job.id, person)).toMatchObject({ status: 'CANCELLED' });
  });

  it('puts one that failed back, with all of its tries', async () => {
    const job = await queued();
    expect(await refusal(simulatorRenderService.retry(job.id, person))).toMatchObject({ reason: 'NOT_FAILED' });
    await SimulatorRenderModel.updateOne({ _id: job.id }, { status: 'DEAD', attempts: 3, error_code: 'X', error_message: 'x', progress: 50, finished_at: new Date() });
    expect(await simulatorRenderService.retry(job.id, person)).toMatchObject({ status: 'QUEUED', attempts: 0, progress: 0, error_code: '', finished_at: null });
  });

  it('refuses to put one back when it was rendered again since', async () => {
    const { id } = await video();
    const old = await simulatorRenderService.request(id, {}, person);
    await simulatorRenderService.cancel(old.id, person);
    await simulatorRenderService.request(id, {}, person);
    expect(await refusal(simulatorRenderService.retry(old.id, person))).toMatchObject({ code: 'CONFLICT', reason: 'ALREADY_RENDERED' });
    expect((await load(old.id)).status).toBe('CANCELLED');
    const save = jest.spyOn(SimulatorRenderModel.prototype, 'save').mockRejectedValueOnce(new Error('no database'));
    await expect(simulatorRenderService.retry(old.id, person)).rejects.toThrow('no database');
    save.mockRestore();
  });
});

describe('the queue', () => {
  it('does nothing when nothing waits, and keeps a job waiting while there is no worker', async () => {
    expect(await pumpRenders()).toBe(false);
    const job = await queued();
    configured.mockResolvedValue(false);
    expect(await pumpRenders()).toBe(false);
    expect(await load(job.id)).toMatchObject({ status: 'QUEUED', attempts: 0 });
    expect(worker).not.toHaveBeenCalled();
  });

  it('starts the oldest that waits, with the timeline and a private link to each file it uses', async () => {
    const song = (id: string): ProjectAsset => ({ id, kind: 'MUSIC', source: 'UPLOAD', name: id, file_id: `vps-private:${id}.mp3`, duration_ms: 5_000, text: '', language: '', created_at: new Date() });
    const { id, source } = await video();
    await SimulatorProjectModel.updateOne({ _id: id }, { assets: [song('used'), song('unused'), song('logo')] });
    await simulatorProjectService.patchTimeline(
      id,
      JSON.stringify({ audio: [{ id: 'a', asset_id: 'used', start_ms: 0, duration_ms: 900 }], images: [{ id: 'i', asset_id: 'logo', start_ms: 0, end_ms: 100 }] }),
      '',
      person
    );
    const first = await simulatorRenderService.request(id, {}, person);
    const second = await queued();
    expect(await pumpRenders()).toBe(true);
    expect(await load(first.id)).toMatchObject({ status: 'PREPARING', attempts: 1, progress: 0 });
    expect((await load(second.id)).status).toBe('QUEUED');
    const [{ body }] = calls(worker, 'POST', /^\/renders$/);
    const link = expect.stringMatching(/^http:\/\/.+:2001\/simulator\/media\/.+/);
    expect(body).toMatchObject({ id: first.id, crf: 20, expect: { width: 1080, height: 1920, duration_ms: 10_000 } });
    expect(body.props).toMatchObject({
      timeline: { width: 1080, clips: [{ recording_id: String(source._id) }] },
      recordings: [{ id: String(source._id), url: link, width: 1080, height: 1920, interactions: [{ at_ms: 5, type: 'CLICK', x: 0.1, y: 0.2 }] }],
      assets: [{ id: 'used', kind: 'MUSIC', url: link }, { id: 'logo', kind: 'MUSIC', url: link }],
    });
    // What was pressed by name does not leave this server for a render.
    expect(JSON.stringify(body)).not.toContain('Join');
  });

  it('does not start a second while one runs, and follows that one', async () => {
    const job = await running();
    const second = await queued();
    workerAnswers(worker, { 'GET /renders/:id': state() });
    expect(await pumpRenders()).toBe(true);
    expect(await load(job.id)).toMatchObject({ status: 'RENDERING', progress: 40 });
    expect((await load(second.id)).status).toBe('QUEUED');
  });

  it.each([
    ['PREPARING', 'PREPARING'],
    ['FINISHING', 'PROCESSING'],
    ['VALIDATING', 'VALIDATING'],
    ['CANCELLED', 'CANCELLED'],
  ] as const)('shows the worker’s %s as %s', async (phase, status) => {
    const job = await running();
    workerAnswers(worker, { 'GET /renders/:id': state({ phase }) });
    await pumpRenders();
    expect((await load(job.id)).status).toBe(status);
  });

  it('fails for good when a recording, or the video itself, is gone', async () => {
    const { id, source } = await video();
    const job = await simulatorRenderService.request(id, {}, person);
    await SimulatorRecordingModel.updateOne({ _id: source._id }, { status: 'DELETED' });
    await pumpRenders();
    expect(await load(job.id)).toMatchObject({ status: 'FAILED', error_code: 'MEDIA_GONE', attempts: 0 });
    const other = await queued();
    await SimulatorProjectModel.deleteMany({});
    await pumpRenders();
    expect(await load(other.id)).toMatchObject({ status: 'FAILED', error_code: 'MEDIA_GONE' });
  });
});

describe('a render that fails', () => {
  const failing = (code: string) => workerAnswers(worker, { 'POST /renders': state({ phase: 'PREPARING' }), 'GET /renders/:id': state({ phase: 'FAILED', code, message: 'It broke' }) });
  const due = (id: string) => SimulatorRenderModel.updateOne({ _id: id }, { run_after: new Date(0) });

  it('waits longer before each try, and is DEAD after three', async () => {
    failing('RENDER_FAILED');
    const job = await queued();
    for (const attempt of [1, 2]) {
      await pumpRenders();
      const before = Date.now();
      await pumpRenders();
      const doc = await load(job.id);
      expect(doc).toMatchObject({ status: 'QUEUED', attempts: attempt, error_code: 'RENDER_FAILED', progress: 0 });
      const delay = doc.run_after.getTime() - before;
      expect(Math.abs(delay - attempt * 60_000)).toBeLessThan(5_000);
      // Not its turn yet.
      expect(await pumpRenders()).toBe(false);
      await due(job.id);
    }
    await pumpRenders();
    await pumpRenders();
    expect(await load(job.id)).toMatchObject({ status: 'DEAD', attempts: 3, error_message: 'It broke' });
    expect((await load(job.id)).finished_at).toBeInstanceOf(Date);
    expect((await events({ category: 'VIDEO', result: 'FAILED' })).map((line) => line.type)).toEqual(['RENDER_WILL_RETRY', 'RENDER_WILL_RETRY', 'RENDER_FAILED']);
  });

  it.each(['UNEXPECTED_OUTPUT', 'UNEXPECTED_LENGTH', 'INVALID_REQUEST'])('is not tried again for %s', async (code) => {
    failing(code);
    const job = await running();
    await pumpRenders();
    expect(await load(job.id)).toMatchObject({ status: 'FAILED', attempts: 1, error_code: code });
  });

  it('is tried again when the worker could not be reached, refused, or restarted', async () => {
    const codes: string[] = [];
    for (const answer of [new Error('connect refused'), new WorkerRefusal('AT_CAPACITY', 'busy', 429), () => Promise.reject('no words')]) {
      workerAnswers(worker, { 'POST /renders': answer });
      const job = await queued();
      await pumpRenders();
      const doc = await load(job.id);
      expect(doc.status).toBe('QUEUED');
      codes.push(`${doc.error_code}: ${doc.error_message}`);
      await SimulatorRenderModel.deleteMany({});
    }
    expect(codes).toEqual(['WORKER_UNREACHABLE: connect refused', 'AT_CAPACITY: busy', 'WORKER_UNREACHABLE: The render worker did not answer']);
    workerAnswers(worker, { 'POST /renders': state(), 'GET /renders/:id': new WorkerRefusal('NOT_FOUND', 'gone', 404) });
    const job = await running();
    await pumpRenders();
    expect(await load(job.id)).toMatchObject({ status: 'QUEUED', error_code: 'WORKER_RESTARTED' });
  });

  it('stays where it is when the worker only did not answer', async () => {
    const job = await running();
    workerAnswers(worker, { 'GET /renders/:id': new Error('timeout') });
    expect(await pumpRenders()).toBe(true);
    expect(await load(job.id)).toMatchObject({ status: 'PREPARING', attempts: 1 });
    expect(warn).toHaveBeenCalledWith('simulator', 'render', expect.objectContaining({ render: job.id }));
  });
});

describe('a finished render', () => {
  const captions = { enabled: true, style: 'BOX', language: 'en', cues: [{ start_ms: 0, end_ms: 1_000, text: 'Hello' }] };
  const card = { enabled: true, title: 'Duncit', subtitle: '', duration_ms: 1_500 };
  const brand = (intro: unknown) => ({ color: '#000000', watermark: false, intro, outro: { ...card, enabled: false } });
  const collectable = (over: Record<string, unknown> = {}) => workerAnswers(worker, { 'POST /renders': state(), 'GET /renders/:id': ready(), 'DELETE /renders/:id': {}, ...over });

  it('is stored with its poster and its subtitles, which wait for the intro', async () => {
    collectable();
    const job = await running({ captions, brand: brand(card) });
    expect(job.duration_ms).toBe(11_500);
    await pumpRenders();
    const doc = await load(job.id);
    expect(doc).toMatchObject({ status: 'COMPLETED', progress: 100, codec: 'h264', duration_ms: 10_100, size_bytes: 3, checksum: sha256('mp4') });
    const read = (id: string) => fs.readFileSync(String(mediaPath(id)), 'utf8');
    expect([read(doc.file_id), read(doc.poster_file_id)]).toEqual(['mp4', 'jpg']);
    expect(read(doc.subtitles_file_id)).toBe('1\n00:00:01,500 --> 00:00:02,500\nHello\n');
    expect(calls(worker, 'DELETE', /renders/)).toHaveLength(1);
    expect(await simulatorRenderService.get(job.id, person)).toMatchObject({ url: expect.stringContaining('/simulator/media/'), subtitles_url: expect.stringContaining('/simulator/media/'), finished_at: expect.any(String) });
    expect((await events({ type: 'RENDER_COMPLETED' }))[0]).toMatchObject({ result: 'OK', project_id: job.project_id });
    expect(await pumpRenders()).toBe(false);
  });

  it('has subtitles without an intro from the first second, and none when captions are off', async () => {
    collectable({ 'DELETE /renders/:id': new Error('busy') });
    const plain = await running({ captions, brand: brand({ ...card, enabled: false }) });
    await pumpRenders();
    expect(fs.readFileSync(String(mediaPath((await load(plain.id)).subtitles_file_id)), 'utf8')).toContain('00:00:00,000 -->');
    const off = await running({ captions: { ...captions, enabled: false } });
    await pumpRenders();
    expect(await load(off.id)).toMatchObject({ status: 'COMPLETED', subtitles_file_id: '' });
    const none = await running();
    await pumpRenders();
    expect(await load(none.id)).toMatchObject({ status: 'COMPLETED', subtitles_file_id: '' });
  });

  it('keeps its own length when the worker measured nothing', async () => {
    collectable({ 'GET /renders/:id': { ...ready(), facts: null } });
    const job = await running();
    await pumpRenders();
    expect(await load(job.id)).toMatchObject({ status: 'COMPLETED', codec: '', duration_ms: 10_000 });
  });

  it('is tried again when it did not arrive whole, then given up on, and never holds up the queue', async () => {
    collectable();
    fetchFile.mockImplementation(async (_kind: string, target: string) => fileResponse(target.endsWith('/file') ? 'mp' : 'jpg'));
    const job = await queued();
    for (const attempts of [1, 2, 3]) {
      await SimulatorRenderModel.updateOne({ _id: job.id }, { run_after: new Date(0) });
      await pumpRenders();
      await pumpRenders();
      expect(await load(job.id)).toMatchObject({ attempts, error_code: 'CHECKSUM_MISMATCH', file_id: '', status: attempts < 3 ? 'QUEUED' : 'DEAD' });
    }
    const next = await queued();
    fetchFile.mockImplementation(async (_kind: string, target: string) => fileResponse(target.endsWith('/file') ? 'mp4' : 'jpg'));
    await pumpRenders();
    await pumpRenders();
    expect(await load(next.id)).toMatchObject({ status: 'COMPLETED' });
  });

  it('keeps no video when what comes with it does not arrive, and says why', async () => {
    collectable();
    const kept = () => fs.readdirSync(dirs.privateDir);
    const reasons: string[] = [];
    for (const broken of [new WorkerRefusal('NOT_FOUND', 'gone', 404), new WorkerRefusal('BUSY', 'busy', 429), new Error('reset'), 'no words']) {
      const before = kept();
      fetchFile.mockImplementation(async (_kind: string, target: string) => {
        if (target.endsWith('/file')) return fileResponse('mp4');
        throw broken;
      });
      const job = await running();
      await pumpRenders();
      const doc = await load(job.id);
      expect(doc.status).toBe('QUEUED');
      reasons.push(`${doc.error_code}: ${doc.error_message}`);
      expect(kept()).toEqual(before);
      await SimulatorRenderModel.deleteMany({});
    }
    expect(reasons).toEqual(['WORKER_RESTARTED: gone', 'BUSY: busy', 'COLLECT_FAILED: reset', 'COLLECT_FAILED: The finished video could not be stored']);
  });

  it('stays cancelled, whatever the worker was saying or sending at the time', async () => {
    const cancelNow = async (id: string) => {
      await SimulatorRenderModel.updateOne({ _id: id }, { status: 'CANCELLED' });
    };
    for (const answer of [state({ phase: 'VALIDATING' }), ready(), state({ phase: 'FAILED', code: 'RENDER_FAILED', message: 'x' })]) {
      const job = await running();
      collectable({
        'GET /renders/:id': async () => {
          await cancelNow(job.id);
          return answer;
        },
      });
      await pumpRenders();
      expect((await load(job.id)).status).toBe('CANCELLED');
    }
    expect(fetchFile).not.toHaveBeenCalled();
    expect(await events({ result: 'FAILED', category: 'VIDEO' })).toHaveLength(0);

    const before = fs.readdirSync(dirs.privateDir);
    collectable();
    const job = await running();
    fetchFile.mockImplementation(async (_kind: string, target: string) => {
      await cancelNow(job.id);
      return fileResponse(target.endsWith('/file') ? 'mp4' : 'jpg');
    });
    await pumpRenders();
    expect(await load(job.id)).toMatchObject({ status: 'CANCELLED', file_id: '', error_code: '' });
    expect(fs.readdirSync(dirs.privateDir)).toEqual(before);
  });

  it('is not begun when it was cancelled just before its turn', async () => {
    const job = await queued();
    configured.mockImplementation(async () => {
      await SimulatorRenderModel.updateOne({ _id: job.id }, { status: 'CANCELLED' });
      return true;
    });
    await pumpRenders();
    expect((await load(job.id)).status).toBe('CANCELLED');
    expect(worker).not.toHaveBeenCalled();
  });

  it('is written down without a duration when it never started', async () => {
    const job = await queued();
    await SimulatorRenderModel.updateOne({ _id: job.id }, { status: 'RENDERING' });
    collectable({ 'GET /renders/:id': state({ phase: 'FAILED', code: 'INVALID_REQUEST', message: newId() }) });
    await pumpRenders();
    expect((await events({ type: 'RENDER_FAILED' }))[0]).toMatchObject({ duration_ms: 0, error_code: 'INVALID_REQUEST' });
  });
});
