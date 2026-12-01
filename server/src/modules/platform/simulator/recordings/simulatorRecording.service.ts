import { z } from 'zod';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { validate } from '@utils/validate';
import { MediaFileModel } from '@modules/platform/uploadedFile/uploadedFile.model';
import { isSuperAdmin, type SimulatorActor } from '../access/simulatorAccess.service';
import { simulatorApplicationService } from '../registry/simulatorApplication.service';
import { SimulatorSessionModel, type ISimulatorSession } from '../sessions/simulatorSession.model';
import { assertAiMayDrive, drivableSession } from '../sessions/simulatorSession.store';
import { simulatorSettings } from '../settings/simulatorSettings.store';
import { OBJECT_ID } from '../simulator.constants';
import { badInput, conflict, forbidden, notFound } from '../simulator.errors';
import { SimulatorAccountModel } from '../vault/simulatorAccount.model';
import { isGone, workerJson } from '../worker/simulatorWorker.client';
import type { WorkerRecording, WorkerSessionInfo } from '../worker/simulatorWorker.types';
import { collectFromWorker, removeMedia, storeTogether } from './simulatorMedia';
import { SimulatorRecordingModel, type ISimulatorRecording } from './simulatorRecording.model';
import { logRecording, ownedRecording, toRecordingPub, visibleRecording, type RecordingPub } from './simulatorRecording.store';
import { VIDEO_ASPECTS, VIDEO_PRESETS, containBox, videoSize } from './simulatorShape';

const startInput = z.object({
  title: z.string().trim().max(120).default(''),
  preset: z.enum(VIDEO_PRESETS).default('1080P'),
  aspect: z.enum(VIDEO_ASPECTS).default('DEVICE'),
  width: z.number().int().nullish(),
  height: z.number().int().nullish(),
  fps: z.union([z.literal(24), z.literal(30), z.literal(60)]).nullish(),
});

const markerInput = z.object({ label: z.string().trim().min(1).max(80) });
const editInput = z.object({ title: z.string().trim().min(2).max(120), shared: z.boolean() });
const reviewInput = z.object({ status: z.enum(['APPROVED', 'REJECTED']), note: z.string().trim().max(500).default('') });
const voiceInput = z.object({ media_id: z.string().regex(OBJECT_ID), at_ms: z.number().int().min(0), note: z.string().trim().max(200).default('') });

const DAY_MS = 24 * 60 * 60 * 1000;
const STOP_TIMEOUT_MS = 180_000;

const path = (doc: Pick<ISimulatorRecording, '_id'>, rest = ''): string => `/recordings/${String(doc._id)}${rest}`;

/** Recording starts only once the session is past its sign-in, so no sign-in is ever in a frame. */
async function assertRecordable(session: ISimulatorSession): Promise<void> {
  const application = await simulatorApplicationService.load(session.application_id);
  if (!application.recording_allowed) throw forbidden('This application may not be recorded.', 'RECORDING_NOT_ALLOWED');
  if (session.recording_id) throw conflict('This session is already being recorded.', 'ALREADY_RECORDING');
  if (session.status !== 'ACTIVE') throw conflict('Finish signing in before recording.', 'AUTHENTICATION_REQUIRED');
  if (!session.account_id) return;
  const account = await SimulatorAccountModel.findById(session.account_id).select('allowed_operations').lean();
  if (!account?.allowed_operations.includes('RECORDING')) throw forbidden('This account may not be recorded.', 'OPERATION_NOT_ALLOWED');
}

/** The session whose recording this actor may control now. */
async function controlledSession(sessionId: string, actor: SimulatorActor): Promise<ISimulatorSession> {
  const session = await drivableSession(sessionId, actor);
  assertAiMayDrive(session, actor);
  return session;
}

async function activeRecording(session: ISimulatorSession): Promise<ISimulatorRecording> {
  const doc = session.recording_id ? await SimulatorRecordingModel.findById(session.recording_id) : null;
  if (!doc) throw conflict('This session is not being recorded.', 'NOT_RECORDING');
  return doc;
}

const releaseSession = (doc: ISimulatorRecording) =>
  SimulatorSessionModel.updateOne({ _id: doc.session_id, recording_id: String(doc._id) }, { $set: { recording_id: '' } });

