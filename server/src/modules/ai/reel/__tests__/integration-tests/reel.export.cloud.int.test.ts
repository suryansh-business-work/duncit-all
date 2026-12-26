import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { dispatchWorkflow, githubRepoConfig, listWorkflowRuns, requireGithubRepoConfig, type WorkflowRun } from '@utils/github-actions';
import { startClusterJob } from '@utils/clusterJob';
import { emptySpec, type ReelSpec } from '../../reel.edit';
import {
  assetIdsInSpec,
  reconcileCloudRuns,
  requestCloudExport,
  startReelRenderWatchdog,
  TOKEN_TTL_MS,
  runnerComplete,
  runnerExport,
  runnerFail,
  runnerJob,
  runnerProgress,
  runnerUpload,
} from '../../reel.export.cloud';
import { ReelExportModel } from '../../reel.export.model';
import { ReelProjectModel } from '../../reel.model';
import { reelService } from '../../reel.service';
import { CLOUD_QUEUE_MS } from '../../reel.export.service';

const mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-cloud-'));

jest.mock('@modules/platform/upload/buildArtifactStore', () => ({
  artifactsRoot: () => mockRoot,
  servedFileUrl: async (folder: string, name: string) => `https://api.test/app-builds/${folder}/${name}`,
}));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://api.test/' }) }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@utils/github-actions', () => ({
  dispatchWorkflow: jest.fn(),
  githubRepoConfig: jest.fn(),
  listWorkflowRuns: jest.fn(),
  requireGithubRepoConfig: jest.fn(),
}));
jest.mock('@utils/clusterJob', () => ({ startClusterJob: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../reel.media', () => ({
  reelMediaLinks: async () => ({ media: (id: string) => `media:${id}`, thumbnail: (id: string) => `thumb:${id}` }),
}));

const mockDispatch = dispatchWorkflow as jest.Mock;
const mockConfig = requireGithubRepoConfig as jest.Mock;
const mockOptionalConfig = githubRepoConfig as jest.Mock;
const mockRuns = listWorkflowRuns as jest.Mock;
const mockEnv = getRuntimeEnvValue as jest.Mock;

const ACTOR = { id: 'user-1', email: 'reels@duncit.com' };
const CFG = { token: 't', owner: 'duncit', repo: 'duncit-all' };
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

const scene = (id: string, asset_id: string, overlays: { asset_id: string }[] = []) => ({ id, asset_id, duration_ms: 2000, overlays });

/** A reel with one scene on footage `a1`, ready to render. */
async function renderableReel() {
  const reel = await reelService.create({ name: 'Jam Night: Recap!' }, ACTOR);
  const assets = [{ id: 'a1', kind: 'IMAGE', source: 'UPLOAD', name: 'a1.png', url: 'https://ik.imagekit.io/duncit/a1.png' }];
  await ReelProjectModel.updateOne({ _id: reel.id }, { $set: { assets, spec: { ...emptySpec(), scenes: [scene('s1', 'a1')] } } });
  return reel;
}

/** Request a render and keep the token the workflow was handed. */
async function requested(input?: { muted?: boolean; scale?: number }) {
  const reel = await renderableReel();
  const pub = await requestCloudExport(reel.id, input, ACTOR);
  const token: string = mockDispatch.mock.calls.at(-1)[3].render_token;
  return { reel, pub, token, doc: await ReelExportModel.findById(pub.id).orFail() };
}

