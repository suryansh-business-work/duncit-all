import fs from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { privateFolder } from '@modules/platform/upload/uploadFolder';
import { MediaFileModel, type IMediaFile } from '@modules/platform/uploadedFile/uploadedFile.model';
import { SimulatorSessionModel } from '../../sessions/simulatorSession.model';
import { simulatorStepsService } from '../../sessions/simulatorSteps';
import { clearSimulatorSettings } from '../../settings/simulatorSettings.store';
import { workerBytes, workerJson } from '../../worker/simulatorWorker.client';
import { actor, admin, asAi, calls, info, newId, refusal, session, settings, useMediaDirs, workerAnswers } from '../support/simulator.studio-support';

jest.mock('../../worker/simulatorWorker.client', () => ({
  ...jest.requireActual('../../worker/simulatorWorker.client'),
  workerJson: jest.fn(),
  workerBytes: jest.fn(),
}));

const worker = workerJson as jest.Mock;
const bytes = workerBytes as jest.Mock;
const person = actor();
const ai = asAi(person);
const dirs = useMediaDirs();

const done = (count: number, ok = true) => ({
  results: Array.from({ length: count }, (_, index) => ({ index, action: 'CLICK', ok, duration_ms: 5, code: ok ? '' : 'NOT_VISIBLE', message: '' })),
  info: info({ url: 'https://mstaging.duncit.com/after', title: 'After' }),
});

const click = { action: 'CLICK', target: { role: 'button', name: 'Join', exact: null } };
const run = async (who = person, steps: unknown[] = [click], over: Parameters<typeof session>[1] = {}) =>
  simulatorStepsService.run(String((await session(person, over))._id), steps, who);

beforeEach(() => {
  clearSimulatorSettings();
  worker.mockReset();
  bytes.mockReset();
  workerAnswers(worker, { 'POST /sessions/:id/steps': (body: { steps: unknown[] }) => done(body.steps.length) });
});

describe('running steps', () => {
  it('sends only the fields that were filled, and keeps where the page ended up', async () => {
    const doc = await session(person);
    const steps = [click, { action: 'SCROLL', dx: 0, dy: 300, target: null }, { action: 'WAIT_FOR', ms: 1_000, timeout_ms: 20_000 }];
    const outcome = await simulatorStepsService.run(String(doc._id), steps, person);
    expect(outcome).toMatchObject({ ok: true, session: { title: 'After' } });
    const [{ body, options }] = calls(worker, 'POST', /steps$/);
    expect(body).toEqual({
      actor: 'HUMAN',
      steps: [
        { action: 'CLICK', target: { role: 'button', name: 'Join' } },
        { action: 'SCROLL', dx: 0, dy: 300 },
        { action: 'WAIT_FOR', ms: 1_000, timeout_ms: 20_000 },
      ],
    });
    // The margin, two steps at their default and the third at its own time.
    expect(options.timeoutMs).toBe(15_000 + 12_000 + 12_000 + 20_000 + 1_000);
    const kept = await SimulatorSessionModel.findById(doc._id).lean();
    expect(kept).toMatchObject({ url: 'https://mstaging.duncit.com/after', title: 'After', ai_steps: 0 });
    expect(kept?.last_activity_at.getTime()).toBeGreaterThan(doc.last_activity_at.getTime());
  });

  it('never waits for more than five minutes', async () => {
    await run(person, Array.from({ length: 40 }, () => ({ ...click, timeout_ms: 60_000 })));
    expect(calls(worker, 'POST', /steps$/)[0].options.timeoutMs).toBe(300_000);
  });

  it('is not ok when a step failed or the worker stopped before the last', async () => {
    workerAnswers(worker, { 'POST /sessions/:id/steps': done(1, false) });
    expect((await run()).ok).toBe(false);
    workerAnswers(worker, { 'POST /sessions/:id/steps': done(1) });
    expect((await run(person, [click, click])).ok).toBe(false);
  });

  it('refuses a wrong step before anything is sent', async () => {
    expect(await refusal(run(person, [{ action: 'FILL', target: { name: 'City' } }]))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'steps.0.value' });
    expect(await refusal(run(person, [{ action: 'RUN_CODE' }]))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(worker).not.toHaveBeenCalled();
  });

  it('runs on a person’s own open session only, administrators included', async () => {
    expect(await refusal(run(actor()))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(run(admin()))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(run(person, [click], { status: 'CLOSED' }))).toMatchObject({ reason: 'SESSION_ENDED' });
    expect(await refusal(simulatorStepsService.run('nope', [click], person))).toMatchObject({ code: 'NOT_FOUND' });
    expect(worker).not.toHaveBeenCalled();
  });
});