/** A press is measured on the browser's own screen; in the file that screen may have bars beside it. */
function applyWorker(doc: ISimulatorRecording, state: WorkerRecording): void {
  const box = containBox({ width: doc.native_width, height: doc.native_height }, doc);
  doc.set({
    duration_ms: state.duration_ms,
    markers: state.markers,
    interactions: state.interactions.map((entry) => ({ ...entry, x: box.left + entry.x * box.width, y: box.top + entry.y * box.height })),
    idle: state.idle,
    pause_reason: state.pause_reason,
  });
}

async function fail(doc: ISimulatorRecording, code: string, message: string): Promise<void> {
  doc.set({ status: 'FAILED', error_code: code, error_message: message, finished_at: new Date() });
  await doc.save();
  await releaseSession(doc);
  await logRecording(doc, { type: 'FAILED', result: 'FAILED', error_code: code, message });
}

/** Brings a finished file here. Only once it is here, whole, is the recording READY. */
async function store(doc: ISimulatorRecording, state: WorkerRecording): Promise<void> {
  const name = `simulator-${String(doc._id)}`;
  const { video, poster } = await storeTogether(async (keep) => ({
    video: await keep(collectFromWorker('browser', path(doc, '/file'), `${name}.mp4`, state.checksum)),
    poster: await keep(collectFromWorker('browser', path(doc, '/poster'), `${name}.jpg`)),
  }));
  doc.set({
    status: 'READY',
    file_id: video.file_id,
    poster_file_id: poster.file_id,
    size_bytes: video.size_bytes,
    checksum: video.checksum,
    codec: state.facts?.codec ?? '',
    width: state.facts?.width ?? doc.width,
    height: state.facts?.height ?? doc.height,
    duration_ms: state.facts?.duration_ms ?? state.duration_ms,
    finished_at: new Date(),
  });
  await doc.save();
}

const MAX_COLLECTS = 3;

/** A file that does not arrive is tried again by the poll, and then given up on. */
async function noteCollectFailure(doc: ISimulatorRecording, error: unknown): Promise<void> {
  doc.set({ status: 'FINALIZING', collect_failures: doc.collect_failures + 1 });
  const message = error instanceof Error ? error.message : 'The file could not be stored';
  if (doc.collect_failures >= MAX_COLLECTS) await fail(doc, 'COLLECT_FAILED', message);
  else await doc.save();
}

async function collect(doc: ISimulatorRecording, state: WorkerRecording): Promise<void> {
  try {
    await store(doc, state);
  } catch (error) {
    if (!isGone(error)) await noteCollectFailure(doc, error);
    throw error;
  }
  await releaseSession(doc);
  await logRecording(doc, { type: 'READY', result: 'OK', duration_ms: doc.duration_ms, data: { size_bytes: doc.size_bytes, width: doc.width, height: doc.height } });
  await workerJson('browser', path(doc), { method: 'DELETE' }).catch(() => undefined);
}

const MAKING = ['RECORDING', 'PAUSED', 'FINALIZING'] as const;

/** The worker has let go of it. One that was finished or thrown away while this waited is not lost. */
async function lost(doc: ISimulatorRecording): Promise<void> {
  if (!(await SimulatorRecordingModel.exists({ _id: doc._id, status: { $in: MAKING } }))) return;
  await fail(doc, 'LOST', 'The worker restarted before the recording was finished');
}

/** Two collects of the same recording (a Stop click and the poll) would store the file twice. */
const collecting = new Set<string>();

async function settle(doc: ISimulatorRecording, state: WorkerRecording): Promise<ISimulatorRecording> {
  const id = String(doc._id);
  applyWorker(doc, state);
  if (state.state === 'FAILED') {
    await fail(doc, state.code, state.message);
    return doc;
  }
  if (state.state !== 'READY') {
    doc.status = state.state;
    await doc.save();
    return doc;
  }
  if (collecting.has(id)) return doc;
  collecting.add(id);
  try {
    await collect(doc, state);
  } finally {
    collecting.delete(id);
  }
  return doc;
}

