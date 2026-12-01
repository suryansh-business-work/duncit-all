import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { ReelExportModel } from '@modules/ai/reel/reel.export.model';
import { ReelProjectModel } from '@modules/ai/reel/reel.model';
import { sanitizeSpec, specDurationMs } from '@modules/ai/reel/reel.edit';
import { MarketingRunModel } from '@modules/crm/marketing/runs/marketingRun.model';
import { decideRun } from '@modules/crm/marketing/runs/marketingRun.service';
import { ShortLinkModel } from '@modules/crm/marketing/shortLink.model';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { openaiChat } from '@services/openai/openai.client';
import { VideoDeviceModel } from '../../device.model';
import { startView, reportView } from '../../insights';
import { VideoJobModel } from '../../job.model';
import { INTERRUPTED, PLAN_STALE_MS, carryOutPlan } from '../../plan.ai';
import { projectService } from '../../project.service';
import { VideoProjectModel } from '../../project.model';
import { seedVideoProfiles } from '../../profile.seed';
import { sweepClips } from '../../retention';
import { REVIEW_PARTS } from '../../score';
import { shareService, watchVideo } from '../../share.service';
import { VideoShareModel, VideoViewModel } from '../../share.model';
import { buildReel } from '../../toReel';
import { videoGenResolvers } from '../../videoGen.resolver';
import type { VideoActor } from '../../videoGen.shared';
import { buildVideoGenRouter } from '../../watch.router';

const LOGO = 'https://ik.imagekit.io/duncit/logo.png';
let mockLogo = LOGO;
const mockRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'video-gen-'));

jest.mock('@modules/platform/upload/buildArtifactStore', () => ({
  artifactsRoot: () => mockRoot,
  servedFileUrl: async (folder: string, name: string) => `https://api.test/app-builds/${folder}/${name}`,
}));
jest.mock('@config/url-configs', () => ({
  getUrlConfigs: async () => ({ serverUrl: 'https://api.test/', websiteUrl: 'https://duncit.test/', mwebUrl: 'https://mweb.test' }),
}));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@services/openai/openai.client', () => ({ openaiChat: jest.fn() }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({
  resolvePrompt: async (key: string, variables: Record<string, string> = {}) => ({ model: '', content: `${key} ${JSON.stringify(variables)}` }),
}));
jest.mock('@modules/platform/settings/settings.service', () => ({
  settingsService: { getBranding: async () => ({ app_name: 'Duncit', website_header_logo_url: mockLogo }) },
}));

const mockChat = openaiChat as jest.Mock;
const EDITOR: VideoActor = { id: '64b000000000000000000001', email: 'editor@duncit.com', manager: false };
const MANAGER: VideoActor = { id: '64b000000000000000000002', email: 'manager@duncit.com', manager: true };
const BRIEF = {
  name: 'Pottery Sundays',
  idea: 'Sunday pottery pods for people new to Lucknow',
  audience: 'newcomers',
  platform: 'REELS' as const,
  aspect: 'PORTRAIT' as const,
  length_s: 12,
  cta_label: 'Join a pod',
  cta_url: 'https://duncit.com/pods',
};
const PROMPT = 'A young woman shapes wet clay on a spinning wheel by a sunlit window, 35mm lens, slow push-in';
const PLAN = {
  strategy: 'Loneliness after a move.',
  hook: 'New city. No people?',
  caption: 'Come make something.',
  hashtags: ['duncit'],
  cta: 'Join a pod',
  pacing: 'FAST',
  music_mood: 'warm',
  scenes: ['s1', 's2', 's3'].map((id) => ({ id, title: id, visual_prompt: PROMPT, on_screen_text: `words ${id}`, seconds: 4 })),
};
const REVIEW = { marks: Object.fromEntries(REVIEW_PARTS.map((key) => [key, { score: 80, reason: 'clear' }])) };
const answer = (content: unknown) => ({ ok: true, content: typeof content === 'string' ? content : JSON.stringify(content), model: 'gpt-x', usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } });

/** A video whose plan has been carried out. */
async function planned(actor = EDITOR) {
  mockChat.mockResolvedValueOnce(answer(PLAN)).mockResolvedValueOnce(answer(REVIEW));
  const made = await projectService.create(BRIEF, actor);
  const startedAt = new Date();
  await VideoProjectModel.updateOne({ _id: made.id }, { $set: { plan_status: 'PLANNING', plan_started_at: startedAt } });
  await carryOutPlan(await VideoProjectModel.findById(made.id).orFail(), startedAt, actor);
  return projectService.get(made.id);
}

const clip = (project_id: string, scene_id: string, over: object = {}) =>
  VideoJobModel.create({
    project_id, scene_id, quality: 'FINAL', aspect: 'PORTRAIT', profile_key: 'wan22-5b', profile_label: 'Wan 2.2 TI2V 5B', device_id: 'd1', user_id: EDITOR.id,
    run_id: `${scene_id}-${Math.random()}`, status: 'READY', finished_at: new Date(),
    params: { width: 704, height: 1280, frames: 93, fps: 24, steps: 20, cfg: 5, shift: 8, seed: 1 },
    result: { url: `https://api.test/media/${scene_id}.mp4`, media_file_id: '', size_bytes: 10, duration_ms: 3875, render_ms: 1000, gpu_name: 'RTX' },
    ...over,
  });