describe('control', () => {
  it.each([
    ['an AI after a person took over', ai, { mode: 'HYBRID', control: 'HUMAN' }, 'HUMAN_CONTROL'],
    ['an AI while a person finishes signing in', ai, { mode: 'AI', control: 'AI', status: 'AUTHENTICATION_REQUIRED' }, 'AUTHENTICATION_REQUIRED'],
    ['a person while AI has a shared session', person, { mode: 'HYBRID', control: 'AI' }, 'AI_CONTROL'],
  ] as const)('refuses %s', async (_name, who, over, reason) => {
    expect(await refusal(run(who, [click], over))).toMatchObject({ code: 'CONFLICT', reason });
    expect(worker).not.toHaveBeenCalled();
  });

  it('lets a person act while a sign-in waits for them, and in an AI session they started', async () => {
    expect((await run(person, [click], { status: 'AUTHENTICATION_REQUIRED' })).ok).toBe(true);
    expect((await run(person, [click], { mode: 'AI', control: 'AI' })).ok).toBe(true);
  });

  it('stops an AI when AI is switched off', async () => {
    await settings({ automation: { ai_enabled: false } });
    expect(await refusal(run(ai, [click], { mode: 'AI', control: 'AI' }))).toMatchObject({ reason: 'AI_DISABLED' });
  });

  it('counts an AI’s steps, and stops it at the limit', async () => {
    await settings({ automation: { max_ai_steps_per_session: 3 } });
    const id = String((await session(person, { mode: 'AI', control: 'AI', ai_steps: 1 }))._id);
    expect((await simulatorStepsService.run(id, [click, click], ai)).ok).toBe(true);
    expect(await SimulatorSessionModel.findById(id).lean()).toMatchObject({ ai_steps: 3 });
    expect(await refusal(simulatorStepsService.run(id, [click], ai))).toMatchObject({ reason: 'AI_STEP_LIMIT' });
    expect(calls(worker, 'POST', /steps$/)).toHaveLength(1);
  });
});

