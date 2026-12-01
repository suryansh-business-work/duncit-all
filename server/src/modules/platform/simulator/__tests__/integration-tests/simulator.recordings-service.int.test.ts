import fs from 'node:fs';
import path from 'node:path';
import { logs } from '@observability/log';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { vpsPathFromFileId } from '@modules/platform/upload/vpsMediaStore';
import { SimulatorRecordingModel, type ISimulatorRecording } from '../../recordings/simulatorRecording.model';
import { simulatorRecordingService } from '../../recordings/simulatorRecording.service';
import { recordingsTable, toRecordingPub } from '../../recordings/simulatorRecording.store';
import { SimulatorSessionModel } from '../../sessions/simulatorSession.model';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { WorkerRefusal, workerFetch, workerJson } from '../../worker/simulatorWorker.client';
import type { WorkerRecording } from '../../worker/simulatorWorker.types';
import { account, actor, admin, application, asAi, calls, events, facts, fileResponse, info, newId, recording, refusal, session, settings, sha256, useMediaDirs, workerAnswers, workerRecording } from '../support/simulator.studio-support';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerJson: jest.fn(),
  workerFetch: jest.fn(),
}));
jest.mock('@modules/platform/upload/diskStore', () => ({ ...jest.requireActual('@modules/platform/upload/diskStore'), hasRoomIn: jest.fn(async () => true) }));

const worker = workerJson as jest.Mock;
const fetchFile = workerFetch as jest.Mock;
const person = actor();
const dirs = useMediaDirs();
const VIDEO = Buffer.from('the whole video');

const START = { 'GET /sessions/:id': info(), 'POST /sessions/:id/recordings': workerRecording() };

const files = (): string[] => fs.readdirSync(dirs.privateDir);

const serve = (video: Buffer = VIDEO) =>
  fetchFile.mockImplementation(async (_kind: string, target: string) => fileResponse(target.endsWith('/file') ? video : 'poster'));

beforeEach(() => {
  clearSimulatorSettings();
  worker.mockReset();
  fetchFile.mockReset();
  serve();
  workerAnswers(worker, START);
  files().forEach((name) => fs.rmSync(path.join(dirs.privateDir, name)));
});

async function open(over: Parameters<typeof session>[1] = {}, app: Parameters<typeof application>[0] = {}) {
  const target = await application(app);
  return session(person, { application_id: String(target._id), application_key: target.key, ...over });
}

async function started(input: Record<string, unknown> = {}, over: Parameters<typeof session>[1] = {}) {
  const doc = await open(over);
  const made = await simulatorRecordingService.start(String(doc._id), input, person);
  return { sessionId: String(doc._id), id: made.id, made };
}

const stored = async (id: string): Promise<ISimulatorRecording> => (await SimulatorRecordingModel.findById(id)) as ISimulatorRecording;
const ready = (over: Partial<WorkerRecording> = {}) => workerRecording({ state: 'READY', facts: facts(), checksum: sha256(VIDEO), ...over });

/** The worker's answers once a recording is being made. */
const during = (state: WorkerRecording | Error, over: Record<string, unknown> = {}) =>
  workerAnswers(worker, { 'GET /recordings/:id': state, 'POST /recordings/:id/stop': state, 'DELETE /recordings/:id': {}, ...over });