/** A video planned, rendered, built and exported. */
async function finishedVideo(actor = EDITOR) {
  const project = await planned(actor);
  for (const id of ['s1', 's2', 's3']) await clip(project.id, id);
  const built = await buildReel(project.id, actor);
  const reelId = built.reel_project_id ?? '';
  fs.mkdirSync(path.join(mockRoot, 'reel-exports'), { recursive: true });
  fs.writeFileSync(path.join(mockRoot, 'reel-exports', 'file.mp4'), Buffer.from('0123456789'));
  const exported = await ReelExportModel.create({
    project_id: reelId, engine: 'BROWSER', status: 'READY', stored_name: 'file.mp4', mime_type: 'video/mp4', width: 1080, height: 1920, duration_ms: 10_000, size_bytes: 10,
  });
  return { project, reelId, exportId: String(exported._id) };
}

beforeEach(async () => {
  mockChat.mockReset();
  mockLogo = LOGO;
  await seedVideoProfiles();
});
afterAll(() => fs.rmSync(mockRoot, { recursive: true, force: true }));

describe('the brief', () => {
  it.each([
    [{ name: '  ' }, 'Give the video a name'],
    [{ name: 'x'.repeat(81) }, 'at most 80'],
    [{ idea: 'short' }, 'at least 10'],
    [{ idea: 'x'.repeat(2001) }, 'at most 2,000'],
    [{ length_s: 5 }, '6 to 90'],
    [{ length_s: 91 }, '6 to 90'],
    [{ platform: 'TIKTOK' as never }, 'Pick where'],
    [{ cta_url: 'javascript:alert(1)' }, 'https://'],
    [{ cta_url: 'nope' }, 'not a web address'],
  ])('is refused with %o', async (over, message) => {
    await expect(projectService.create({ ...BRIEF, ...over }, EDITOR)).rejects.toThrow(message);
  });

  it('is kept, changed and read back', async () => {
    const made = await projectService.create(BRIEF, EDITOR);
    const changed = await projectService.update(made.id, { ...BRIEF, name: 'Clay', cta_url: '' }, MANAGER);
    expect(changed).toMatchObject({ name: 'Clay', cta_url: '', plan_status: 'NONE', plan: null, score: null, created_by: EDITOR.email });
    expect((await projectService.list()).map((item) => item.id)).toEqual([made.id]);
    await expect(projectService.get('nope')).rejects.toThrow('no longer exists');
  });
});

describe('Deep Think', () => {
  it('plans, marks the plan, and records what it cost', async () => {
    const project = await planned();
    expect(project).toMatchObject({ plan_status: 'READY', plan_error: '', score: { total: 83 } });
    expect(project.plan?.scenes.map((scene) => scene.seconds)).toEqual([4, 4, 4]);
    const run = await MarketingRunModel.findOne({ name: 'Deep Think: Pottery Sundays' }).orFail();
    expect(run).toMatchObject({ workflow: 'REEL', status: 'COMPLETED' });
    expect(run.steps.map((step) => step.key)).toEqual(['video.plan', 'video.review']);
    expect(run.cost?.tokens_in).toBe(20);
    expect(mockChat.mock.calls[0][0].messages[1].content).toContain('Instagram Reels, vertical 9:16');
  });

  it('keeps the plan, with no score at all, when the review cannot be read', async () => {
    mockChat.mockResolvedValueOnce(answer(PLAN)).mockResolvedValueOnce(answer('not json'));
    const made = await projectService.create(BRIEF, EDITOR);
    const at = new Date();
    await VideoProjectModel.updateOne({ _id: made.id }, { $set: { plan_status: 'PLANNING', plan_started_at: at } });
    await carryOutPlan(await VideoProjectModel.findById(made.id).orFail(), at, EDITOR);
    expect(await projectService.get(made.id)).toMatchObject({ plan_status: 'READY', score: null });
  });

  it.each([
    ['is switched off', { ok: false, code: 'DISABLED', status: 0, message: 'This AI feature is switched off.', model: '' }, 'switched off'],
    ['answers with no scene', answer({ ...PLAN, scenes: [] }), 'planned no scene'],
    ['cannot be read', answer('{'), 'could not be read'],
  ])('keeps the earlier plan and says why when the AI %s', async (_name, reply, message) => {
    const project = await planned();
    const at = new Date();
    await VideoProjectModel.updateOne({ _id: project.id }, { $set: { plan_status: 'PLANNING', plan_started_at: at } });
    mockChat.mockResolvedValueOnce(reply);
    await carryOutPlan(await VideoProjectModel.findById(project.id).orFail(), at, EDITOR);
    const after = await projectService.get(project.id);
    expect(after.plan_status).toBe('FAILED');
    expect(after.plan_error).toContain(message);
    expect(after.plan?.hook).toBe(PLAN.hook);
  });

  it('answers at once, works on one plan at a time, and gives a plan that was cut off up', async () => {
    const made = await projectService.create(BRIEF, EDITOR);
    mockChat.mockReturnValue(new Promise(() => undefined));
    expect(await projectService.plan(made.id, EDITOR)).toMatchObject({ plan_status: 'PLANNING' });
    await expect(projectService.plan(made.id, EDITOR)).rejects.toThrow('already working');
    await VideoProjectModel.updateOne({ _id: made.id }, { $set: { plan_started_at: new Date(Date.now() - PLAN_STALE_MS - 1000) } });
    expect(await projectService.get(made.id)).toMatchObject({ plan_status: 'FAILED', plan_error: INTERRUPTED });
    expect(await projectService.plan(made.id, EDITOR)).toMatchObject({ plan_status: 'PLANNING' });
  });

  it('never lets a plan that was cut off overwrite the one that replaced it', async () => {
    const made = await projectService.create(BRIEF, EDITOR);
    const old = new Date(Date.now() - PLAN_STALE_MS - 1000);
    const doc = await VideoProjectModel.findById(made.id).orFail();
    await VideoProjectModel.updateOne({ _id: made.id }, { $set: { plan_status: 'PLANNING', plan_started_at: new Date() } });
    mockChat.mockResolvedValueOnce(answer(PLAN)).mockResolvedValueOnce(answer(REVIEW));
    await carryOutPlan(doc, old, EDITOR);
    expect(await projectService.get(made.id)).toMatchObject({ plan_status: 'PLANNING', plan: null });
  });
});

