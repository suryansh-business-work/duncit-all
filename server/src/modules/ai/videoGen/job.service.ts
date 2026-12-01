import { randomInt, randomUUID } from 'node:crypto';
import { logs } from '@observability/log';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { UploadSessionModel } from '@modules/platform/uploadedFile/uploadSession.model';
import { uploadSessionService } from '@modules/platform/uploadedFile/uploadSession.service';
import { etaMs, planBudget, stepDown, workOf } from './budget';
import type { IVideoDevice } from './device.model';
import { activeDevice, gateReasons } from './device.service';
import { VideoJobModel, type IVideoJob } from './job.model';
import type { IVideoProfile } from './profile.model';
import { fits, loadProfile, missingFiles, missingNodes } from './profile.service';
import { badInput, bounded, conflict, isId, iso, line, locked, notFound, record, type VideoActor } from './videoGen.shared';
import { OPEN_JOB_STATUSES, type RenderParams, type VideoAspect, type VideoJobKind, type VideoQuality } from './videoGen.types';
import { OUTPUT_NODE, SAMPLER_NODE, buildWorkflow } from './workflow.build';

/** How long a job stays the bridge's without a word from it. */
const LEASE_MS = 90_000;
const MAX_ATTEMPTS = 3;
const MAX_STEP_DOWNS = 4;
const MAX_OPEN_JOBS = 40;
const MAX_PREVIEW_BYTES = 60_000;
const MEASURED = 5;
const MAX_LISTED = 200;
const MAX_SEED = 2_147_483_647;
/** A render is not started on a computer with less memory free than this; it waits instead. */
const MIN_FREE_RAM_MB = 4000;
export const CLIP_FOLDER = '/marketing/video-generation';
const PHASES = new Set(['WAITING_MEMORY', 'QUEUED', 'LOADING', 'SAMPLING', 'DECODING', 'SAVING', 'UPLOADING']);

export interface ClipRequest {
  kind: VideoJobKind;
  project_id: string;
  scene_id: string;
  aspect: VideoAspect;
  quality: VideoQuality;
  seconds: number;
  prompt: string;
  negative: string;
}

/** The computer and model a clip will run on, or the reason it cannot. */
export async function readyComputer(profileKey: string, actor: VideoActor): Promise<{ device: IVideoDevice; profile: IVideoProfile }> {
  const device = await activeDevice(actor.id);
  const reasons = gateReasons(device);
  if (!device || reasons.length > 0) throw locked('Connect a computer with a compatible GPU and ComfyUI running, then generate.', { reasons });
  const profile = await loadProfile(profileKey);
  if (!profile.enabled) throw badInput(`${profile.label} is switched off.`);
  if (!fits(profile, device.hardware)) throw badInput(`${profile.label} needs more GPU memory than this computer has.`);
  const missing = [...missingFiles(profile, device.comfy).map((file) => file.name), ...missingNodes(profile, device.comfy)];
  if (missing.length > 0) throw badInput(`${profile.label} is not fully installed in ComfyUI. Missing: ${missing.join(', ')}.`, { missing });
  return { device, profile };
}

/** How long a clip should take on this computer, from its own last renders; null before the first. */
export async function estimate(device: Pick<IVideoDevice, '_id'>, profileKey: string, work: number): Promise<number | null> {
  const done = await VideoJobModel.find({ device_id: String(device._id), profile_key: profileKey, status: 'READY' })
    .sort({ finished_at: -1 })
    .limit(MEASURED);
  return etaMs(
    done.map((job) => ({ work: workOf(job.params), ms: job.result?.render_ms ?? 0 })),
    work
  );
}

export function toPubJob(job: IVideoJob) {
  return {
    id: String(job._id),
    project_id: job.project_id,
    scene_id: job.scene_id,
    kind: job.kind,
    quality: job.quality,
    profile_label: job.profile_label,
    status: job.status,
    phase: job.progress.phase,
    step: job.progress.step,
    steps: job.progress.steps,
    queue_position: job.progress.queue_position,
    width: job.params.width,
    height: job.params.height,
    frames: job.params.frames,
    fps: job.params.fps,
    sampling_steps: job.params.steps,
    step_downs: job.step_downs,
    error_code: job.error_code || null,
    error: job.error || null,
    url: job.result?.url || null,
    duration_ms: job.result?.duration_ms ?? Math.round((job.params.frames / job.params.fps) * 1000),
    render_ms: job.result?.render_ms ?? 0,
    gpu_name: job.result?.gpu_name ?? '',
    created_at: iso(job.created_at),
    started_at: iso(job.started_at),
    finished_at: iso(job.finished_at),
  };
}

