import express from 'express';
import request from 'supertest';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { UploadSessionModel } from '@modules/platform/uploadedFile/uploadSession.model';
import { VideoDeviceModel, type IVideoDevice } from '../../device.model';
import { deviceService } from '../../device.service';
import { VideoJobModel } from '../../job.model';
import { completeJob, failJob, goneReason, heldJob, jobService, leaseNext, openUpload, recoverExpired, reportProgress, toolCall, type ClipRequest } from '../../job.service';
import { VideoProfileModel } from '../../profile.model';
import { SHIPPED_PROFILES, seedVideoProfiles } from '../../profile.seed';
import { updateProfile } from '../../profile.service';
import { buildVideoBridgeRouter } from '../../bridge.router';
import { nodesOf } from '../../workflow.build';
import type { VideoActor } from '../../videoGen.shared';

jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ serverUrl: 'https://api.test/', websiteUrl: 'https://duncit.test/' }) }));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

const ME: VideoActor = { id: 'user-1', email: 'm@duncit.com', manager: false };
const OTHER: VideoActor = { id: 'user-2', email: 'o@duncit.com', manager: false };
const WAN = 'wan22-5b';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

const wan = SHIPPED_PROFILES.find((item) => item.key === WAN);
if (!wan) throw new Error('no profile');
const REPORT = {
  version: '1.0.0',
  hardware: { gpu_name: 'NVIDIA GeForce RTX 5060 Ti', gpu_kind: 'cuda', vram_total_mb: 16_311, ram_total_mb: 32_000 },
  comfy: { state: 'CONNECTED', url: 'http://127.0.0.1:8188', models: wan.files.map((file) => `${file.folder}/${file.name}`), nodes: nodesOf(wan) },
};
const CLIP: ClipRequest = { kind: 'CLIP', project_id: 'p1', scene_id: 's1', aspect: 'PORTRAIT', quality: 'FINAL', seconds: 4, prompt: 'a cup', negative: 'text' };

/** Pair a computer as the bridge does and say it is ready. */
async function computer(actor = ME): Promise<{ device: IVideoDevice; secret: string; id: string }> {
  const { code } = await deviceService.startPairing(actor);
  const paired = await deviceService.pair({ code, name: 'Studio PC', version: '1.0.0' });
  if (!paired) throw new Error('not paired');
  const device = await VideoDeviceModel.findById(paired.device_id).orFail();
  return { device: await deviceService.heard(device, REPORT), secret: paired.secret, id: paired.device_id };
}

const lease = async (device: IVideoDevice) => {
  const job = await leaseNext(device);
  if (!job) throw new Error('nothing leased');
  return job;
};
const state = async (id: unknown) => VideoJobModel.findById(id).orFail();
const expire = (id: unknown) => VideoJobModel.updateOne({ _id: id }, { $set: { lease_until: new Date(Date.now() - 1000) } });

beforeEach(() => seedVideoProfiles());

describe('pairing', () => {
  it('works once, for the person who asked, whatever way the code is typed', async () => {
    const { code } = await deviceService.startPairing(ME);
    const typed = `${code.slice(0, 5).toLowerCase()} - ${code.slice(5)}`;
    const paired = await deviceService.pair({ code: typed, name: '  My   PC ' });
    expect(paired?.secret).toMatch(/^[\da-f]{64}$/);
    expect(await VideoDeviceModel.findById(paired?.device_id)).toMatchObject({ user_id: ME.id, name: 'My PC' });
    expect(await deviceService.pair({ code })).toBeNull();
  });

  it('keeps no code and no secret that could be read back', async () => {
    const { code } = await deviceService.startPairing(ME);
    const waiting = await VideoDeviceModel.findOne({ user_id: ME.id }).select('+pairing_hash').lean();
    expect(JSON.stringify(waiting)).not.toContain(code);
    const paired = await deviceService.pair({ code });
    const stored = await VideoDeviceModel.findById(paired?.device_id).select('+secret_hash +pairing_hash').lean();
    expect(JSON.stringify(stored)).not.toContain(paired?.secret);
    expect(stored?.pairing_hash).toBe('');
  });

  it('refuses a code that is late, wrong, or replaced by a newer one', async () => {
    const first = await deviceService.startPairing(ME);
    const second = await deviceService.startPairing(ME);
    expect(await deviceService.pair({ code: first.code })).toBeNull();
    await VideoDeviceModel.updateOne({ user_id: ME.id }, { $set: { pairing_expires_at: new Date(Date.now() - 1) } });
    expect(await deviceService.pair({ code: second.code })).toBeNull();
    expect(await deviceService.pair({ code: 'AAAAAAAAAA' })).toBeNull();
    expect(await deviceService.pair({})).toBeNull();
  });

  it('opens only with its own secret, and not once it was removed', async () => {
    const { id, secret } = await computer();
    expect((await deviceService.authenticate(id, secret))?.user_id).toBe(ME.id);
    expect(await deviceService.authenticate(id, 'a'.repeat(64))).toBeNull();
    expect(await deviceService.authenticate(id, '')).toBeNull();
    expect(await deviceService.authenticate('not-an-id', secret)).toBeNull();
    await deviceService.revoke(id, ME);
    expect(await deviceService.authenticate(id, secret)).toBeNull();
  });

  it('can be removed only by its owner, and takes its waiting clips with it', async () => {
    const { id } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    await expect(deviceService.revoke(id, OTHER)).rejects.toThrow('no longer paired');
    await deviceService.revoke(id, ME);
    expect(await state(clip.id)).toMatchObject({ status: 'CANCELLED', error_code: 'DEVICE_REMOVED' });
    expect(await deviceService.list(ME)).toEqual([]);
  });

  it('stops at ten computers', async () => {
    await VideoDeviceModel.create(Array.from({ length: 10 }, () => ({ user_id: ME.id, paired_at: new Date() })));
    await expect(deviceService.startPairing(ME)).rejects.toThrow('Remove one');
  });
});