describe('scenes and takes', () => {
  it('are edited within the video’s length, and a removed scene loses its picked take', async () => {
    const project = await planned();
    const job = await clip(project.id, 's2');
    await projectService.pickTake(project.id, 's2', String(job._id), EDITOR);
    const kept = await projectService.saveScenes(project.id, [{ id: 's1', visual_prompt: PROMPT, seconds: 8 }, { id: 's3', visual_prompt: PROMPT, seconds: 8 }], EDITOR);
    expect(kept.plan?.scenes.map((scene) => [scene.id, scene.seconds])).toEqual([['s1', 6], ['s3', 6]]);
    expect(kept.plan?.hook).toBe(PLAN.hook);
    expect(kept.takes).toEqual([]);
    await expect(projectService.saveScenes(project.id, [], EDITOR)).rejects.toThrow('at least one scene');
  });

  it('can only be a finished clip of that scene of that video', async () => {
    const project = await planned();
    const other = await clip('64b0000000000000000000ff', 's1');
    const open = await clip(project.id, 's1', { status: 'RUNNING' });
    for (const id of [String(other._id), String(open._id), 'nope']) await expect(projectService.pickTake(project.id, 's1', id, EDITOR)).rejects.toThrow('not a finished clip');
  });

  it('cannot be edited, generated or built before there is a plan', async () => {
    const made = await projectService.create(BRIEF, EDITOR);
    await expect(projectService.saveScenes(made.id, [], EDITOR)).rejects.toThrow('Run Deep Think first');
    await expect(projectService.generate(made.id, { quality: 'DRAFT', profile_key: 'wan22-5b' }, EDITOR)).rejects.toThrow('Run Deep Think first');
    await expect(buildReel(made.id, EDITOR)).rejects.toThrow('Run Deep Think first');
  });

  it('are not queued twice while they render', async () => {
    const project = await planned();
    for (const id of ['s1', 's2', 's3']) await clip(project.id, id, { status: 'RUNNING', finished_at: null });
    await expect(projectService.generate(project.id, { quality: 'FINAL', profile_key: 'wan22-5b' }, EDITOR)).rejects.toThrow('already being generated');
  });

  it('stop when the video is deleted, and the reel stays', async () => {
    const { project, reelId } = await finishedVideo();
    const waiting = await clip(project.id, 's1', { status: 'QUEUED' });
    const running = await clip(project.id, 's2', { status: 'RUNNING' });
    await projectService.remove(project.id);
    expect(await VideoJobModel.findById(waiting._id)).toMatchObject({ status: 'CANCELLED' });
    expect(await VideoJobModel.findById(running._id)).toMatchObject({ status: 'RUNNING', cancel_requested: true });
    expect(await ReelProjectModel.exists({ _id: reelId })).not.toBeNull();
  });
});