async function own(id: string, actor: VideoActor): Promise<IVideoJob> {
  const job = isId(id) ? await VideoJobModel.findOne({ _id: id, user_id: actor.id }) : null;
  if (!job) throw notFound('That clip no longer exists.');
  return job;
}

const stillOpen = (job: Pick<IVideoJob, '_id'>) => ({ _id: job._id, status: { $in: OPEN_JOB_STATUSES } });
const ended = (status: 'FAILED' | 'CANCELLED', code: string, message: string) => ({
  $set: { status, error_code: code, error: message.slice(0, 500), finished_at: new Date(), lease_until: null, preview: null },
});

/* ------------------------------------- the page's side ------------------------------------ */

export const jobService = {
  async enqueue(requests: readonly ClipRequest[], profileKey: string, actor: VideoActor) {
    if (requests.length === 0) throw badInput('Pick at least one scene to generate.');
    const { device, profile } = await readyComputer(profileKey, actor);
    const open = await VideoJobModel.countDocuments({ user_id: actor.id, status: { $in: OPEN_JOB_STATUSES } });
    if (open + requests.length > MAX_OPEN_JOBS) throw conflict(`At most ${MAX_OPEN_JOBS} clips can wait at once. Let some finish first.`);
    const jobs = await VideoJobModel.create(
      requests.map((request) => {
        const { tier: _tier, duration_ms: _duration, notes: _notes, ...budget } = planBudget({
          profile,
          hardware: device.hardware,
          aspect: request.aspect,
          quality: request.quality,
          seconds: request.seconds,
        });
        return {
          kind: request.kind,
          project_id: request.project_id,
          scene_id: request.scene_id,
          quality: request.quality,
          aspect: request.aspect,
          profile_key: profile.key,
          profile_label: profile.label,
          device_id: String(device._id),
          user_id: actor.id,
          user_email: actor.email,
          run_id: randomUUID(),
          params: { ...budget, seed: randomInt(MAX_SEED), prompt: request.prompt, negative: request.negative },
        };
      })
    );
    return jobs.map(toPubJob);
  },

  async listForProject(projectId: string) {
    const jobs = await VideoJobModel.find({ project_id: projectId }).sort({ created_at: -1 }).limit(MAX_LISTED);
    return jobs.map(toPubJob);
  },

  /** One clip with its preview frame, as the page follows it while it renders. */
  async get(id: string, actor: VideoActor) {
    const job = isId(id) ? await VideoJobModel.findOne({ _id: id, user_id: actor.id }).select('+preview') : null;
    if (!job) throw notFound('That clip no longer exists.');
    return { ...toPubJob(job), preview: job.preview ? `data:image/jpeg;base64,${job.preview.toString('base64')}` : null };
  },

  /** A waiting clip stops at once; one that is rendering stops when the bridge next reports. */
  async cancel(id: string, actor: VideoActor) {
    const job = await own(id, actor);
    const waiting = await VideoJobModel.findOneAndUpdate({ _id: job._id, status: 'QUEUED' }, ended('CANCELLED', '', ''), { new: true });
    if (waiting) return toPubJob(waiting);
    const asked = await VideoJobModel.findOneAndUpdate(stillOpen(job), { $set: { cancel_requested: true } }, { new: true });
    return toPubJob(asked ?? job);
  },

  /** The same clip again: the same prompt and seed, on the computer connected now. */
  async retry(id: string, actor: VideoActor) {
    const job = await own(id, actor);
    if (job.status !== 'FAILED' && job.status !== 'CANCELLED') throw conflict('Only a clip that stopped can be tried again.');
    const { device } = await readyComputer(job.profile_key, actor);
    const again = await VideoJobModel.findOneAndUpdate(
      { _id: job._id, status: job.status },
      {
        $set: {
          status: 'QUEUED',
          device_id: String(device._id),
          run_id: randomUUID(),
          attempts: 0,
          step_downs: 0,
          cancel_requested: false,
          error: '',
          error_code: '',
          progress: { phase: 'QUEUED', step: 0, steps: 0, queue_position: 0 },
          started_at: null,
          finished_at: null,
        },
      },
      { new: true }
    );
    if (!again) throw conflict('That clip has already been started again.');
    return toPubJob(again);
  },
};

