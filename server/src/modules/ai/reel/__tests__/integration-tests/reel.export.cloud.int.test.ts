import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { dispatchWorkflow, requireGithubRepoConfig } from '@utils/github-actions';
import { emptySpec, type ReelSpec } from '../../reel.edit';
import {
  assetIdsInSpec,
  requestCloudExport,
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

const mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-cloud-'));

jest.mock('@modules/platform/upload/buildArtifactStore', () => ({
  artifactsRoot: () => mockRoot,
  servedFileUrl: async (folder: string, name: string) => `https://api.test/app-builds/${folder}/${name}`,
}));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://api.test/' }) }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@utils/github-actions', () => ({ dispatchWorkflow: jest.fn(), requireGithubRepoConfig: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../reel.media', () => ({
  reelMediaLinks: async () => ({ media: (id: string) => `media:${id}`, thumbnail: (id: string) => `thumb:${id}` }),
}));

const mockDispatch = dispatchWorkflow as jest.Mock;
const mockConfig = requireGithubRepoConfig as jest.Mock;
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
    expect(mockDispatch).toHaveBeenCalledWith(CFG, 'reel-render.yml', 'main', { export_id: pub.id, api_url: 'https://api.test', render_token: token });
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

  it('keeps the record as FAILED with GitHub’s reason when the dispatch is refused', async () => {
    mockDispatch.mockRejectedValue(new Error('Workflow does not have workflow_dispatch trigger'));
    const reel = await renderableReel();
    await expect(requestCloudExport(reel.id, null, ACTOR)).rejects.toMatchObject({ extensions: { code: 'DISPATCH_FAILED' } });
    const [failed] = await ReelExportModel.find({ project_id: reel.id });
    expect(failed).toMatchObject({ status: 'FAILED', error: 'Workflow does not have workflow_dispatch trigger' });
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

  it('keeps the runner’s reason when it fails, or a generic one', async () => {
    const first = await requested();
    await runnerFail(first.doc, '  Chrome crashed  ');
    await expect(ReelExportModel.findById(first.doc._id).orFail()).resolves.toMatchObject({ status: 'FAILED', error: 'Chrome crashed' });
    const second = await requested();
    await runnerFail(second.doc, { not: 'text' });
    await expect(ReelExportModel.findById(second.doc._id).orFail()).resolves.toMatchObject({ error: 'The cloud render failed.' });
  });
});