describe('the edit', () => {
  it('is an ordinary reel: the clips in order, the words, the logo, a name strip and a closing card', async () => {
    const { reelId } = await finishedVideo();
    const reel = await ReelProjectModel.findById(reelId).orFail();
    const spec = sanitizeSpec(reel.spec, reel.assets);
    expect(reel.assets.filter((asset) => asset.source === 'GENERATED').map((asset) => asset.name)).toEqual(['s1', 's2', 's3']);
    expect(spec).toMatchObject({ aspect: 'PORTRAIT', width: 1080, height: 1920, captions: { style: 'HIGHLIGHT' } });
    expect(spec.scenes.map((scene) => scene.duration_ms)).toEqual([3875, 3875, 3875]);
    expect(spec.scenes[0].texts.map((text) => [text.style, text.text])).toEqual([['TITLE', PLAN.hook], ['CAPTION', 'words s1']]);
    expect(spec.lower_thirds).toMatchObject([{ title: 'Duncit', subtitle: 'duncit.com/pods', start_ms: 3875 }]);
    expect(spec.end_card).toMatchObject({ headline: PLAN.hook, button_label: 'Join a pod', link_text: 'duncit.com/pods' });
    const logo = reel.assets.find((asset) => asset.kind === 'IMAGE');
    expect([spec.brand.watermark_asset_id, spec.end_card?.logo_asset_id]).toEqual([logo?.id, logo?.id]);
    expect(specDurationMs(spec)).toBe(3 * 3875 + 3000);
    expect(reel.messages.at(-1)?.spec).toBeTruthy();
  });

  it('uses the clip that was picked, else the newest, and adds no clip twice', async () => {
    const { project, reelId } = await finishedVideo();
    const newer = await clip(project.id, 's1', { finished_at: new Date(Date.now() + 1000) });
    await buildReel(project.id, EDITOR);
    const first = async () => {
      const reel = await ReelProjectModel.findById(reelId).orFail();
      const scene = sanitizeSpec(reel.spec, reel.assets).scenes[0];
      return reel.assets.find((asset) => asset.id === scene.asset_id)?.provider_id;
    };
    expect(await first()).toBe(String(newer._id));
    const older = await VideoJobModel.findOne({ project_id: project.id, scene_id: 's1', _id: { $ne: newer._id } }).orFail();
    await projectService.pickTake(project.id, 's1', String(older._id), EDITOR);
    await buildReel(project.id, EDITOR);
    expect(await first()).toBe(String(older._id));
    const reel = await ReelProjectModel.findById(reelId).orFail();
    expect(reel.assets).toHaveLength(5);
  });

  it('of one unfinished clip, with no brand logo and no link, has neither a name strip nor a logo', async () => {
    const project = await planned();
    await VideoProjectModel.updateOne({ _id: project.id }, { $set: { 'brief.cta_label': '', 'brief.cta_url': '', 'plan.scenes.1.title': '', 'plan.scenes.1.on_screen_text': '' } });
    await clip(project.id, 's2', { result: { url: 'https://api.test/media/s2.mp4', media_file_id: '', size_bytes: 0, duration_ms: 0, render_ms: 1, gpu_name: 'RTX' } });
    mockLogo = 'https://example.com/logo.png';
    const built = await buildReel(project.id, EDITOR);
    const reel = await ReelProjectModel.findById(built.reel_project_id).orFail();
    const spec = sanitizeSpec(reel.spec, reel.assets);
    expect(reel.assets.map((asset) => [asset.name, asset.kind])).toEqual([['Generated clip', 'VIDEO']]);
    expect(spec.lower_thirds).toEqual([]);
    expect(spec.end_card).toMatchObject({ button_label: PLAN.cta, link_text: '', logo_asset_id: '' });
    expect(spec.scenes[0].texts.map((text) => text.text)).toEqual([PLAN.hook]);
  });

  it('is refused when the reel cannot hold any more', async () => {
    const { project, reelId } = await finishedVideo();
    const [asset] = (await ReelProjectModel.findById(reelId).orFail()).toObject().assets;
    await ReelProjectModel.updateOne({ _id: reelId }, { $set: { assets: Array.from({ length: 200 }, (_v, index) => ({ ...asset, id: `a${index}`, provider_id: `x${index}` })) } });
    await expect(buildReel(project.id, EDITOR)).rejects.toThrow('A reel holds at most');
    expect((await ReelProjectModel.findById(reelId).orFail()).assets).toHaveLength(200);
  });

  it('needs a clip, and makes a new reel when the old one was deleted', async () => {
    const project = await planned();
    await expect(buildReel(project.id, EDITOR)).rejects.toThrow('Generate at least one clip');
    const done = await finishedVideo();
    await ReelProjectModel.deleteOne({ _id: done.reelId });
    expect((await buildReel(done.project.id, EDITOR)).reel_project_id).not.toBe(done.reelId);
  });
});