/* ------------------------------------ the bridge's side ----------------------------------- */

/** A rendered prompt's file name: the job's own, so it can be found again after any restart. */
export const prefixOf = (job: Pick<IVideoJob, 'run_id'>): string => `duncit/${job.run_id}`;

/** A job whose lease ran out goes back in the queue, or fails once it has had its chances. */
export async function recoverExpired(deviceId: string): Promise<void> {
  const expired = { device_id: deviceId, status: { $in: ['RUNNING', 'UPLOADING'] }, lease_until: { $lt: new Date() } };
  await VideoJobModel.updateMany({ ...expired, cancel_requested: true }, ended('CANCELLED', '', ''));
  await VideoJobModel.updateMany(
    { ...expired, attempts: { $gte: MAX_ATTEMPTS } },
    ended('FAILED', 'CONNECTION_LOST', 'The computer stopped reporting while this clip was rendering.')
  );
  await VideoJobModel.updateMany(expired, { $set: { status: 'QUEUED', lease_until: null } });
}

/** The oldest job waiting for this computer, now leased to it; null when it is busy or there is none. */
export async function leaseNext(device: IVideoDevice): Promise<IVideoJob | null> {
  const deviceId = String(device._id);
  await recoverExpired(deviceId);
  if (gateReasons(device).length > 0) return null;
  const busy = await VideoJobModel.exists({ device_id: deviceId, status: { $in: ['RUNNING', 'UPLOADING'] } });
  if (busy) return null;
  return VideoJobModel.findOneAndUpdate(
    { device_id: deviceId, status: 'QUEUED' },
    { $set: { status: 'RUNNING', lease_until: new Date(Date.now() + LEASE_MS), started_at: new Date() }, $inc: { attempts: 1 } },
    // Clips asked for together share an instant; their ids keep the order they were asked in.
    { new: true, sort: { created_at: 1, _id: 1 } }
  );
}

/**
 * The job as the bridge runs it: an MCP `tools/call`, the same message a chat
 * client on that computer would send its MCP server, so there is one way in.
 */
export async function toolCall(job: IVideoJob) {
  const profile = await loadProfile(job.profile_key);
  return {
    jsonrpc: '2.0' as const,
    id: String(job._id),
    method: 'tools/call' as const,
    params: {
      name: 'comfy_run_workflow',
      arguments: {
        run_id: job.run_id,
        workflow: buildWorkflow(profile, job.params, prefixOf(job)),
        output_node: OUTPUT_NODE,
        sampler_node: SAMPLER_NODE,
        min_free_ram_mb: MIN_FREE_RAM_MB,
      },
    },
  };
}

/**
 * Why a job is no longer this computer's: CANCELLED is to be stopped there,
 * REQUEUED will come back under the same run, DONE is finished either way.
 */
export async function goneReason(device: IVideoDevice, id: string): Promise<'CANCELLED' | 'REQUEUED' | 'DONE'> {
  const job = isId(id) ? await VideoJobModel.findOne({ _id: id, device_id: String(device._id) }).select('status cancel_requested') : null;
  if (job?.status === 'QUEUED') return 'REQUEUED';
  return job?.status === 'READY' ? 'DONE' : 'CANCELLED';
}

/** A job this computer still holds, or null: not its own, finished, or given away. */
export function heldJob(device: IVideoDevice, id: string): Promise<IVideoJob | null> {
  if (!isId(id)) return Promise.resolve(null);
  return VideoJobModel.findOne({ _id: id, device_id: String(device._id), status: { $in: ['RUNNING', 'UPLOADING'] } }).exec();
}

function previewOf(value: unknown): Buffer | null {
  if (typeof value !== 'string' || value.length > MAX_PREVIEW_BYTES * 2) return null;
  const bytes = Buffer.from(value, 'base64');
  const jpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8;
  return jpeg && bytes.length <= MAX_PREVIEW_BYTES ? bytes : null;
}

