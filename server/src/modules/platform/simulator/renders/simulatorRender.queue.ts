import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { recordSimulatorEvent } from '../events/simulatorEvent.recorder';
import { collectFromWorker, internalMediaUrl, keepBytes, storeTogether } from '../recordings/simulatorMedia';
import { SimulatorRecordingModel } from '../recordings/simulatorRecording.model';
import { RENDER_PENDING, RENDER_RUNNING, type RenderStatus } from '../simulator.constants';
import { SimulatorProjectModel, type ISimulatorProject } from '../studio/simulatorProject.model';
import { toSrt, type Timeline } from '../studio/simulatorTimeline';
import { WorkerRefusal, isGone, isWorkerConfigured, workerJson } from '../worker/simulatorWorker.client';
import type { WorkerRender } from '../worker/simulatorWorker.types';
import { SimulatorRenderModel, type ISimulatorRender } from './simulatorRender.model';

/**
 * Moves the render queue one step, from one process at a time (the scheduler
 * leader): follows the job that is running, or starts the oldest that waits.
 */

const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 60_000;

/** Trying these again gives the same answer. */
const FINAL_CODES: ReadonlySet<string> = new Set(['UNEXPECTED_OUTPUT', 'UNEXPECTED_LENGTH', 'MEDIA_GONE', 'INVALID_REQUEST']);

const PHASE: Record<WorkerRender['phase'], RenderStatus> = {
  PREPARING: 'PREPARING',
  RENDERING: 'RENDERING',
  FINISHING: 'PROCESSING',
  VALIDATING: 'VALIDATING',
  READY: 'UPLOADING',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
};

const introOf = ({ brand }: Timeline): number => (brand.intro.enabled ? brand.intro.duration_ms : 0);

async function note(doc: ISimulatorRender, type: string, result: 'OK' | 'FAILED'): Promise<void> {
  await recordSimulatorEvent({
    category: 'VIDEO',
    type,
    result,
    operation: 'render',
    project_id: doc.project_id,
    error_code: doc.error_code,
    message: doc.error_message,
    duration_ms: doc.started_at ? Date.now() - doc.started_at.getTime() : 0,
    data: { render: String(doc._id), attempts: doc.attempts, size_bytes: doc.size_bytes },
  });
}

/** Writes a change to a job this queue still has; null once somebody cancelled it. */
const change = (doc: ISimulatorRender, set: Record<string, unknown>) =>
  SimulatorRenderModel.findOneAndUpdate({ _id: doc._id, status: { $in: RENDER_PENDING } }, { $set: set }, { new: true });

async function fail(doc: ISimulatorRender, code: string, message: string): Promise<void> {
  const final = FINAL_CODES.has(code);
  const again = !final && doc.attempts < MAX_ATTEMPTS;
  const error = { error_code: code, error_message: message };
  const failed = again
    ? await change(doc, { ...error, status: 'QUEUED', progress: 0, run_after: new Date(Date.now() + RETRY_DELAY_MS * doc.attempts) })
    : await change(doc, { ...error, status: final ? 'FAILED' : 'DEAD', finished_at: new Date() });
  if (failed) await note(failed, again ? 'RENDER_WILL_RETRY' : 'RENDER_FAILED', 'FAILED');
}

/** The composition's input: the timeline, and a private link for each file it uses. */
export async function renderProps(doc: ISimulatorRender, project: Pick<ISimulatorProject, 'assets'>): Promise<Record<string, unknown> | null> {
  const timeline = doc.timeline as Timeline;
  const ids = [...new Set(timeline.clips.map((clip) => clip.recording_id))];
  const recordings = await SimulatorRecordingModel.find({ _id: { $in: ids }, status: 'READY' }).lean();
  if (recordings.length !== ids.length) return null;
  const used = new Set([...timeline.audio, ...timeline.images].map((entry) => entry.asset_id));
  return {
    timeline,
    recordings: recordings.map((entry) => ({
      id: String(entry._id),
      url: internalMediaUrl(entry.file_id),
      width: entry.width,
      height: entry.height,
      interactions: entry.interactions.map(({ at_ms, type, x, y }) => ({ at_ms, type, x, y })),
    })),
    assets: project.assets.filter((asset) => used.has(asset.id)).map((asset) => ({ id: asset.id, kind: asset.kind, url: internalMediaUrl(asset.file_id) })),
  };
}