describe('sharing', () => {
  const ctxReq = { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)', 'x-consent': 'analytics' }, socket: { remoteAddress: '10.0.0.1' } } as never;
  const app = express().use('/video-gen', buildVideoGenRouter());
  const media = async (slug: string) => new URL((await watchVideo(slug))?.media_url ?? 'https://none.test/none').pathname;

  it('starts private: no page, no video, no link', async () => {
    const { project, exportId } = await finishedVideo();
    const share = await shareService.create(project.id, exportId, {}, EDITOR);
    expect(share).toMatchObject({ visibility: 'PRIVATE', awaiting_approval: false, title: 'Pottery Sundays', cta_url: BRIEF.cta_url, short_url: null });
    expect(share.watch_url).toBe(`https://duncit.test/watch/${share.slug}`);
    expect(await watchVideo(share.slug)).toBeNull();
    expect(await startView(share.slug, ctxReq)).toBeNull();
    expect(await ShortLinkModel.countDocuments()).toBe(0);
  });

  it('is public at once for a manager, with a tracked link and a video that answers ranges', async () => {
    const { project, exportId } = await finishedVideo();
    const made = await shareService.create(project.id, exportId, {}, MANAGER);
    const share = await shareService.setVisibility(made.id, 'PUBLIC', MANAGER);
    expect(share.visibility).toBe('PUBLIC');
    expect(share.short_url).toMatch(/^https:\/\/duncit\.test\//);
    expect((await ShortLinkModel.findOne().orFail()).destination_url).toBe(share.watch_url);
    const res = await request(app).get(await media(made.slug)).set('Range', 'bytes=2-5');
    expect(res.status).toBe(206);
    expect(res.headers).toMatchObject({ 'content-type': 'video/mp4', 'content-disposition': 'inline', 'content-range': 'bytes 2-5/10' });
  });

  it('waits for a manager when an editor asks, and opens only on yes', async () => {
    const { project, exportId } = await finishedVideo();
    const made = await shareService.create(project.id, exportId, {}, EDITOR);
    const asked = await shareService.setVisibility(made.id, 'PUBLIC', EDITOR);
    expect(asked).toMatchObject({ visibility: 'PRIVATE', awaiting_approval: true });
    await expect(shareService.setVisibility(made.id, 'PUBLIC', EDITOR)).rejects.toThrow('already waiting');
    const run = await MarketingRunModel.findOne({ status: 'AWAITING_APPROVAL' }).orFail();
    expect(run.name).toContain('Pottery Sundays');
    await decideRun(String(run._id), 'APPROVED', { id: MANAGER.id, name: 'Manager' }, '');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(await VideoShareModel.findById(made.id)).toMatchObject({ visibility: 'PUBLIC', approval_run_id: '' });
  });

  it('stays private when a manager says no, and can be asked for again', async () => {
    const { project, exportId } = await finishedVideo();
    const made = await shareService.create(project.id, exportId, {}, EDITOR);
    await shareService.setVisibility(made.id, 'PUBLIC', EDITOR);
    const run = await MarketingRunModel.findOne({ status: 'AWAITING_APPROVAL' }).orFail();
    await decideRun(String(run._id), 'REJECTED', { id: MANAGER.id, name: 'Manager' }, 'Wrong music');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await VideoShareModel.findById(made.id)).toMatchObject({ visibility: 'PRIVATE', approval_run_id: '' });
    expect(await shareService.setVisibility(made.id, 'PUBLIC', EDITOR)).toMatchObject({ awaiting_approval: true });
  });

  it('stops playing at once when it is made private, even on a link already handed out', async () => {
    const { project, exportId } = await finishedVideo();
    const made = await shareService.create(project.id, exportId, {}, MANAGER);
    await shareService.setVisibility(made.id, 'PUBLIC', MANAGER);
    const link = await media(made.slug);
    expect((await request(app).get(link)).status).toBe(200);
    await shareService.setVisibility(made.id, 'PRIVATE', EDITOR);
    expect((await request(app).get(link)).status).toBe(404);
    expect((await request(app).get('/video-gen/watch/forged')).status).toBe(404);
  });

  it('is only ever an export of that video’s own reel that finished', async () => {
    const { project, exportId, reelId } = await finishedVideo();
    const other = await ReelExportModel.create({ project_id: 'another', engine: 'BROWSER', status: 'READY', stored_name: 'x.mp4' });
    const open = await ReelExportModel.create({ project_id: reelId, engine: 'BROWSER', status: 'RENDERING' });
    const sound = await ReelExportModel.create({ project_id: reelId, engine: 'BROWSER', status: 'READY', stored_name: 'x.mp3', mime_type: 'audio/mpeg' });
    await expect(shareService.create(project.id, String(other._id), {}, MANAGER)).rejects.toThrow('one of this video’s exports');
    await expect(shareService.create(project.id, String(open._id), {}, MANAGER)).rejects.toThrow('not finished');
    await expect(shareService.create(project.id, String(sound._id), {}, MANAGER)).rejects.toThrow('Only a video');
    await expect(shareService.create(project.id, exportId, { cta_url: 'http://x.test' }, MANAGER)).rejects.toThrow('https://');
    const unbuilt = await projectService.create(BRIEF, EDITOR);
    await expect(shareService.create(unbuilt.id, exportId, {}, MANAGER)).rejects.toThrow('Build the edit');
  });

  it('takes its own words, and needs a secure button, a built edit and a real share', async () => {
    const { project, exportId } = await finishedVideo();
    const input = { title: ' ', description: 'Come along', cta_label: 'Book', cta_url: 'https://duncit.com/x' };
    expect(await shareService.create(project.id, exportId, input, EDITOR)).toMatchObject({ title: 'Pottery Sundays', description: 'Come along', cta_label: 'Book', cta_url: 'https://duncit.com/x' });
    await expect(shareService.create(project.id, exportId, { cta_url: 'http://duncit.com' }, EDITOR)).rejects.toThrow('https://');
    await expect(shareService.create((await planned()).id, exportId, {}, EDITOR)).rejects.toThrow('Build the edit');
    for (const id of ['not-an-id', '64b0000000000000000000ff']) await expect(shareService.update(id, {})).rejects.toThrow('no longer exists');
  });

  it('of a video named in letters an address cannot hold has an address all the same', async () => {
    const { project, exportId } = await finishedVideo();
    await VideoProjectModel.updateOne({ _id: project.id }, { $set: { name: 'रविवार' } });
    expect((await shareService.create(project.id, exportId, {}, EDITOR)).slug).toMatch(/^video-[\da-f]{8}$/);
  });

  it('is asked for once, stays public when it already is, and has no figures of a file that went away', async () => {
    const { project, exportId } = await finishedVideo();
    const { id } = await shareService.create(project.id, exportId, {}, EDITOR);
    await shareService.setVisibility(id, 'PUBLIC', EDITOR);
    await expect(shareService.setVisibility(id, 'PUBLIC', EDITOR)).rejects.toThrow('already waiting');
    await shareService.setVisibility(id, 'PRIVATE', EDITOR);
    await shareService.setVisibility(id, 'PUBLIC', MANAGER);
    const { published_at } = await VideoShareModel.findById(id).orFail();
    expect(await shareService.setVisibility(id, 'PUBLIC', EDITOR)).toMatchObject({ visibility: 'PUBLIC', awaiting_approval: false });
    expect((await VideoShareModel.findById(id).orFail()).published_at).toEqual(published_at);
    await ReelExportModel.deleteOne({ _id: exportId });
    expect(await shareService.list(project.id)).toMatchObject([{ download_url: null, width: 0, height: 0, duration_ms: 0, size_bytes: 0 }]);
  });

  it('can be renamed and removed, with its figures', async () => {
    const { project, exportId } = await finishedVideo();
    const made = await shareService.create(project.id, exportId, {}, MANAGER);
    expect(await shareService.update(made.id, { title: 'Clay nights' })).toMatchObject({ title: 'Clay nights' });
    await shareService.setVisibility(made.id, 'PUBLIC', MANAGER);
    await startView(made.slug, ctxReq);
    await shareService.remove(made.id);
    expect([await VideoShareModel.countDocuments(), await VideoViewModel.countDocuments()]).toEqual([0, 0]);
    await expect(shareService.remove(made.id)).rejects.toThrow('no longer exists');
  });
});