/** The bridge's report; it keeps the lease and answers whether to stop. */
export async function reportProgress(job: IVideoJob, report: unknown): Promise<{ cancel: boolean }> {
  const item = record(report);
  const phase = line(item.phase, 20);
  const preview = previewOf(item.preview);
  const updated = await VideoJobModel.findOneAndUpdate(
    stillOpen(job),
    {
      // Never shortened: the upload's longer lease must outlive the reports made while it runs.
      $max: { lease_until: new Date(Date.now() + LEASE_MS) },
      $set: {
        progress: {
          phase: PHASES.has(phase) ? phase : job.progress.phase,
          step: Math.round(bounded(item.step, 0, 10_000, job.progress.step)),
          steps: Math.round(bounded(item.steps, 0, 10_000, job.progress.steps)),
          queue_position: Math.round(bounded(item.queue_position, 0, 10_000, 0)),
        },
        ...(preview ? { preview } : {}),
      },
    },
    { new: true }
  );
  return { cancel: !updated || updated.cancel_requested };
}

/** A one-time link for the finished clip. It is kept in the database, so a restart does not lose it; asking again is safe. */
export async function openUpload(job: IVideoJob, fileName: unknown) {
  await VideoJobModel.updateOne(stillOpen(job), {
    $set: { status: 'UPLOADING', 'progress.phase': 'UPLOADING', lease_until: new Date(Date.now() + LEASE_MS * 4) },
  });
  const link = await uploadSessionService.createLink({
    userId: job.user_id,
    folder: CLIP_FOLDER,
    fileName: line(fileName, 120) || `${job.run_id}.mp4`,
    mimeType: 'video/mp4',
    storage: 'VPS',
    visibility: 'PUBLIC',
    surface: 'PORTALS',
    description: 'A clip rendered by Video Generation.',
    meta: { userId: job.user_id, origin: 'marketing.duncit.com', source: 'UPLOAD', surface: 'PORTALS' },
  });
  return { upload_id: link.upload_id, upload_url: link.upload_url };
}

/** The clip the bridge says it sent, read from the upload's own record — never from the bridge's word. */
async function storedClip(job: IVideoJob, uploadId: string) {
  const session = isId(uploadId) ? await UploadSessionModel.findOne({ _id: uploadId, user_id: job.user_id, status: 'COMPLETED' }) : null;
  const file = session?.media_file_id ? await MediaFileModel.findById(session.media_file_id) : null;
  if (!file) throw badInput('The clip did not reach the server. Send it again.');
  if (!file.mime_type.startsWith('video/')) throw badInput('The file that arrived is not a video.');
  return file;
}

export async function completeJob(job: IVideoJob, device: IVideoDevice, report: unknown): Promise<void> {
  const item = record(report);
  const file = await storedClip(job, line(item.upload_id, 40));
  await VideoJobModel.updateOne(stillOpen(job), {
    $set: {
      status: 'READY',
      result: {
        url: file.url,
        media_file_id: String(file._id),
        size_bytes: file.size_bytes,
        duration_ms: Math.round((job.params.frames / job.params.fps) * 1000),
        render_ms: Math.round(bounded(item.render_ms, 0, 24 * 3_600_000, 0)),
        gpu_name: device.hardware.gpu_name,
      },
      finished_at: new Date(),
      lease_until: null,
      preview: null,
      error: '',
      error_code: '',
    },
  });
}

/** Out of memory: the same clip again, smaller, under a new run id so ComfyUI does not answer with the failed one. */
async function retrySmaller(job: IVideoJob): Promise<boolean> {
  if (job.step_downs >= MAX_STEP_DOWNS) return false;
  const profile = await loadProfile(job.profile_key);
  const plain = (job.toObject() as { params: RenderParams }).params;
  const smaller = stepDown(plain, profile, job.aspect);
  if (!smaller) return false;
  const updated = await VideoJobModel.updateOne(stillOpen(job), {
    $set: { status: 'QUEUED', params: smaller, run_id: randomUUID(), lease_until: null, attempts: 0, preview: null },
    $inc: { step_downs: 1 },
  });
  return updated.modifiedCount === 1;
}

/** The bridge gave up on a job: cancelled, out of memory (asked for again, smaller), or failed with its reason. */
export async function failJob(job: IVideoJob, report: unknown): Promise<void> {
  const item = record(report);
  const code = line(item.code, 40) || 'RENDER_FAILED';
  if (code === 'CANCELLED') {
    await VideoJobModel.updateOne(stillOpen(job), ended('CANCELLED', '', ''));
    return;
  }
  if (code === 'OUT_OF_MEMORY' && (await retrySmaller(job))) return;
  logs.server.warn('video-gen', 'clipFailed', { job_id: String(job._id), code });
  await VideoJobModel.updateOne(stillOpen(job), ended('FAILED', code, line(item.message, 500) || 'ComfyUI could not render this clip.'));
}