beforeEach(() => {
  mockDispatch.mockReset().mockResolvedValue(undefined);
  mockConfig.mockReset().mockResolvedValue(CFG);
  mockOptionalConfig.mockReset().mockResolvedValue(CFG);
  mockRuns.mockReset().mockResolvedValue([]);
  mockEnv.mockReset().mockResolvedValue(' rem-key ');
  jest.spyOn(fs.promises, 'statfs').mockResolvedValue({ bsize: 1024, bavail: 50 * 1024 * 1024, blocks: 100 * 1024 * 1024 } as fs.StatsFs);
  delete process.env.APP_ENV;
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(() => {
  fs.rmSync(mockRoot, { recursive: true, force: true });
});

describe('assetIdsInSpec', () => {
  it('names every asset the edit draws or plays, once each', () => {
    // Only the asset references matter to this function, so the fixture carries only those.
    const spec = {
      ...emptySpec(),
      scenes: [scene('s1', 'a1', [{ asset_id: 'o1' }]), scene('s2', '', [{ asset_id: 'o1' }]), scene('s3', 'a1')],
      music: { asset_id: 'm1', volume: 1, start_ms: 0 },
      voiceover: { asset_id: 'v1', volume: 1 },
      brand: { ...emptySpec().brand, watermark_asset_id: 'w1' },
    } as unknown as ReelSpec;
    expect(assetIdsInSpec(spec).sort()).toEqual(['a1', 'm1', 'o1', 'v1', 'w1']);
    expect(assetIdsInSpec(emptySpec())).toEqual([]);
  });
});

describe('requestCloudExport', () => {
  it('writes a QUEUED record, then dispatches the render on main with a one-time token kept only as its hash', async () => {
    const { pub, token, doc } = await requested({ muted: true, scale: 0.5 });
    expect(pub).toMatchObject({ engine: 'CLOUD', status: 'QUEUED', file_name: 'jam-night-recap.mp4', video_codec: 'h264', muted: true, scale: 0.5, width: 540, height: 960 });
    expect(mockDispatch).toHaveBeenCalledWith(CFG, 'reel-render.yml', 'main', { export_id: pub.id, api_url: 'https://api.test', render_token: token, attempt: '1' });
    expect(token).toMatch(/^[\da-f]{64}$/);
    const stored = await ReelExportModel.findById(doc._id).select('+render_token_hash').orFail();
    expect(stored.render_token_hash).toBe(sha256(token));
    expect(JSON.stringify(pub)).not.toContain(token);
  });

  it('renders staging’s code when the staging server asks', async () => {
    process.env.APP_ENV = 'staging';
    await requested();
    expect(mockDispatch.mock.calls[0][2]).toBe('staging');
  });

  it('refuses a reel with no scenes and a size out of range, starting nothing', async () => {
    const empty = await reelService.create({ name: 'Empty' }, ACTOR);
    await expect(requestCloudExport(empty.id, null, ACTOR)).rejects.toMatchObject({ message: 'Add at least one scene before exporting.' });
    const reel = await renderableReel();
    await expect(requestCloudExport(reel.id, { scale: 3 }, ACTOR)).rejects.toMatchObject({ message: 'The export size is out of range.' });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('allows one cloud render per reel at a time', async () => {
    const { reel } = await requested();
    await expect(requestCloudExport(reel.id, null, ACTOR)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('still counts a render queued for over an hour as running, until its queue limit', async () => {
    const { reel, doc } = await requested();
    const queuedFor = (ms: number) =>
      ReelExportModel.collection.updateOne({ _id: doc._id }, { $set: { dispatched_at: new Date(Date.now() - ms), updated_at: new Date(Date.now() - ms) } });
    await queuedFor(90 * 60_000);
    await expect(requestCloudExport(reel.id, null, ACTOR)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    await queuedFor(CLOUD_QUEUE_MS + 60_000);
    await expect(requestCloudExport(reel.id, null, ACTOR)).resolves.toMatchObject({ status: 'QUEUED' });
  });

  it('gives the token a life longer than the queue limit', async () => {
    const before = Date.now();
    const { doc } = await requested();
    expect(doc.render_token_expires_at!.getTime() - before).toBeGreaterThanOrEqual(TOKEN_TTL_MS);
    expect(TOKEN_TTL_MS).toBeGreaterThan(CLOUD_QUEUE_MS);
    expect(doc.dispatched_at!.getTime()).toBeGreaterThanOrEqual(before);
    expect(doc.dispatch_attempt).toBe(1);
  });

  it('keeps the record as FAILED with GitHub’s reason when the dispatch is refused', async () => {
    mockDispatch.mockRejectedValue(new Error('Workflow does not have workflow_dispatch trigger'));
    const reel = await renderableReel();
    await expect(requestCloudExport(reel.id, null, ACTOR)).rejects.toMatchObject({ extensions: { code: 'DISPATCH_FAILED' } });
    const [failed] = await ReelExportModel.find({ project_id: reel.id });
    expect(failed).toMatchObject({ status: 'FAILED', error: 'Workflow does not have workflow_dispatch trigger' });
  });

  it('gives a refusal with no message its own words', async () => {
    mockDispatch.mockRejectedValue('nope');
    const reel = await renderableReel();
    await expect(requestCloudExport(reel.id, null, ACTOR)).rejects.toMatchObject({ message: 'The cloud render could not start: GitHub refused to start the render.' });
  });

  it('writes nothing when GitHub is not configured', async () => {
    mockConfig.mockRejectedValue(new Error('GitHub is not configured.'));
    const reel = await renderableReel();
    await expect(requestCloudExport(reel.id, null, ACTOR)).rejects.toThrow('GitHub is not configured.');
    expect(await ReelExportModel.countDocuments()).toBe(0);
  });
});

describe('the runner’s side', () => {
  it('opens the export only with its own unexpired token, while it is still going', async () => {
    const { pub, token } = await requested();
    await expect(runnerExport(pub.id, token)).resolves.toMatchObject({ status: 'QUEUED' });
    await expect(runnerExport(pub.id, 'f'.repeat(64))).resolves.toBeNull();
    await expect(runnerExport(pub.id, 'short')).resolves.toBeNull();
    await expect(runnerExport(pub.id, '')).resolves.toBeNull();
    await expect(runnerExport('not-an-id', token)).resolves.toBeNull();
    await ReelExportModel.updateOne({ _id: pub.id }, { $set: { render_token_expires_at: new Date(Date.now() - 1000) } });
    await expect(runnerExport(pub.id, token)).resolves.toBeNull();
  });

  it('never opens a browser export or a finished one', async () => {
    const { pub, token } = await requested();
    await ReelExportModel.updateOne({ _id: pub.id }, { $set: { status: 'CANCELLED' } });
    await expect(runnerExport(pub.id, token)).resolves.toBeNull();
    await ReelExportModel.updateOne({ _id: pub.id }, { $set: { status: 'RENDERING', engine: 'BROWSER' } });
    await expect(runnerExport(pub.id, token)).resolves.toBeNull();
  });

  it('hands the runner the reel, the assets to fetch and the licence, and marks it RENDERING', async () => {
    const { doc } = await requested({ muted: true });
    const job = await runnerJob(doc);
    expect(job).toMatchObject({ file_name: 'jam-night-recap.mp4', muted: true, scale: 1, license_key: 'rem-key', used_asset_ids: ['a1'] });
    expect(job.project.spec.scenes).toHaveLength(1);
    expect(job.project.assets[0]).toMatchObject({ id: 'a1', url: 'https://ik.imagekit.io/duncit/a1.png' });
    await expect(ReelExportModel.findById(doc._id).orFail()).resolves.toMatchObject({ status: 'RENDERING' });
  });

  it('runs with no licence configured', async () => {
    mockEnv.mockResolvedValue(undefined);
    const { doc } = await requested();
    await expect(runnerJob(doc)).resolves.toMatchObject({ license_key: '' });
  });

  it('keeps progress in range, takes only a GitHub run link, and moves the record’s clock', async () => {
    const { doc } = await requested();
    await ReelExportModel.collection.updateOne({ _id: doc._id }, { $set: { updated_at: new Date(0) } });
    await runnerProgress(doc, { progress: 1.7, run_url: 'https://github.com/duncit/duncit-all/actions/runs/1', duration_ms: 15_000.4 });
    let now = await ReelExportModel.findById(doc._id).orFail();
    expect(now).toMatchObject({ progress: 1, run_url: 'https://github.com/duncit/duncit-all/actions/runs/1', duration_ms: 15_000 });
    expect(now.updated_at.getTime()).toBeGreaterThan(0);
    await runnerProgress(doc, { progress: 'half', run_url: 'https://evil.example/run', duration_ms: -5 });
    now = await ReelExportModel.findById(doc._id).orFail();
    expect(now).toMatchObject({ progress: 1, run_url: 'https://github.com/duncit/duncit-all/actions/runs/1', duration_ms: 15_000 });
  });

  it('uploads and completes the file under the person who asked for it', async () => {
    const { doc } = await requested();
    doc.status = 'RENDERING';
    await doc.save();
    const target = await runnerUpload(doc, 4);
    const stored = await ReelExportModel.findById(doc._id).orFail();
    fs.writeFileSync(path.join(mockRoot, 'reel-exports', stored.stored_name), 'mp4!');
    await expect(runnerComplete(stored)).resolves.toMatchObject({ status: 'READY', size_bytes: 4, download_url: expect.stringContaining('/app-builds/reel-exports/') });
    expect(target.upload_url).toBe('https://api.test/upload');
  });

  it('queues a render the network broke once more, with a new token the old one cannot open', async () => {
    const first = await requested();
    await runnerJob(first.doc);
    await runnerProgress(first.doc, { progress: 0.4, run_url: 'https://github.com/duncit/duncit-all/actions/runs/1' });
    first.doc.status = 'RENDERING';
    await runnerUpload(first.doc, 4);
    const partial = (await ReelExportModel.findById(first.doc._id).orFail()).stored_name;
    fs.writeFileSync(path.join(mockRoot, 'reel-exports', partial), 'half');

    await runnerFail(first.doc, 'fetch failed', true);

    const token: string = mockDispatch.mock.calls.at(-1)[3].render_token;
    expect(mockDispatch).toHaveBeenLastCalledWith(CFG, 'reel-render.yml', 'main', { export_id: first.pub.id, api_url: 'https://api.test', render_token: token, attempt: '2' });
    expect(token).not.toBe(first.token);
    await expect(ReelExportModel.findById(first.doc._id).orFail()).resolves.toMatchObject({ status: 'QUEUED', dispatch_attempt: 2, progress: 0, run_url: '', stored_name: '', error: '' });
    expect(fs.existsSync(path.join(mockRoot, 'reel-exports', partial))).toBe(false);
    await expect(runnerExport(first.pub.id, first.token)).resolves.toBeNull();
    await expect(runnerExport(first.pub.id, token)).resolves.toMatchObject({ status: 'QUEUED' });
  });

  it('fails a render the network breaks a second time, and one with no GitHub to queue it on', async () => {
    const { doc, pub, token } = await requested();
    await runnerFail(doc, 'fetch failed', true);
    const again = await ReelExportModel.findById(pub.id).orFail();
    await runnerFail(again, 'fetch failed again', true);
    expect(mockDispatch).toHaveBeenCalledTimes(2);
    await expect(ReelExportModel.findById(pub.id).orFail()).resolves.toMatchObject({ status: 'FAILED', error: 'fetch failed again' });
    await expect(runnerExport(pub.id, token)).resolves.toBeNull();

    mockOptionalConfig.mockResolvedValue(null);
    const other = await requested();
    await runnerFail(other.doc, 'fetch failed', true);
    await expect(ReelExportModel.findById(other.pub.id).orFail()).resolves.toMatchObject({ status: 'FAILED', error: 'fetch failed' });
  });

  it('says why when the second dispatch is refused', async () => {
    const { doc, pub } = await requested();
    mockDispatch.mockRejectedValueOnce(new Error('GitHub did not answer within 15s'));
    await runnerFail(doc, 'fetch failed', true);
    await expect(ReelExportModel.findById(pub.id).orFail()).resolves.toMatchObject({
      status: 'FAILED',
      error: 'The render could not be started again: GitHub did not answer within 15s',
    });
  });

  it('keeps the runner’s reason when it fails, or a generic one', async () => {
    const first = await requested();
    await runnerFail(first.doc, '  Chrome crashed  ');
    await expect(ReelExportModel.findById(first.doc._id).orFail()).resolves.toMatchObject({ status: 'FAILED', error: 'Chrome crashed' });
    const second = await requested();
    await runnerFail(second.doc, { not: 'text' });
    await expect(ReelExportModel.findById(second.doc._id).orFail()).resolves.toMatchObject({ error: 'The cloud render failed.' });
  });
});

describe('the watchdog', () => {
  const URL_1 = 'https://github.com/duncit/duncit-all/actions/runs/11';
  const run = (id: string, over: Partial<WorkflowRun> = {}, attempt = 1): WorkflowRun => ({
    id: 11,
    title: `Reel Render ${id} attempt ${attempt}`,
    status: 'completed',
    conclusion: 'failure',
    url: URL_1,
    ...over,
  });
  const stored = (id: string) => ReelExportModel.findById(id).orFail();

  it('asks GitHub nothing when no cloud render is unfinished', async () => {
    await reconcileCloudRuns();
    expect(mockRuns).not.toHaveBeenCalled();
    expect(mockOptionalConfig).not.toHaveBeenCalled();
  });

  it('does nothing without a GitHub configuration', async () => {
    const { pub } = await requested();
    mockOptionalConfig.mockResolvedValue(null);
    await reconcileCloudRuns();
    expect(mockRuns).not.toHaveBeenCalled();
    await expect(stored(pub.id)).resolves.toMatchObject({ status: 'QUEUED' });
  });

  it('lists the runs from a little before the oldest dispatch', async () => {
    const { doc } = await requested();
    await requested();
    const oldest = new Date(Date.now() - 60 * 60_000);
    await ReelExportModel.collection.updateOne({ _id: doc._id }, { $set: { dispatched_at: oldest } });
    await reconcileCloudRuns();
    expect(mockRuns).toHaveBeenCalledWith(CFG, 'reel-render.yml', new Date(oldest.getTime() - 5 * 60_000));
    // A record from before `dispatched_at` existed is dated by its creation.
    await ReelExportModel.collection.updateMany({}, { $unset: { dispatched_at: '' } });
    await ReelExportModel.collection.updateMany({}, { $set: { created_at: oldest } });
    await reconcileCloudRuns();
    expect(mockRuns).toHaveBeenLastCalledWith(CFG, 'reel-render.yml', new Date(oldest.getTime() - 5 * 60_000));
  });

  it('leaves a render whose run is still queued, going, or not listed', async () => {
    const queued = await requested();
    const going = await requested();
    const unlisted = await requested();
    mockRuns.mockResolvedValue([run(queued.pub.id, { status: 'queued', conclusion: null }), run(going.pub.id, { status: 'in_progress', conclusion: null }), run('000000000000000000000000')]);
    await reconcileCloudRuns();
    for (const one of [queued, going, unlisted]) await expect(stored(one.pub.id)).resolves.toMatchObject({ status: 'QUEUED', dispatch_attempt: 1 });
    expect(mockDispatch).toHaveBeenCalledTimes(3);
  });

  it('queues a render once more when its run failed without a word, then fails it with the run’s link', async () => {
    const { pub } = await requested();
    mockRuns.mockResolvedValue([run(pub.id)]);
    await reconcileCloudRuns();
    await expect(stored(pub.id)).resolves.toMatchObject({ status: 'QUEUED', dispatch_attempt: 2 });
    expect(mockDispatch).toHaveBeenCalledTimes(2);

    // The first attempt's run is still in the list: it says nothing about the second.
    await reconcileCloudRuns();
    await expect(stored(pub.id)).resolves.toMatchObject({ status: 'QUEUED' });

    const url = 'https://github.com/duncit/duncit-all/actions/runs/12';
    mockRuns.mockResolvedValue([run(pub.id, { id: 12, url }, 2), run(pub.id)]);
    await reconcileCloudRuns();
    await expect(stored(pub.id)).resolves.toMatchObject({ status: 'FAILED', run_url: url, error: 'The render run failed. Open its GitHub Actions run to see why, then export again.' });
    expect(mockDispatch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['cancelled', 'The render run was cancelled on GitHub. Export again.'],
    ['timed_out', 'The render run failed. Open its GitHub Actions run to see why, then export again.'],
    ['success', 'The render run finished without delivering the file. Open its GitHub Actions run, then export again.'],
  ])('fails a render whose run ended %s, without running it again', async (conclusion, error) => {
    const { pub, doc } = await requested();
    await runnerJob(doc);
    mockRuns.mockResolvedValue([run(pub.id, { conclusion })]);
    await reconcileCloudRuns();
    await expect(stored(pub.id)).resolves.toMatchObject({ status: 'FAILED', error, run_url: URL_1 });
    expect(mockDispatch).toHaveBeenCalledTimes(1);
  });

  it('never re-dispatches twice for one failure when two passes overlap', async () => {
    const { pub } = await requested();
    mockRuns.mockResolvedValue([run(pub.id)]);
    await Promise.all([reconcileCloudRuns(), reconcileCloudRuns()]);
    expect(mockDispatch).toHaveBeenCalledTimes(2);
  });

  it('runs every minute as one job across the cluster', () => {
    startReelRenderWatchdog();
    expect(startClusterJob).toHaveBeenCalledWith({ component: 'reel', operation: 'renderWatchdog', firstDelayMs: 60_000, intervalMs: 60_000, run: reconcileCloudRuns });
  });
});