async function begin(doc: ISimulatorRender): Promise<void> {
  const project = await SimulatorProjectModel.findById(doc.project_id).lean();
  const props = project ? await renderProps(doc, project) : null;
  if (!props) {
    await fail(doc, 'MEDIA_GONE', 'A recording this video uses is no longer there');
    return;
  }
  const begun = await change(doc, { status: 'PREPARING', attempts: doc.attempts + 1, started_at: new Date(), progress: 0, error_code: '', error_message: '' });
  if (!begun) return;
  try {
    await workerJson<WorkerRender>('render', '/renders', {
      method: 'POST',
      body: { id: String(doc._id), props, crf: doc.crf, expect: { width: doc.width, height: doc.height, duration_ms: doc.duration_ms } },
    });
  } catch (error) {
    const code = error instanceof WorkerRefusal ? error.workerCode : 'WORKER_UNREACHABLE';
    await fail(begun, code, error instanceof Error ? error.message : 'The render worker did not answer');
  }
}

/** The job was cancelled while its file was on the way: the file is not kept. */
class Cancelled extends Error {}

async function collect(doc: ISimulatorRender, state: WorkerRender): Promise<void> {
  const id = String(doc._id);
  const timeline = doc.timeline as Timeline;
  const captions = timeline.captions.enabled ? timeline.captions.cues : [];
  const completed = await storeTogether(async (keep) => {
    const video = await keep(collectFromWorker('render', `/renders/${id}/file`, `simulator-video-${id}.mp4`, state.checksum));
    const poster = await keep(collectFromWorker('render', `/renders/${id}/poster`, `simulator-video-${id}.jpg`));
    const subtitles = captions.length > 0 ? await keep(keepBytes(Buffer.from(toSrt(captions, introOf(timeline))), `simulator-video-${id}.srt`)) : null;
    const changed = await change(doc, {
      status: 'COMPLETED',
      progress: 100,
      file_id: video.file_id,
      poster_file_id: poster.file_id,
      subtitles_file_id: subtitles?.file_id ?? '',
      size_bytes: video.size_bytes,
      checksum: video.checksum,
      codec: state.facts?.codec ?? '',
      duration_ms: state.facts?.duration_ms ?? doc.duration_ms,
      finished_at: new Date(),
    });
    if (!changed) throw new Cancelled();
    return changed;
  });
  await note(completed, 'RENDER_COMPLETED', 'OK');
  await workerJson('render', `/renders/${id}`, { method: 'DELETE' }).catch(() => undefined);
}

function collectCode(error: unknown): string {
  if (error instanceof WorkerRefusal) return isGone(error) ? 'WORKER_RESTARTED' : error.workerCode;
  return error instanceof GraphQLError ? String(error.extensions.code) : 'COLLECT_FAILED';
}

/** A file that does not arrive is a failed try like any other: the job must never hold up the queue. */
async function collectOrFail(doc: ISimulatorRender, state: WorkerRender): Promise<void> {
  try {
    await collect(doc, state);
  } catch (error) {
    if (error instanceof Cancelled) return;
    await fail(doc, collectCode(error), error instanceof Error ? error.message : 'The finished video could not be stored');
  }
}

async function follow(doc: ISimulatorRender): Promise<void> {
  try {
    const state = await workerJson<WorkerRender>('render', `/renders/${doc._id}`);
    if (state.phase === 'FAILED') {
      await fail(doc, state.code, state.message);
      return;
    }
    const changed = await change(doc, { status: PHASE[state.phase], progress: state.progress });
    if (changed && state.phase === 'READY') await collectOrFail(changed, state);
  } catch (error) {
    if (isGone(error)) await fail(doc, 'WORKER_RESTARTED', 'The render worker restarted');
    else logs.server.warn('simulator', 'render', { error, render: String(doc._id) });
  }
}

/** One tick. True when it did something. */
export async function pumpRenders(): Promise<boolean> {
  const running = await SimulatorRenderModel.findOne({ status: { $in: RENDER_RUNNING } }).sort({ started_at: 1 });
  if (running) {
    await follow(running);
    return true;
  }
  const next = await SimulatorRenderModel.findOne({ status: 'QUEUED', run_after: { $lte: new Date() } }).sort({ created_at: 1 });
  // With no worker the job waits; it does not use up its tries on a machine that is not there.
  if (!next || !(await isWorkerConfigured('render'))) return false;
  await begin(next);
  return true;
}