describe('looking at the page', () => {
  it('gives the owner a snapshot, and nobody else', async () => {
    const id = String((await session(person))._id);
    workerAnswers(worker, { 'GET /sessions/:id/snapshot': { url: 'u', title: 't', snapshot: '- button "Join"', truncated: false } });
    expect(await simulatorStepsService.snapshot(id, person)).toMatchObject({ snapshot: '- button "Join"' });
    expect(await refusal(simulatorStepsService.snapshot(id, admin()))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('gives a picture at the size asked for, to whoever may see the session', async () => {
    const id = String((await session(person))._id);
    bytes.mockResolvedValue(Buffer.from('png'));
    expect(String(await simulatorStepsService.screenshot(id, person))).toBe('png');
    await simulatorStepsService.screenshot(id, admin(), true);
    expect(bytes.mock.calls).toEqual([
      ['browser', `/sessions/${id}/screenshot?scale=css`],
      ['browser', `/sessions/${id}/screenshot?scale=device`],
    ]);
    expect(await refusal(simulatorStepsService.screenshot(id, actor()))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('the network profile', () => {
  it('changes in the browser and on the session', async () => {
    const id = String((await session(person))._id);
    workerAnswers(worker, { 'POST /sessions/:id/network': info() });
    expect(await simulatorStepsService.setNetwork(id, 'SLOW_3G', person)).toMatchObject({ title: 'Home' });
    expect(calls(worker, 'POST', /network$/)[0].body).toEqual({ profile: 'SLOW_3G' });
    expect(await SimulatorSessionModel.findById(id).lean()).toMatchObject({ network_profile: 'SLOW_3G' });
  });

  it('is not an AI’s to change after a person took over, nor somebody else’s', async () => {
    const id = String((await session(person, { mode: 'HYBRID', control: 'HUMAN' }))._id);
    expect(await refusal(simulatorStepsService.setNetwork(id, 'OFFLINE', ai))).toMatchObject({ reason: 'HUMAN_CONTROL' });
    expect(await refusal(simulatorStepsService.setNetwork(id, 'OFFLINE', actor()))).toMatchObject({ code: 'NOT_FOUND' });
    expect(worker).not.toHaveBeenCalled();
  });
});

describe('a file for an UPLOAD step', () => {
  const drain = async (stream: Readable): Promise<string> => Buffer.concat(await stream.toArray()).toString();
  const sent: { path: string; content: string }[] = [];
  let remote: jest.SpyInstance;

  beforeEach(() => {
    sent.length = 0;
    remote = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('nothing was to be fetched'));
    worker.mockImplementation(async (_kind: string, target: string, options: { stream: Readable; body: { steps: unknown[] } }) => {
      if (target.endsWith('/steps')) return done(options.body.steps.length);
      sent.push({ path: target, content: await drain(options.stream) });
      return { file: 'spool-1' };
    });
  });

  afterEach(() => remote.mockRestore());

  const media = (over: Partial<IMediaFile> = {}) =>
    MediaFileModel.create({
      store: 'IMAGEKIT',
      url: 'https://ik.imagekit.io/duncit/a.jpg',
      file_id: newId(),
      file_name: 'a.jpg',
      folder: '/production/uploads',
      mime_type: 'image/jpeg',
      size_bytes: 10,
      uploaded_by_id: person.id,
      ...over,
    });

  const upload = async (mediaId: string, who = person) => run(who, [{ action: 'UPLOAD', target: { label: 'Photo' }, media_id: mediaId }], who.kind === 'AI' ? { mode: 'AI', control: 'AI' } : {});

  const onDisk = (name: string, content: string, visibility: 'PUBLIC' | 'PRIVATE'): string => {
    fs.writeFileSync(path.join(visibility === 'PRIVATE' ? dirs.privateDir : dirs.publicDir, name), content);
    return `${visibility === 'PRIVATE' ? 'vps-private' : 'vps'}:${name}`;
  };

  it('is sent to the session under a safe name, and named in the step', async () => {
    remote.mockResolvedValue(new Response('picture'));
    const doc = await media({ file_name: '..photo of me/नाम.jpg' });
    expect((await upload(String(doc._id))).ok).toBe(true);
    expect(remote).toHaveBeenCalledWith(doc.url, expect.anything());
    expect(sent).toEqual([{ path: expect.stringMatching(/\/files\/photo_of_me_\.jpg$/), content: 'picture' }]);
    expect(calls(worker, 'POST', /steps$/)[0].body.steps).toEqual([{ action: 'UPLOAD', target: { label: 'Photo' }, file: 'spool-1' }]);
  });

  it('has a name even when its own leaves nothing', async () => {
    remote.mockResolvedValue(new Response('x'));
    await upload(String((await media({ file_name: '...' }))._id));
    expect(sent[0].path).toMatch(/\/files\/file$/);
  });

  it('is read from this server’s own disk when it is kept there', async () => {
    const file_id = onDisk('kept.txt', 'from disk', 'PRIVATE');
    await upload(String((await media({ store: 'VPS', file_id, visibility: 'PRIVATE' }))._id));
    expect(sent[0].content).toBe('from disk');
    expect(remote).not.toHaveBeenCalled();
  });

  it('is nobody’s but its uploader’s when it is private, by its own setting or its folder’s', async () => {
    const theirs = actor();
    const hidden = await media({ visibility: 'PRIVATE', uploaded_by_id: theirs.id });
    const evidence = await media({ folder: privateFolder(theirs.id, 'bank_proof'), uploaded_by_id: theirs.id });
    expect(await refusal(upload(String(hidden._id)))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(upload(String(evidence._id)))).toMatchObject({ code: 'NOT_FOUND' });
    expect(sent).toEqual([]);
    expect(remote).not.toHaveBeenCalled();
    remote.mockResolvedValue(new Response('mine'));
    await upload(String((await media({ visibility: 'PRIVATE' }))._id));
    expect(sent[0].content).toBe('mine');
  });

  it('is refused over 50 MB, and allowed at exactly that', async () => {
    const limit = 50 * 1024 * 1024;
    expect(await refusal(upload(String((await media({ size_bytes: limit + 1 }))._id)))).toMatchObject({ field: 'media_id' });
    remote.mockResolvedValue(new Response('big'));
    expect((await upload(String((await media({ size_bytes: limit }))._id))).ok).toBe(true);
  });

  it('is not found when it was deleted, is not on disk, has no name in the store, or cannot be fetched', async () => {
    remote.mockResolvedValueOnce(new Response('no', { status: 404 })).mockResolvedValueOnce(new Response(null));
    const missing = [
      newId(),
      String((await media({ status: 'DELETED' }))._id),
      String((await media({ store: 'VPS', file_id: 'vps:gone.txt' }))._id),
      String((await media({ store: 'VPS', file_id: 'app-builds/x.apk' }))._id),
      String((await media())._id),
      String((await media())._id),
    ];
    for (const id of missing) expect(await refusal(upload(id))).toMatchObject({ code: 'NOT_FOUND' });
    expect(sent).toEqual([]);
    expect(calls(worker, 'POST', /steps$/)).toHaveLength(0);
  });
});