describe('starting', () => {
  it('asks the worker for the size, and holds the session to one recording', async () => {
    await settings({ recording: { default_fps: 60, raw_retention_days: 7 }, limits: { max_recording_minutes: 2 } });
    const { sessionId, id, made } = await started({ preset: '720P', aspect: '9:16' });
    expect(made).toMatchObject({ status: 'RECORDING', title: 'Duncit mWeb — Phone', width: 720, height: 1280, fps: 60, native_width: 1170, native_height: 2532, upscaled: false, url: '', owner_id: person.id });
    expect(calls(worker, 'POST', /recordings$/)[0]).toMatchObject({ path: `/sessions/${sessionId}/recordings`, body: { id, width: 720, height: 1280, fps: 60, max_ms: 120_000 } });
    const days = (new Date(made.retention_until).getTime() - new Date(made.started_at).getTime()) / 86_400_000;
    expect(days).toBe(7);
    expect(await SimulatorSessionModel.findById(sessionId).lean()).toMatchObject({ recording_id: id });
    expect((await events({ recording_id: id }))[0]).toMatchObject({ category: 'RECORDING', type: 'STARTED', actor_id: person.id, session_id: sessionId });
    expect(await refusal(simulatorRecordingService.start(sessionId, {}, person))).toMatchObject({ reason: 'ALREADY_RECORDING' });
  });

  it('knows that Firefox and WebKit paint at CSS pixels, so their file is enlarged', async () => {
    const { made } = await started({ title: 'Mine', fps: 24, aspect: 'CUSTOM', width: 800, height: 1200 }, { browser: 'WEBKIT' });
    expect(made).toMatchObject({ title: 'Mine', fps: 24, width: 800, height: 1200, native_width: 390, native_height: 844, upscaled: true });
  });

  it('refuses a size that cannot be', async () => {
    const id = String((await open())._id);
    expect(await refusal(simulatorRecordingService.start(id, { aspect: 'CUSTOM' }, person))).toMatchObject({ field: 'width' });
    expect(await refusal(simulatorRecordingService.start(id, { fps: 25 }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await SimulatorRecordingModel.countDocuments()).toBe(0);
  });

  it('refuses an application that may not be recorded, and a sign-in that is not finished', async () => {
    const closed = await open({}, { recording_allowed: false });
    expect(await refusal(simulatorRecordingService.start(String(closed._id), {}, person))).toMatchObject({ code: 'FORBIDDEN', reason: 'RECORDING_NOT_ALLOWED' });
    const waiting = await open({ status: 'AUTHENTICATION_REQUIRED' });
    expect(await refusal(simulatorRecordingService.start(String(waiting._id), {}, person))).toMatchObject({ reason: 'AUTHENTICATION_REQUIRED' });
  });

  it('refuses an account that may not be recorded, or that is gone', async () => {
    const app = await application();
    const base = { application_id: String(app._id), application_key: app.key };
    const shy = await account(app, person, { allowed_operations: ['MANUAL'] });
    const fine = await account(app, person);
    const tryWith = async (account_id: string) => simulatorRecordingService.start(String((await session(person, { ...base, account_id }))._id), {}, person);
    expect(await refusal(tryWith(String(shy._id)))).toMatchObject({ code: 'FORBIDDEN', reason: 'OPERATION_NOT_ALLOWED' });
    expect(await refusal(tryWith(newId()))).toMatchObject({ reason: 'OPERATION_NOT_ALLOWED' });
    expect(await tryWith(String(fine._id))).toMatchObject({ status: 'RECORDING' });
  });

  it('is the owner’s alone, and only on an open session', async () => {
    const doc = await open();
    expect(await refusal(simulatorRecordingService.start(String(doc._id), {}, admin()))).toMatchObject({ code: 'NOT_FOUND' });
    const ended = await open({ status: 'CLOSED' });
    expect(await refusal(simulatorRecordingService.start(String(ended._id), {}, person))).toMatchObject({ reason: 'SESSION_ENDED' });
  });

  it('is FAILED when the worker refuses, and leaves the session free', async () => {
    const doc = await open();
    workerAnswers(worker, { ...START, 'POST /sessions/:id/recordings': new WorkerRefusal('DISK_FULL', 'No room', 507) });
    expect(await refusal(simulatorRecordingService.start(String(doc._id), {}, person))).toMatchObject({ message: 'No room' });
    expect(await SimulatorRecordingModel.findOne().lean()).toMatchObject({ status: 'FAILED', error_code: 'START_FAILED', error_message: 'No room' });
    expect(await SimulatorSessionModel.findById(doc._id).lean()).toMatchObject({ recording_id: '' });
    workerAnswers(worker, { ...START, 'POST /sessions/:id/recordings': () => Promise.reject('no reason given') });
    await expect(simulatorRecordingService.start(String(doc._id), {}, person)).rejects.toBe('no reason given');
    expect(await SimulatorRecordingModel.findOne({ error_message: 'The recording could not start' })).not.toBeNull();
  });
});

describe('while it is being made', () => {
  it('pauses and resumes, keeping what the worker says', async () => {
    const { sessionId, id } = await started();
    workerAnswers(worker, {
      'POST /recordings/:id/pause': workerRecording({ state: 'PAUSED', pause_reason: 'SIGN_IN', duration_ms: 1_500 }),
      'POST /recordings/:id/resume': workerRecording({ state: 'RECORDING', duration_ms: 1_500 }),
    });
    expect(await simulatorRecordingService.pause(sessionId, person)).toMatchObject({ status: 'PAUSED', pause_reason: 'SIGN_IN', duration_ms: 1_500 });
    expect(await simulatorRecordingService.resume(sessionId, person)).toMatchObject({ status: 'RECORDING', pause_reason: '' });
    expect(calls(worker, 'POST', /pause$/)[0].path).toBe(`/recordings/${id}/pause`);
  });

  it('marks a chapter at this moment', async () => {
    const { sessionId } = await started();
    workerAnswers(worker, { 'POST /recordings/:id/markers': (body: { label: string }) => ({ at_ms: 900, label: body.label }) });
    expect(await simulatorRecordingService.marker(sessionId, { label: ' Sign in ' }, person)).toMatchObject({ markers: [{ at_ms: 900, label: 'Sign in' }] });
    expect(await refusal(simulatorRecordingService.marker(sessionId, { label: ' ' }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('refuses a session that is not being recorded, whose recording is gone, or that is somebody else’s', async () => {
    const free = String((await open())._id);
    const dangling = String((await open({ recording_id: newId() }))._id);
    for (const id of [free, dangling]) expect(await refusal(simulatorRecordingService.pause(id, person))).toMatchObject({ reason: 'NOT_RECORDING' });
    const { sessionId } = await started();
    for (const work of [simulatorRecordingService.pause, simulatorRecordingService.resume, simulatorRecordingService.stop, simulatorRecordingService.restart]) {
      expect(await refusal(work(sessionId, actor()))).toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('starts again with the same shape, and throws the first away', async () => {
    const { sessionId, id } = await started({ title: 'Take', preset: '720P', aspect: 'CUSTOM', width: 640, height: 1280, fps: 24 });
    workerAnswers(worker, { ...START, 'DELETE /recordings/:id': {} });
    const again = await simulatorRecordingService.restart(sessionId, person);
    expect(again).toMatchObject({ title: 'Take', preset: '720P', aspect: 'CUSTOM', width: 640, height: 1280, fps: 24, status: 'RECORDING' });
    expect(again.id).not.toBe(id);
    expect(await stored(id)).toMatchObject({ status: 'DELETED', error_code: 'RESTARTED', deleted_by_id: person.id });
    expect(await SimulatorSessionModel.findById(sessionId).lean()).toMatchObject({ recording_id: again.id });
  });
});

describe('stopping', () => {
  it('stores the whole file, frees the session and lets go of the worker’s copy', async () => {
    const { sessionId, id } = await started();
    during(ready({ markers: [{ at_ms: 5, label: 'Go' }], idle: [{ start_ms: 1, end_ms: 2 }] }));
    const made = await simulatorRecordingService.stop(sessionId, person);
    expect(made).toMatchObject({ status: 'READY', duration_ms: 9_500, width: 1080, height: 1920, codec: 'h264', size_bytes: VIDEO.length, checksum_sha256: sha256(VIDEO), markers: [{ at_ms: 5, label: 'Go' }], idle: [{ start_ms: 1, end_ms: 2 }] });
    expect(made.url).toContain('/simulator/media/');
    expect(made.poster_url).not.toBe('');
    const doc = await stored(id);
    expect(fs.readFileSync(String(vpsPathFromFileId(doc.file_id)))).toEqual(VIDEO);
    expect(doc.file_id).toMatch(/^vps-private:/);
    expect(fs.readFileSync(String(vpsPathFromFileId(doc.poster_file_id)), 'utf8')).toBe('poster');
    expect(await SimulatorSessionModel.findById(sessionId).lean()).toMatchObject({ recording_id: '' });
    expect(calls(worker, 'DELETE', /recordings/)).toHaveLength(1);
    expect(calls(worker, 'POST', /stop$/)[0].options.timeoutMs).toBe(180_000);
    expect((await events({ recording_id: id })).map((line) => line.type)).toEqual(['STARTED', 'STOPPED', 'READY']);
  });

  it('is ready though the worker could not delete its copy, and though it measured nothing', async () => {
    const { sessionId } = await started();
    during(ready({ facts: null, duration_ms: 777 }), { 'DELETE /recordings/:id': new Error('busy') });
    expect(await simulatorRecordingService.stop(sessionId, person)).toMatchObject({ status: 'READY', codec: '', duration_ms: 777, width: 1080, height: 2338 });
  });

  it('is still FINALIZING while the worker finishes, and FAILED when the worker says so', async () => {
    const { sessionId, id } = await started();
    during(workerRecording({ state: 'FINALIZING' }));
    expect(await simulatorRecordingService.stop(sessionId, person)).toMatchObject({ status: 'FINALIZING', url: '' });
    during(workerRecording({ state: 'FAILED', code: 'NO_FRAMES', message: 'Nothing was drawn' }));
    expect(await simulatorRecordingService.poll()).toBe(1);
    expect(await stored(id)).toMatchObject({ status: 'FAILED', error_code: 'NO_FRAMES', error_message: 'Nothing was drawn' });
    expect(await SimulatorSessionModel.findById(sessionId).lean()).toMatchObject({ recording_id: '' });
  });

  it('keeps nothing of a copy that did not arrive whole, and tries again at the next poll', async () => {
    const { sessionId, id } = await started();
    during(ready());
    serve(Buffer.from('the whole vid'));
    expect(await refusal(simulatorRecordingService.stop(sessionId, person))).toMatchObject({ code: 'CHECKSUM_MISMATCH' });
    expect(files()).toEqual([]);
    expect(await stored(id)).toMatchObject({ status: 'FINALIZING', file_id: '', collect_failures: 1 });
    serve();
    await simulatorRecordingService.poll();
    expect(await stored(id)).toMatchObject({ status: 'READY' });
  });

  it('keeps no video when its poster does not arrive, and is given up on after three tries', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const { sessionId, id } = await started();
    during(ready());
    fetchFile.mockImplementation(async (_kind: string, target: string) => {
      if (target.endsWith('/file')) return fileResponse(VIDEO);
      throw new Error('No poster');
    });
    await expect(simulatorRecordingService.stop(sessionId, person)).rejects.toThrow('No poster');
    await simulatorRecordingService.poll();
    expect(await stored(id)).toMatchObject({ status: 'FINALIZING', collect_failures: 2 });
    fetchFile.mockRejectedValue('no words');
    await simulatorRecordingService.poll();
    expect(await stored(id)).toMatchObject({ status: 'FAILED', error_code: 'COLLECT_FAILED', error_message: 'The file could not be stored' });
    expect(files()).toEqual([]);
    expect(await SimulatorSessionModel.findById(sessionId).lean()).toMatchObject({ recording_id: '' });
    expect(await simulatorRecordingService.poll()).toBe(0);
    warn.mockRestore();
  });

  it('is LOST, not retried, when the worker let go of the file itself', async () => {
    const { id } = await started();
    during(ready());
    fetchFile.mockRejectedValue(new WorkerRefusal('NOT_FOUND', 'gone', 404));
    await simulatorRecordingService.poll();
    expect(await stored(id)).toMatchObject({ status: 'FAILED', error_code: 'LOST', collect_failures: 0 });
  });

  it('stores the file once when a stop and a poll arrive together', async () => {
    const { sessionId, id } = await started();
    during(ready());
    await Promise.all([simulatorRecordingService.stop(sessionId, person), simulatorRecordingService.poll(), simulatorRecordingService.poll()]);
    expect(await stored(id)).toMatchObject({ status: 'READY' });
    expect(files()).toHaveLength(2);
    expect(fetchFile).toHaveBeenCalledTimes(2);
  });

  it('puts every press where it is in the file, bars included', async () => {
    const { sessionId } = await started({ aspect: '1:1' });
    const press = { at_ms: 10, type: 'CLICK', actor: 'HUMAN' as const, x: 0, y: 0.5, label: 'Join' };
    during(workerRecording({ interactions: [press, { ...press, x: 1 }] }));
    const { interactions } = await simulatorRecordingService.stop(sessionId, person);
    const bar = (1 - 1170 / 2532) / 2;
    expect(interactions[0].x).toBeCloseTo(bar);
    expect(interactions[1].x).toBeCloseTo(1 - bar);
    expect(interactions[0].y).toBeCloseTo(0.5);
  });
});

describe('the poll', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => warn.mockRestore());

  it('follows only what is being made', async () => {
    await recording(person);
    await recording(person, { status: 'DELETED' });
    expect(await simulatorRecordingService.poll()).toBe(0);
    expect(worker).not.toHaveBeenCalled();
  });

  it('calls a recording the worker no longer has LOST, and frees its session', async () => {
    const { sessionId, id } = await started();
    during(new WorkerRefusal('NOT_FOUND', 'gone', 404));
    await simulatorRecordingService.poll();
    expect(await stored(id)).toMatchObject({ status: 'FAILED', error_code: 'LOST' });
    expect(await SimulatorSessionModel.findById(sessionId).lean()).toMatchObject({ recording_id: '' });
  });

  it('does not call one lost that was finished while the worker was being asked', async () => {
    const { id } = await started();
    during(workerRecording(), {
      'GET /recordings/:id': async () => {
        await SimulatorRecordingModel.updateOne({ _id: id }, { status: 'READY' });
        throw new WorkerRefusal('NOT_FOUND', 'collected', 404);
      },
    });
    await simulatorRecordingService.poll();
    expect(await stored(id)).toMatchObject({ status: 'READY', error_code: '' });
  });

  it('waits for a worker that did not answer', async () => {
    const { id } = await started();
    during(new Error('timeout'));
    await simulatorRecordingService.poll();
    expect(await stored(id)).toMatchObject({ status: 'RECORDING' });
    expect(warn).toHaveBeenCalledWith('simulator', 'recordings', expect.objectContaining({ recording: id }));
  });
});

describe('a finished recording', () => {
  it('is seen by its owner, by everybody once shared, and by whoever runs the simulator', async () => {
    const mine = String((await recording(person))._id);
    const other = actor();
    expect(await simulatorRecordingService.get(mine, person)).toMatchObject({ id: mine });
    expect(await refusal(simulatorRecordingService.get(mine, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect((await recordingsTable(null, other)).total).toBe(0);
    expect(await simulatorRecordingService.get(mine, admin())).toMatchObject({ id: mine });
    expect(await simulatorRecordingService.update(mine, { title: 'New name', shared: true }, person)).toMatchObject({ title: 'New name', shared: true });
    expect(await simulatorRecordingService.get(mine, other)).toMatchObject({ id: mine });
    expect((await recordingsTable({ search: 'New' }, other)).rows).toHaveLength(1);
    expect(await refusal(simulatorRecordingService.update(mine, { title: 'Taken', shared: false }, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorRecordingService.remove(mine, other))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await simulatorRecordingService.update(mine, { title: 'By admin', shared: false }, admin())).toMatchObject({ title: 'By admin' });
    expect(await refusal(simulatorRecordingService.update(mine, { title: 'x', shared: false }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });

  it('is judged by its own size when what was painted is not known', async () => {
    expect(await toRecordingPub(await recording(person, { native_width: 0, native_height: 0 }))).toMatchObject({ upscaled: false, privacy_reviewer_name: '', finished_at: null });
  });

  it('is downloaded under its title, and the download is written down', async () => {
    const mine = await recording(person, { title: 'Join: a pod!', file_id: 'vps-private:a.mp4' });
    const got = await simulatorRecordingService.download(String(mine._id), person);
    expect(got).toMatchObject({ file_name: 'Join a pod.mp4', url: expect.stringMatching(/\/simulator\/media\/.+\?download=1$/) });
    expect((await events({ type: 'DOWNLOADED' }))[0]).toMatchObject({ actor_id: person.id, recording_id: String(mine._id) });
    const hindi = await recording(person, { title: 'जुड़ें' });
    expect((await simulatorRecordingService.download(String(hindi._id), person)).file_name).toBe('recording.mp4');
    const making = await recording(person, { status: 'RECORDING' });
    expect(await refusal(simulatorRecordingService.download(String(making._id), person))).toMatchObject({ reason: 'NOT_READY' });
    expect(await refusal(simulatorRecordingService.download(String(mine._id), actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps who said it shows nothing it should not', async () => {
    const mine = String((await recording(person, { shared: true }))._id);
    const reviewer = actor();
    expect(await simulatorRecordingService.review(mine, { status: 'REJECTED', note: 'A phone number' }, reviewer)).toMatchObject({ privacy_status: 'REJECTED', privacy_note: 'A phone number', privacy_reviewed_at: expect.any(String) });
    expect((await events({ type: 'PRIVACY_REVIEWED' }))[0]).toMatchObject({ result: 'DENIED', actor_id: reviewer.id });
    expect(await simulatorRecordingService.review(mine, { status: 'APPROVED' }, reviewer)).toMatchObject({ privacy_status: 'APPROVED', privacy_note: '' });
    expect(await stored(mine)).toMatchObject({ privacy_reviewer_id: reviewer.id });
    expect(await refusal(simulatorRecordingService.review(mine, { status: 'PENDING' }, reviewer))).toMatchObject({ code: 'BAD_USER_INPUT' });
    const making = String((await recording(person, { status: 'FINALIZING' }))._id);
    expect(await refusal(simulatorRecordingService.review(making, { status: 'APPROVED' }, person))).toMatchObject({ reason: 'NOT_READY' });
  });

  it('is reviewed by another person: never an AI, and by its owner only when that is allowed', async () => {
    const mine = String((await recording(person, { shared: true }))._id);
    const approve = (who: typeof person, id = mine) => simulatorRecordingService.review(id, { status: 'APPROVED' }, who);
    expect(await refusal(approve(asAi(actor())))).toMatchObject({ code: 'FORBIDDEN', reason: 'HUMAN_ONLY' });
    expect(await refusal(approve(asAi(actor({ roles: ['SUPER_ADMIN'] }))))).toMatchObject({ reason: 'HUMAN_ONLY' });
    expect(await refusal(approve(person))).toMatchObject({ code: 'FORBIDDEN', reason: 'OWN_RECORDING' });
    expect((await stored(mine)).privacy_status).toBe('PENDING');
    const owner = actor({ roles: ['SUPER_ADMIN'] });
    expect(await approve(owner, String((await recording(owner))._id))).toMatchObject({ privacy_status: 'APPROVED' });
    await settings({ publishing: { separate_approver: false } });
    expect(await approve(person)).toMatchObject({ privacy_status: 'APPROVED' });
  });

  it('takes a voice note from a sound the person uploaded themselves', async () => {
    const mine = String((await recording(person))._id);
    const media = (over: Record<string, unknown> = {}) =>
      MediaFileModel.create({ store: 'IMAGEKIT', url: 'https://ik.imagekit.io/a.webm', file_id: newId(), mime_type: 'audio/webm', uploaded_by_id: person.id, ...over });
    const add = async (over?: Record<string, unknown>) => simulatorRecordingService.addVoiceNote(mine, { media_id: String((await media(over))._id), at_ms: 500, note: 'Here' }, person);
    expect((await add()).voice_notes).toMatchObject([{ at_ms: 500, note: 'Here' }]);
    expect(await refusal(add({ mime_type: 'image/png' }))).toMatchObject({ field: 'media_id' });
    expect(await refusal(add({ uploaded_by_id: newId() }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(add({ status: 'DELETED' }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(simulatorRecordingService.addVoiceNote(mine, { media_id: newId(), at_ms: -1 }, person))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

describe('removing', () => {
  const kept = (name: string): string => {
    fs.writeFileSync(path.join(dirs.privateDir, name), name);
    return `vps-private:${name}`;
  };

  it('deletes the files and hides the recording; the row stays', async () => {
    const mine = await recording(person, { file_id: kept('a.mp4'), poster_file_id: kept('a.jpg') });
    expect(await simulatorRecordingService.remove(String(mine._id), person)).toBe(true);
    expect(files()).toEqual([]);
    expect(await stored(String(mine._id))).toMatchObject({ status: 'DELETED', file_id: '', poster_file_id: '', deleted_by_id: person.id });
    expect(await refusal(simulatorRecordingService.get(String(mine._id), admin()))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await events({ type: 'DELETED' })).toHaveLength(1);
  });

  it('refuses one that is being made, and may remove one that failed', async () => {
    const making = await recording(person, { status: 'RECORDING' });
    expect(await refusal(simulatorRecordingService.remove(String(making._id), person))).toMatchObject({ reason: 'RECORDING' });
    const failed = await recording(person, { status: 'FAILED' });
    expect(await simulatorRecordingService.remove(String(failed._id), admin())).toBe(true);
  });

  it('removes the originals whose time is up, and only those', async () => {
    const now = new Date();
    const past = new Date(now.getTime() - 1);
    const old = await recording(person, { file_id: kept('old.mp4'), retention_until: past });
    const oldFailed = await recording(person, { status: 'FAILED', retention_until: past });
    const making = await recording(person, { status: 'RECORDING', retention_until: past });
    const fresh = await recording(person, { file_id: kept('new.mp4') });
    expect(await simulatorRecordingService.expire(now)).toBe(2);
    expect(files()).toEqual(['new.mp4']);
    expect(await stored(String(old._id))).toMatchObject({ status: 'DELETED', deleted_by_id: '' });
    expect(await stored(String(oldFailed._id))).toMatchObject({ status: 'DELETED' });
    expect(await stored(String(making._id))).toMatchObject({ status: 'RECORDING' });
    expect(await stored(String(fresh._id))).toMatchObject({ status: 'READY' });
    expect(await simulatorRecordingService.expire()).toBe(0);
  });
});

describe('an AI', () => {
  it('may record its own person’s session', async () => {
    const doc = await open({ mode: 'AI', control: 'AI' });
    expect(await simulatorRecordingService.start(String(doc._id), {}, asAi(person))).toMatchObject({ owner_id: person.id });
    expect((await events({ type: 'STARTED' }))[0]).toMatchObject({ actor_kind: 'AI' });
  });

  it('controls no recording after a person took over', async () => {
    const free = await open({ mode: 'HYBRID', control: 'HUMAN' });
    const { sessionId } = await started({}, { mode: 'HYBRID', control: 'HUMAN' });
    worker.mockReset();
    const ai = asAi(person);
    const controls = [
      () => simulatorRecordingService.start(String(free._id), {}, ai),
      () => simulatorRecordingService.pause(sessionId, ai),
      () => simulatorRecordingService.resume(sessionId, ai),
      () => simulatorRecordingService.marker(sessionId, { label: 'Go' }, ai),
      () => simulatorRecordingService.stop(sessionId, ai),
      () => simulatorRecordingService.restart(sessionId, ai),
    ];
    for (const control of controls) expect(await refusal(control())).toMatchObject({ code: 'CONFLICT', reason: 'HUMAN_CONTROL' });
    expect(worker).not.toHaveBeenCalled();
  });
});