describe('insights', () => {
  const req = (over: object = {}) => ({ headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', 'x-consent': 'analytics', ...over }, socket: { remoteAddress: '10.0.0.1' } }) as never;

  async function publicVideo() {
    const { project, exportId } = await finishedVideo();
    const made = await shareService.create(project.id, exportId, {}, MANAGER);
    return shareService.setVisibility(made.id, 'PUBLIC', MANAGER);
  }
  const figures = async (projectId: string) => (await shareService.list(projectId))[0].insights;

  it('say nothing, rather than zero, before anybody watched', async () => {
    const share = await publicVideo();
    expect(share.insights).toEqual({ views: 0, known_viewers: 0, link_clicks: 0, cta_clicks: 0, average_watch_ms: null, engagement_rate: null, completion_rate: null, retention: [] });
  });

  it('count views, watching, the button and the drop-off', async () => {
    const share = await publicVideo();
    const views = await Promise.all([1, 2, 3, 4].map(() => startView(share.slug, req())));
    const watched = [10_000, 6000, 2000, 0];
    for (const [index, view] of views.entries()) await reportView({ view: view ?? '', watched_ms: watched[index], furthest_ms: watched[index], cta_clicked: index === 2 });
    expect(await figures(share.project_id)).toEqual({
      views: 4, known_viewers: 1, link_clicks: 0, cta_clicks: 1, average_watch_ms: 4500, engagement_rate: 75, completion_rate: 25, retention: [50, 50, 25, 25],
    });
  });

  it('only ever grow, so a late report takes nothing back', async () => {
    const share = await publicVideo();
    const view = (await startView(share.slug, req())) ?? '';
    await reportView({ view, watched_ms: 5000, furthest_ms: 5000, cta_clicked: true });
    await reportView({ view, watched_ms: 100, furthest_ms: 100, cta_clicked: false });
    expect(await VideoViewModel.findOne({ key: view })).toMatchObject({ watched_ms: 5000, cta_clicked: true });
    expect(await reportView({ view: 'nobody', watched_ms: 1, furthest_ms: 1 })).toBe(false);
  });

  it('tell viewers apart only when they allowed it, and never keep an address', async () => {
    const share = await publicVideo();
    await startView(share.slug, req({ 'x-consent': 'none' }));
    await startView(share.slug, req());
    const rows = await VideoViewModel.find().lean();
    expect(rows.map((row) => row.visitor === '').sort()).toEqual([false, true]);
    expect(JSON.stringify(rows)).not.toContain('10.0.0.1');
    expect(await figures(share.project_id)).toMatchObject({ views: 2, known_viewers: 1 });
  });

  it('do not count a chat app reading the card', async () => {
    const share = await publicVideo();
    expect(await startView(share.slug, req({ 'user-agent': 'WhatsApp/2.23' }))).toBeNull();
    expect(await VideoViewModel.countDocuments()).toBe(0);
  });
});

describe('the sweep', () => {
  const LONG_AGO = new Date(Date.now() - 40 * 86_400_000);

  it('removes old clips nobody used, and keeps every one a video picked or a reel holds', async () => {
    const { project } = await finishedVideo();
    await VideoJobModel.updateMany({}, { $set: { finished_at: LONG_AGO } });
    const picked = await clip(project.id, 's1', { finished_at: LONG_AGO });
    await projectService.pickTake(project.id, 's1', String(picked._id), EDITOR);
    const unused = await clip('64b0000000000000000000ff', 's9', { finished_at: LONG_AGO });
    const recent = await clip('64b0000000000000000000ff', 's9');
    expect(await sweepClips()).toBe(1);
    expect(await VideoJobModel.exists({ _id: unused._id })).toBeNull();
    for (const kept of [picked, recent]) expect(await VideoJobModel.exists({ _id: kept._id })).not.toBeNull();
    expect(await VideoJobModel.countDocuments()).toBe(5);
  });

  it('leaves a file another clip still names', async () => {
    const file = await MediaFileModel.create({ store: 'VPS', url: 'https://api.test/media/a.mp4', file_id: 'vps:a.mp4', file_name: 'a.mp4', mime_type: 'video/mp4', size_bytes: 1, kind: 'VIDEO', folder: '/x' });
    const result = { url: file.url, media_file_id: String(file._id), size_bytes: 1, duration_ms: 1, render_ms: 1, gpu_name: '' };
    await clip('64b0000000000000000000ff', 's1', { finished_at: LONG_AGO, result });
    const live = await clip('64b0000000000000000000ff', 's2', { result });
    await sweepClips();
    expect(await MediaFileModel.findById(file._id)).toMatchObject({ status: 'ACTIVE' });
    await VideoJobModel.updateOne({ _id: live._id }, { $set: { finished_at: LONG_AGO } });
    await sweepClips();
    expect(await MediaFileModel.findById(file._id)).toMatchObject({ status: 'DELETED' });
  });

  it('closes a clip that waited for a computer which never came back, and clears dead codes', async () => {
    const waiting = await clip('p', 's', { status: 'QUEUED', finished_at: null });
    await VideoJobModel.collection.updateOne({ _id: waiting._id }, { $set: { created_at: LONG_AGO } });
    await VideoDeviceModel.create({ user_id: 'u', pairing_expires_at: LONG_AGO });
    await sweepClips();
    expect(await VideoJobModel.findById(waiting._id)).toMatchObject({ status: 'FAILED', error_code: 'EXPIRED' });
    expect(await VideoDeviceModel.countDocuments()).toBe(0);
  });
});

describe('who may do what', () => {
  const { Query, Mutation } = videoGenResolvers;
  const as = (...roles: string[]) => ({ user: roles.length ? { id: EDITOR.id, email: 'x@duncit.com', roles } : null }) as unknown as GraphQLContext;
  const share = { id: 'x', visibility: 'PUBLIC' as const };

  it.each([
    ['nobody signed in', as()],
    ['a member', as('USER')],
    ['a host', as('HOST')],
    ['a finance manager', as('FINANCE_MANAGER')],
  ])('%s reads and does nothing', async (_name, ctx) => {
    const calls: (() => unknown)[] = [
      () => Query.videoGenSetup({}, {}, ctx),
      () => Query.videoGenProjects({}, {}, ctx),
      () => Query.videoGenProject({}, { id: 'x' }, ctx),
      () => Query.videoGenJobs({}, { project_id: 'x' }, ctx),
      () => Query.videoGenJob({}, { id: 'x' }, ctx),
      () => Query.videoGenEstimate({}, { project_id: 'x', quality: 'DRAFT', profile_key: 'k' }, ctx),
      () => Query.videoGenShares({}, { project_id: 'x' }, ctx),
      () => Mutation.startVideoGenPairing({}, {}, ctx),
      () => Mutation.removeVideoGenDevice({}, { id: 'x' }, ctx),
      () => Mutation.createVideoGenProject({}, { input: BRIEF }, ctx),
      () => Mutation.updateVideoGenProject({}, { id: 'x', input: BRIEF }, ctx),
      () => Mutation.deleteVideoGenProject({}, { id: 'x' }, ctx),
      () => Mutation.planVideoGen({}, { id: 'x' }, ctx),
      () => Mutation.saveVideoGenScenes({}, { id: 'x', scenes: [] }, ctx),
      () => Mutation.generateVideoGenClips({}, { id: 'x', quality: 'DRAFT', profile_key: 'k' }, ctx),
      () => Mutation.calibrateVideoGen({}, { profile_key: 'k' }, ctx),
      () => Mutation.cancelVideoGenJob({}, { id: 'x' }, ctx),
      () => Mutation.retryVideoGenJob({}, { id: 'x' }, ctx),
      () => Mutation.pickVideoGenTake({}, { id: 'x', scene_id: 's', job_id: 'j' }, ctx),
      () => Mutation.buildVideoGenReel({}, { id: 'x' }, ctx),
      () => Mutation.updateVideoGenModel({}, { key: 'k', input: {} }, ctx),
      () => Mutation.createVideoGenShare({}, { project_id: 'x', export_id: 'e', input: {} }, ctx),
      () => Mutation.updateVideoGenShare({}, { id: 'x', input: {} }, ctx),
      () => Mutation.setVideoGenShareVisibility({}, share, ctx),
      () => Mutation.deleteVideoGenShare({}, { id: 'x' }, ctx),
    ];
    expect(calls).toHaveLength(Object.keys(Query).length + Object.keys(Mutation).length - 3);
    for (const call of calls) await expect(Promise.resolve().then(call)).rejects.toBeInstanceOf(GraphQLError);
    expect(await VideoProjectModel.countDocuments()).toBe(0);
  });

  it('an editor generates, and cannot change the models or publish alone', async () => {
    const editor = as('MARKETING_EDITOR');
    expect(await Query.videoGenSetup({}, {}, editor)).toMatchObject({ ready: false, reasons: ['NO_DEVICE'], device: null, devices: [] });
    expect((await Mutation.createVideoGenProject({}, { input: BRIEF }, editor)).name).toBe(BRIEF.name);
    await expect(Promise.resolve().then(() => Mutation.updateVideoGenModel({}, { key: 'wan22-5b', input: { enabled: false } }, editor))).rejects.toBeInstanceOf(GraphQLError);
    const { project, exportId } = await finishedVideo();
    const made = await Mutation.createVideoGenShare({}, { project_id: project.id, export_id: exportId, input: {} }, editor);
    expect(await Mutation.setVideoGenShareVisibility({}, { id: made.id, visibility: 'PUBLIC' }, editor)).toMatchObject({ visibility: 'PRIVATE', awaiting_approval: true });
  });

  it('an editor works on a video from its brief to its share, and takes it away again', async () => {
    const editor = as('MARKETING_EDITOR');
    const { project, exportId } = await finishedVideo();
    const { id } = project;
    expect((await Query.videoGenProjects({}, {}, editor)).map((item) => item.id)).toContain(id);
    expect(await Query.videoGenProject({}, { id }, editor)).toMatchObject({ id, name: BRIEF.name });
    const jobs = await Query.videoGenJobs({}, { project_id: id }, editor);
    expect(jobs).toHaveLength(3);
    expect(await Query.videoGenJob({}, { id: jobs[0].id }, editor)).toMatchObject({ id: jobs[0].id });
    expect(await Mutation.updateVideoGenProject({}, { id, input: { ...BRIEF, name: 'Clay' } }, editor)).toMatchObject({ name: 'Clay' });
    expect(await Mutation.saveVideoGenScenes({}, { id, scenes: PLAN.scenes }, editor)).toMatchObject({ id });
    expect(await Mutation.pickVideoGenTake({}, { id, scene_id: 's1', job_id: jobs.find((job) => job.scene_id === 's1')?.id ?? '' }, editor)).toMatchObject({ id });
    const { id: shareId } = await Mutation.createVideoGenShare({}, { project_id: id, export_id: exportId, input: {} }, editor);
    expect(await Mutation.updateVideoGenShare({}, { id: shareId, input: { title: 'Renamed' } }, editor)).toMatchObject({ title: 'Renamed' });
    expect(await Query.videoGenShares({}, { project_id: id }, editor)).toMatchObject([{ id: shareId }]);
    expect(await Mutation.deleteVideoGenShare({}, { id: shareId }, editor)).toBe(true);
    await Mutation.deleteVideoGenProject({}, { id }, editor);
    expect(await VideoProjectModel.countDocuments({ _id: id })).toBe(0);
  });

  it('one person’s computer is nobody else’s to remove, and without one nothing is rendered', async () => {
    const editor = as('MARKETING_EDITOR');
    const { code } = await Mutation.startVideoGenPairing({}, {}, editor);
    expect(code).toMatch(/^\S{10}$/);
    const theirs = await VideoDeviceModel.create({ user_id: MANAGER.id, paired_at: new Date() });
    await expect(Mutation.removeVideoGenDevice({}, { id: String(theirs._id) }, editor)).rejects.toThrow('no longer paired');
    const mine = await VideoDeviceModel.create({ user_id: EDITOR.id, paired_at: new Date(), name: 'Studio PC' });
    expect(await Query.videoGenSetup({}, {}, editor)).toMatchObject({ ready: false, reasons: ['BRIDGE_OFFLINE'], device: { name: 'Studio PC', online: false } });
    const project = await planned();
    await expect(Mutation.generateVideoGenClips({}, { id: project.id, quality: 'DRAFT', profile_key: 'wan22-5b' }, editor)).rejects.toMatchObject({ extensions: { reasons: ['BRIDGE_OFFLINE'] } });
    await expect(Mutation.calibrateVideoGen({}, { profile_key: 'wan22-5b' }, editor)).rejects.toMatchObject({ extensions: { reasons: ['BRIDGE_OFFLINE'] } });
    expect(await Mutation.removeVideoGenDevice({}, { id: String(mine._id) }, editor)).toBe(true);
    expect(await Query.videoGenSetup({}, {}, editor)).toMatchObject({ reasons: ['NO_DEVICE'], device: null });
  });

  it('an estimate of a video that has no plan yet has no scenes, and a watch page is counted from its own request', async () => {
    const made = await projectService.create(BRIEF, EDITOR);
    expect(await Query.videoGenEstimate({}, { project_id: made.id, quality: 'FINAL', profile_key: 'wan22-5b' }, as('MARKETING_EDITOR'))).toEqual([]);
    const { project, exportId } = await finishedVideo();
    const { id, slug } = await shareService.create(project.id, exportId, {}, EDITOR);
    await shareService.setVisibility(id, 'PUBLIC', MANAGER);
    const req = { headers: { 'user-agent': 'Mozilla/5.0 (iPhone)' }, socket: { remoteAddress: '10.0.0.1' } };
    expect(await Mutation.startWatchVideo({}, { slug }, { ...as(), req } as unknown as GraphQLContext)).toBeTruthy();
    expect(await VideoViewModel.countDocuments({ share_id: id })).toBe(1);
  });

  it('a manager changes a model, and anyone reads a public page', async () => {
    const manager = as('MARKETING_MANAGER');
    const setup = await Mutation.updateVideoGenModel({}, { key: 'wan22-5b', input: { enabled: false } }, manager);
    expect(setup.models.find((model) => model.key === 'wan22-5b')).toMatchObject({ enabled: false, recommended: false });
    expect(await Query.watchVideo({}, { slug: 'nothing' })).toBeNull();
    expect(() => Mutation.startWatchVideo({}, { slug: 'x' }, as())).toThrow('watch page');
    expect(await Mutation.recordWatchVideo({}, { report: { view: 'x', watched_ms: 1, furthest_ms: 1 } })).toBe(false);
    expect(videoGenResolvers.VideoGenComfy.connected({ state: 'CONNECTED' } as never)).toBe(true);
  });

  it('an estimate says how each scene would be rendered, and no time before one was measured', async () => {
    const project = await planned();
    const rows = await Query.videoGenEstimate({}, { project_id: project.id, quality: 'FINAL', profile_key: 'wan22-5b' }, as('MARKETING_EDITOR'));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ scene_id: 's1', frames: 93, fps: 24, eta_ms: null });
  });
});