describe('queuing clips', () => {
  it('is refused without a computer that can render, and says why', async () => {
    await expect(jobService.enqueue([CLIP], WAN, ME)).rejects.toMatchObject({ extensions: { code: 'VIDEO_GEN_LOCKED', reasons: ['NO_DEVICE'] } });
    const { device } = await computer();
    await deviceService.heard(device, { ...REPORT, comfy: { state: 'NOT_DETECTED' } });
    await expect(jobService.enqueue([CLIP], WAN, ME)).rejects.toMatchObject({ extensions: { reasons: ['COMFY_NOT_DETECTED'] } });
    expect(await VideoJobModel.countDocuments()).toBe(0);
  });

  it('never uses somebody else’s computer', async () => {
    await computer(OTHER);
    await expect(jobService.enqueue([CLIP], WAN, ME)).rejects.toMatchObject({ extensions: { reasons: ['NO_DEVICE'] } });
  });

  it('is refused for a model that is off, too big, or not installed, naming what is missing', async () => {
    const { device } = await computer();
    await expect(jobService.enqueue([CLIP], 'minimax-h3', ME)).rejects.toThrow('switched off');
    await expect(jobService.enqueue([CLIP], 'nope', ME)).rejects.toThrow('not in the list');
    await updateProfile(WAN, { min_vram_mb: 24_000 }, ME);
    await expect(jobService.enqueue([CLIP], WAN, ME)).rejects.toThrow('more GPU memory');
    await updateProfile(WAN, { min_vram_mb: 11_600 }, ME);
    await deviceService.heard(device, { ...REPORT, comfy: { ...REPORT.comfy, models: REPORT.comfy.models.slice(1) } });
    await expect(jobService.enqueue([CLIP], WAN, ME)).rejects.toThrow('wan2.2_ti2v_5B_fp16.safetensors');
  });

  it('is sized for the computer, with a seed and a run id of its own', async () => {
    await computer();
    const made = await jobService.enqueue([CLIP, { ...CLIP, scene_id: 's2' }], WAN, ME);
    expect(made[0]).toMatchObject({ status: 'QUEUED', width: 704, height: 1280, frames: 93, fps: 24, sampling_steps: 20 });
    const [a, b] = await Promise.all(made.map((item) => state(item.id)));
    expect(a.run_id).not.toBe(b.run_id);
    expect(a.run_id).toMatch(/^[\da-f]{8}-[\da-f]{4}-4/);
  });

  it('stops at forty waiting clips', async () => {
    await computer();
    await expect(jobService.enqueue(Array.from({ length: 41 }, () => CLIP), WAN, ME)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    await expect(jobService.enqueue([], WAN, ME)).rejects.toThrow('at least one scene');
  });
});

describe('handing clips to the computer', () => {
  it('gives the oldest first, one at a time, as an MCP tool call', async () => {
    const { device } = await computer();
    const [first, second] = await jobService.enqueue([CLIP, { ...CLIP, scene_id: 's2' }], WAN, ME);
    const job = await lease(device);
    expect(String(job._id)).toBe(first.id);
    expect(await leaseNext(device)).toBeNull();
    const call = await toolCall(job);
    expect(call).toMatchObject({ jsonrpc: '2.0', id: first.id, method: 'tools/call', params: { name: 'comfy_run_workflow', arguments: { run_id: job.run_id, output_node: 'save' } } });
    expect(call.params.arguments.workflow.save.inputs.filename_prefix).toBe(`duncit/${job.run_id}`);
    await failJob(job, { code: 'RENDER_FAILED', message: 'boom' });
    expect(String((await lease(device))._id)).toBe(second.id);
  });

  it('keeps the order of clips made in the same instant, whichever was written first', async () => {
    const { device } = await computer();
    const [first, second] = await jobService.enqueue([CLIP, { ...CLIP, scene_id: 's2' }], WAN, ME);
    const at = new Date('2026-12-01T10:00:00.000Z');
    const stored = await VideoJobModel.collection.find({}).sort({ _id: 1 }).toArray();
    expect(stored.map((job) => String(job._id))).toEqual([first.id, second.id]);
    await VideoJobModel.collection.deleteMany({});
    for (const job of [stored[1], stored[0]]) await VideoJobModel.collection.insertOne({ ...job, created_at: at });
    expect(String((await lease(device))._id)).toBe(first.id);
  });

  it('gives nothing to a computer that stopped being ready', async () => {
    const { device } = await computer();
    await jobService.enqueue([CLIP], WAN, ME);
    const down = await deviceService.heard(device, { ...REPORT, comfy: { state: 'NOT_DETECTED' } });
    expect(await leaseNext(down)).toBeNull();
  });

  it('comes back under the same run after the computer went quiet, so ComfyUI finds it already rendered', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const before = await lease(device);
    await expire(clip.id);
    const again = await lease(device);
    expect(again.run_id).toBe(before.run_id);
    expect(again.attempts).toBe(2);
  });

  it('gives up after three times, and says the connection was lost', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    for (let time = 0; time < 3; time += 1) {
      await lease(device);
      await expire(clip.id);
    }
    expect(await leaseNext(device)).toBeNull();
    expect(await state(clip.id)).toMatchObject({ status: 'FAILED', error_code: 'CONNECTION_LOST' });
  });

  it('does not hand back a clip that was cancelled while the computer was away', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    await lease(device);
    await jobService.cancel(clip.id, ME);
    await expire(clip.id);
    await recoverExpired(String(device._id));
    expect(await state(clip.id)).toMatchObject({ status: 'CANCELLED' });
  });
});