export const simulatorRecordingService = {
  async start(sessionId: string, raw: unknown, actor: SimulatorActor): Promise<RecordingPub> {
    const input = await validate(startInput, raw);
    const session = await controlledSession(sessionId, actor);
    await assertRecordable(session);
    const settings = await simulatorSettings();
    const native = await workerJson<WorkerSessionInfo>('browser', `/sessions/${sessionId}`);
    const size = videoSize(input.preset, input.aspect, { width: native.width, height: native.height }, { width: input.width ?? 0, height: input.height ?? 0 });
    const now = new Date();
    const doc = await SimulatorRecordingModel.create({
      title: input.title || `${session.application_name} — ${session.device_name}`,
      owner_id: actor.id,
      session_id: sessionId,
      correlation_id: session.correlation_id,
      application_key: session.application_key,
      application_name: session.application_name,
      environment: session.environment,
      device_name: session.device_name,
      account_label: session.account_label,
      status: 'RECORDING',
      preset: input.preset,
      aspect: input.aspect,
      ...size,
      fps: input.fps ?? settings.recording.default_fps,
      native_width: session.browser === 'CHROMIUM' ? native.capture_width : native.width,
      native_height: session.browser === 'CHROMIUM' ? native.capture_height : native.height,
      retention_until: new Date(now.getTime() + settings.recording.raw_retention_days * DAY_MS),
      started_at: now,
    });
    try {
      await workerJson<WorkerRecording>('browser', `/sessions/${sessionId}/recordings`, {
        method: 'POST',
        body: { id: String(doc._id), ...size, fps: doc.fps, max_ms: settings.limits.max_recording_minutes * 60_000 },
      });
    } catch (error) {
      await fail(doc, 'START_FAILED', error instanceof Error ? error.message : 'The recording could not start');
      throw error;
    }
    session.recording_id = String(doc._id);
    await session.save();
    await logRecording(doc, { type: 'STARTED', result: 'OK', actor, data: { ...size, fps: doc.fps } });
    return toRecordingPub(doc);
  },

  async pause(sessionId: string, actor: SimulatorActor): Promise<RecordingPub> {
    const doc = await activeRecording(await controlledSession(sessionId, actor));
    const state = await workerJson<WorkerRecording>('browser', path(doc, '/pause'), { method: 'POST', body: {} });
    return toRecordingPub(await settle(doc, state));
  },

  async resume(sessionId: string, actor: SimulatorActor): Promise<RecordingPub> {
    const doc = await activeRecording(await controlledSession(sessionId, actor));
    const state = await workerJson<WorkerRecording>('browser', path(doc, '/resume'), { method: 'POST', body: {} });
    return toRecordingPub(await settle(doc, state));
  },

  async marker(sessionId: string, raw: unknown, actor: SimulatorActor): Promise<RecordingPub> {
    const { label } = await validate(markerInput, raw);
    const doc = await activeRecording(await controlledSession(sessionId, actor));
    const marker = await workerJson<{ at_ms: number; label: string }>('browser', path(doc, '/markers'), { method: 'POST', body: { label } });
    doc.markers.push(marker);
    await doc.save();
    return toRecordingPub(doc);
  },

  async stop(sessionId: string, actor: SimulatorActor): Promise<RecordingPub> {
    await controlledSession(sessionId, actor);
    return simulatorRecordingService.finish(sessionId, actor);
  },

  /** Ends what a scenario run itself began recording, also when a person has taken the session over since. */
  async finish(sessionId: string, actor: SimulatorActor): Promise<RecordingPub> {
    const doc = await activeRecording(await drivableSession(sessionId, actor));
    const state = await workerJson<WorkerRecording>('browser', path(doc, '/stop'), { method: 'POST', body: {}, timeoutMs: STOP_TIMEOUT_MS });
    await logRecording(doc, { type: 'STOPPED', result: 'OK', actor });
    return toRecordingPub(await settle(doc, state));
  },

  /** Throws away what is being recorded and starts again, with the same shape. */
  async restart(sessionId: string, actor: SimulatorActor): Promise<RecordingPub> {
    const doc = await activeRecording(await controlledSession(sessionId, actor));
    await workerJson('browser', path(doc), { method: 'DELETE' });
    doc.set({ status: 'DELETED', deleted_at: new Date(), deleted_by_id: actor.id, error_code: 'RESTARTED' });
    await doc.save();
    await releaseSession(doc);
    await logRecording(doc, { type: 'RESTARTED', result: 'OK', actor });
    return simulatorRecordingService.start(
      sessionId,
      { title: doc.title, preset: doc.preset, aspect: doc.aspect, width: doc.width, height: doc.height, fps: doc.fps },
      actor
    );
  },

  get: async (id: string, actor: SimulatorActor) => toRecordingPub(await visibleRecording(id, actor)),

  /** The link to the original, as a file; the download itself is written down. */
  async download(id: string, actor: SimulatorActor): Promise<{ url: string; file_name: string }> {
    const doc = await visibleRecording(id, actor);
    if (doc.status !== 'READY') throw conflict('The recording is not ready.', 'NOT_READY');
    await logRecording(doc, { type: 'DOWNLOADED', result: 'OK', actor });
    const { url } = await toRecordingPub(doc);
    return { url: `${url}?download=1`, file_name: `${doc.title.replaceAll(/[^\w -]+/g, '').trim() || 'recording'}.mp4` };
  },

  async update(id: string, raw: unknown, actor: SimulatorActor): Promise<RecordingPub> {
    const input = await validate(editInput, raw);
    const doc = await ownedRecording(id, actor);
    doc.set(input);
    await doc.save();
    return toRecordingPub(doc);
  },

  /** Somebody watched it and says whether it shows anything it should not. */
  async review(id: string, raw: unknown, actor: SimulatorActor): Promise<RecordingPub> {
    const input = await validate(reviewInput, raw);
    const doc = await visibleRecording(id, actor);
    if (actor.kind === 'AI') throw forbidden('Only a person can review a recording.', 'HUMAN_ONLY');
    if (doc.status !== 'READY') throw conflict('The recording is not ready.', 'NOT_READY');
    const { publishing } = await simulatorSettings();
    const own = doc.owner_id === actor.id && !isSuperAdmin(actor);
    if (publishing.separate_approver && own) throw forbidden('Somebody else has to review your own recording.', 'OWN_RECORDING');
    doc.set({ privacy_status: input.status, privacy_note: input.note, privacy_reviewer_id: actor.id, privacy_reviewed_at: new Date() });
    await doc.save();
    await logRecording(doc, { type: 'PRIVACY_REVIEWED', result: input.status === 'APPROVED' ? 'OK' : 'DENIED', actor, message: input.note });
    return toRecordingPub(doc);
  },

  async addVoiceNote(id: string, raw: unknown, actor: SimulatorActor): Promise<RecordingPub> {
    const input = await validate(voiceInput, raw);
    const doc = await ownedRecording(id, actor);
    const media = await MediaFileModel.findOne({ _id: input.media_id, status: 'ACTIVE', uploaded_by_id: actor.id }).select('mime_type').lean();
    if (!media) throw notFound('file');
    if (!media.mime_type.startsWith('audio/')) throw badInput('A voice note must be an audio file.', 'media_id');
    doc.voice_notes.push({ ...input, created_at: new Date() });
    await doc.save();
    return toRecordingPub(doc);
  },

  async remove(id: string, actor: SimulatorActor): Promise<boolean> {
    const doc = await ownedRecording(id, actor);
    if (!['READY', 'FAILED'].includes(doc.status)) throw conflict('Stop the recording first.', 'RECORDING');
    await dropFiles(doc, actor.id);
    await logRecording(doc, { type: 'DELETED', result: 'OK', actor });
    return true;
  },

  /** What the worker says about every recording still being made, and the files it has finished. */
  async poll(): Promise<number> {
    const docs = await SimulatorRecordingModel.find({ status: { $in: MAKING } });
    await inSequence(docs, async (doc) => {
      try {
        await settle(doc, await workerJson<WorkerRecording>('browser', path(doc)));
      } catch (error) {
        if (isGone(error)) await lost(doc);
        else logs.server.warn('simulator', 'recordings', { error, recording: String(doc._id) });
      }
    });
    return docs.length;
  },

  /** Removes the originals whose time is up. What was published from them has its own copy. */
  async expire(now = new Date()): Promise<number> {
    const docs = await SimulatorRecordingModel.find({ status: { $in: ['READY', 'FAILED'] }, retention_until: { $lt: now } }).limit(50);
    await inSequence(docs, (doc) => dropFiles(doc, ''));
    return docs.length;
  },
};

async function dropFiles(doc: ISimulatorRecording, byId: string): Promise<void> {
  await removeMedia(doc.file_id);
  await removeMedia(doc.poster_file_id);
  doc.set({ status: 'DELETED', file_id: '', poster_file_id: '', deleted_at: new Date(), deleted_by_id: byId });
  await doc.save();
}