describe('progress', () => {
  it('is kept within what it can be, keeps the lease, and shows the last frame', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const job = await lease(device);
    await expire(clip.id);
    await expect(reportProgress(job, { phase: 'SAMPLING', step: 7, steps: 20, queue_position: -4, preview: JPEG.toString('base64') })).resolves.toEqual({ cancel: false });
    const seen = await jobService.get(clip.id, ME);
    expect(seen).toMatchObject({ status: 'RUNNING', phase: 'SAMPLING', step: 7, steps: 20, queue_position: 0 });
    expect(seen.preview).toBe(`data:image/jpeg;base64,${JPEG.toString('base64')}`);
    expect((await state(clip.id)).lease_until?.getTime()).toBeGreaterThan(Date.now() + 60_000);
  });

  it('takes no picture that is not a small JPEG, and no phase it does not know', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const job = await lease(device);
    const big = Buffer.concat([JPEG, Buffer.alloc(70_000)]).toString('base64');
    for (const preview of [Buffer.from('<svg/>').toString('base64'), big, 42]) await reportProgress(job, { phase: 'HACKED', preview });
    expect(await jobService.get(clip.id, ME)).toMatchObject({ phase: 'QUEUED', preview: null });
  });

  it('never shortens the longer lease an upload was given', async () => {
    const { device } = await computer();
    await jobService.enqueue([CLIP], WAN, ME);
    const job = await lease(device);
    await openUpload(job, 'clip.mp4');
    const given = (await state(job._id)).lease_until?.getTime() ?? 0;
    await reportProgress(job, { phase: 'UPLOADING' });
    expect((await state(job._id)).lease_until?.getTime()).toBe(given);
  });

  it('tells the computer to stop once a person cancelled', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const job = await lease(device);
    await expect(jobService.cancel(clip.id, OTHER)).rejects.toThrow('no longer exists');
    expect(await jobService.cancel(clip.id, ME)).toMatchObject({ status: 'RUNNING' });
    await expect(reportProgress(job, { phase: 'SAMPLING' })).resolves.toEqual({ cancel: true });
    await failJob(job, { code: 'CANCELLED' });
    expect(await state(clip.id)).toMatchObject({ status: 'CANCELLED', error: '' });
  });

  it('cancels a clip that has not started at once', async () => {
    await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    expect(await jobService.cancel(clip.id, ME)).toMatchObject({ status: 'CANCELLED' });
  });
});

describe('finishing', () => {
  const stored = async (userId: string, mime = 'video/mp4') => {
    const file = await MediaFileModel.create({ store: 'VPS', url: 'https://api.test/media/clip.mp4', file_id: `vps:${Math.random()}`, file_name: 'clip.mp4', mime_type: mime, size_bytes: 4096, kind: 'VIDEO', folder: '/marketing/video-generation' });
    const session = await UploadSessionModel.create({ user_id: userId, kind: 'LINK', status: 'COMPLETED', media_file_id: String(file._id), expires_at: new Date(Date.now() + 60_000), folder: '/x' });
    return { file, upload_id: String(session._id) };
  };

  it('takes the clip from the upload’s own record, never from what the bridge says', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const job = await lease(device);
    const { file, upload_id } = await stored(ME.id);
    await completeJob(job, device, { upload_id, render_ms: 345_000, url: 'https://evil.test/x.mp4', size_bytes: 1 });
    expect(await state(clip.id)).toMatchObject({
      status: 'READY',
      result: { url: 'https://api.test/media/clip.mp4', media_file_id: String(file._id), size_bytes: 4096, render_ms: 345_000, duration_ms: 3875, gpu_name: 'NVIDIA GeForce RTX 5060 Ti' },
    });
  });

  it('refuses an upload that is missing, somebody else’s, or not a video', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const job = await lease(device);
    await expect(completeJob(job, device, { upload_id: 'x' })).rejects.toThrow('did not reach the server');
    await expect(completeJob(job, device, { upload_id: (await stored(OTHER.id)).upload_id })).rejects.toThrow('did not reach the server');
    await expect(completeJob(job, device, { upload_id: (await stored(ME.id, 'text/html')).upload_id })).rejects.toThrow('not a video');
    expect((await state(clip.id)).status).toBe('RUNNING');
  });

  it('asks for a smaller clip, under a new run, when the card ran out of memory, and fails when it cannot go smaller', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const runs = new Set<string>();
    for (let time = 0; time < 10; time += 1) {
      const job = await leaseNext(device);
      if (!job) break;
      runs.add(job.run_id);
      await failJob(job, { code: 'OUT_OF_MEMORY', message: 'CUDA out of memory' });
    }
    const done = await state(clip.id);
    expect(done).toMatchObject({ status: 'FAILED', error_code: 'OUT_OF_MEMORY' });
    expect(done.params.tiled).toBe(true);
    expect(done.params.frames).toBeLessThan(93);
    expect(runs.size).toBe(done.step_downs + 1);
  });

  it('can be tried again by its owner, and only once it has stopped', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    await expect(jobService.retry(clip.id, ME)).rejects.toThrow('Only a clip that stopped');
    const job = await lease(device);
    await failJob(job, { code: 'RENDER_FAILED', message: 'node error' });
    expect(await jobService.retry(clip.id, ME)).toMatchObject({ status: 'QUEUED', error: null });
    expect((await state(clip.id)).run_id).not.toBe(job.run_id);
    await expect(jobService.retry(clip.id, OTHER)).rejects.toThrow('no longer exists');
  });

  it('learns how long this computer takes', async () => {
    const { device } = await computer();
    await jobService.enqueue([CLIP], WAN, ME);
    const job = await lease(device);
    await completeJob(job, device, { upload_id: (await stored(ME.id)).upload_id, render_ms: 100_000 });
    const { estimate } = await import('../../job.service');
    const { workOf } = await import('../../budget');
    const work = workOf(job.params);
    expect(await estimate(device, WAN, work * 2)).toBe(200_000);
    expect(await estimate(device, 'wan21-1.3b', work)).toBeNull();
  });
});

describe('a job that is no longer this computer’s', () => {
  it('says whether to stop it, wait for it, or forget it', async () => {
    const { device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    expect(await goneReason(device, clip.id)).toBe('REQUEUED');
    await VideoJobModel.updateOne({ _id: clip.id }, { $set: { status: 'READY' } });
    expect(await goneReason(device, clip.id)).toBe('DONE');
    await VideoJobModel.updateOne({ _id: clip.id }, { $set: { status: 'CANCELLED' } });
    expect(await goneReason(device, clip.id)).toBe('CANCELLED');
    expect(await goneReason(device, 'not-an-id')).toBe('CANCELLED');
    expect(await heldJob(device, clip.id)).toBeNull();
    expect(await heldJob(device, 'not-an-id')).toBeNull();
  });
});

describe('the bridge’s routes', () => {
  const app = express().use('/bridge', buildVideoBridgeRouter());
  const as = (id: string, secret: string, path: string) => request(app).post(`/bridge${path}`).set('Authorization', `Bearer ${secret}`).set('X-Device-Id', id);

  it('pair a computer, and answer a wrong code the same as none', async () => {
    const { code } = await deviceService.startPairing(ME);
    expect((await request(app).post('/bridge/pair').send({ code: 'ZZZZZZZZZZ' })).status).toBe(404);
    const res = await request(app).post('/bridge/pair').send({ code, name: 'PC', version: '1.0.0' });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort((a, b) => a.localeCompare(b))).toEqual(['device_id', 'secret']);
  });

  it('turn away anyone without the secret', async () => {
    const { id, secret } = await computer();
    expect((await as(id, 'a'.repeat(64), '/sync').send(REPORT)).status).toBe(401);
    expect((await request(app).post('/bridge/sync').set('X-Device-Id', id).set('Authorization', `Basic ${secret}`).send(REPORT)).status).toBe(401);
    expect((await as(id, 'b'.repeat(64), '/jobs/x/progress').send({})).status).toBe(401);
  });

  it('hand over a job with the sync that asks for one, and only then', async () => {
    const { id, secret } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const busy = await as(id, secret, '/sync').send({ ...REPORT, busy: true });
    expect(busy.body).toEqual({ job: null, reasons: [] });
    const res = await as(id, secret, '/sync').send(REPORT);
    expect(res.body.job).toMatchObject({ id: clip.id, method: 'tools/call' });
  });

  it('answer a computer that cannot render at once, with why', async () => {
    const { id, secret } = await computer();
    const started = Date.now();
    const res = await as(id, secret, '/sync').send({ ...REPORT, comfy: { state: 'NOT_DETECTED' } });
    expect(res.body).toEqual({ job: null, reasons: ['COMFY_NOT_DETECTED'] });
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it('say a job is gone, and why, to a computer that does not hold it', async () => {
    const { id, secret } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    const res = await as(id, secret, `/jobs/${clip.id}/progress`).send({ phase: 'SAMPLING' });
    expect(res.status).toBe(410);
    expect(res.body).toMatchObject({ reason: 'REQUEUED', cancel: false });
  });

  it('open an upload, refuse a clip that never arrived, and take a failure', async () => {
    const { id, secret, device } = await computer();
    const [clip] = await jobService.enqueue([CLIP], WAN, ME);
    await lease(device);
    const upload = await as(id, secret, `/jobs/${clip.id}/upload`).send({ file_name: 'a.mp4' });
    expect(upload.body.upload_url).toMatch(/^https:\/\/api\.test\/upload\?ticket=/);
    const early = await as(id, secret, `/jobs/${clip.id}/complete`).send({ upload_id: upload.body.upload_id });
    expect(early.status).toBe(400);
    expect(early.body.message).toContain('did not reach the server');
    expect((await as(id, secret, `/jobs/${clip.id}/fail`).send({ code: 'UPLOAD_FAILED', message: 'no network' })).body).toEqual({ ok: true });
    expect(await state(clip.id)).toMatchObject({ status: 'FAILED', error_code: 'UPLOAD_FAILED', error: 'no network' });
  });

  it('let a computer remove itself', async () => {
    const { id, secret } = await computer();
    expect((await as(id, secret, '/unpair').send({})).status).toBe(200);
    expect((await as(id, secret, '/sync').send(REPORT)).status).toBe(401);
  });
});

describe('the model list', () => {
  it('is seeded once, and never over what a manager changed', async () => {
    await updateProfile(WAN, { enabled: false, rank: 99, notes: 'Too slow here' }, ME);
    await seedVideoProfiles();
    expect(await VideoProfileModel.findOne({ key: WAN })).toMatchObject({ enabled: false, rank: 99, notes: 'Too slow here', updated_by: ME.email });
    expect(await VideoProfileModel.countDocuments()).toBe(SHIPPED_PROFILES.length);
  });

  it('refuses limits that make no sense', async () => {
    await expect(updateProfile(WAN, { min_vram_mb: 10 }, ME)).rejects.toThrow('GPU memory is between');
    await expect(updateProfile(WAN, { min_ram_mb: -1 }, ME)).rejects.toThrow('RAM is between');
  });
});
