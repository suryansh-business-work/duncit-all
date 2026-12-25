/**
 * The engine's clock work, one tick at a time (only on the scheduler leader,
 * never two ticks at once): queue the meetings that are due, send the bot to
 * the next queued meeting when the server can take it, follow every meeting
 * the bot is in, and bring each finished piece of audio home to be transcribed.
 */
import { logs } from '@observability/log';
import { LIVE_STATUSES, QUEUE_EXPIRY_MS } from './notetaker.constants';
import { NotetakerMeetingModel, type LeanNotetakerMeeting, type NotetakerSegment } from './notetaker.model';
import { notetakerSettingsService } from './notetakerSettings.service';
import type { NotetakerSettingsValues } from './notetakerSettings.model';
import { meetingWorker, WorkerRefusal, type WorkerSession } from './notetaker.worker.client';
import { pauseReason, readHost } from './notetaker.pressure';
import { storeAndTranscribe } from './notetaker.speech';
import { event, updateWithEvent } from './notetaker.events';
import { alertFailure } from './notetaker.alerts';
import { attachDuplicates, shareOutcome } from './notetaker.duplicates';

const SOON_MS = 60_000;

/** Scheduled meetings whose time has come, in consoles that are on, join the queue. */
export async function queueDue(settings: NotetakerSettingsValues, now = new Date()): Promise<number> {
  const on = settings.sources.filter((s) => s.enabled).map((s) => s.source);
  const res = await NotetakerMeetingModel.updateMany(
    { status: 'SCHEDULED', auto_join: true, source: { $in: on }, scheduled_at: { $lte: new Date(now.getTime() + SOON_MS) } },
    { $set: { status: 'QUEUED' }, $push: { events: event('QUEUED', 'system', 'Its time came.') } }
  );
  return res.modifiedCount;
}

/**
 * A meeting that waited longer than QUEUE_EXPIRY_MS past its time fails with the last reason it
 * was held back, instead of sending the bot into a call that is long over. Retry queues it again.
 */
export async function expireQueued(now = new Date()): Promise<number> {
  const stale = await NotetakerMeetingModel.find({ status: 'QUEUED', shared_from: null, scheduled_at: { $lt: new Date(now.getTime() - QUEUE_EXPIRY_MS) } }).lean<LeanNotetakerMeeting[]>();
  let expired = 0;
  for (const meeting of stale) {
    const held = [...meeting.events].reverse().find((entry) => entry.action === 'WAITING')?.note ?? '';
    const reason = [`The bot could not join: the meeting waited ${QUEUE_EXPIRY_MS / 60_000} minutes in the queue.`, held].filter(Boolean).join(' ');
    const res = await NotetakerMeetingModel.updateOne(
      { _id: meeting._id, status: 'QUEUED' },
      { $set: { status: 'FAILED', failure_code: 'QUEUE_EXPIRED', failure_reason: reason }, $push: { events: event('FAILED', 'system', reason) } }
    );
    if (!res.modifiedCount) continue;
    expired += 1;
    await alertFailure(meeting._id);
    await shareOutcome(meeting._id);
  }
  return expired;
}

/** Say on the meeting why it waits. Once per wait: the reason's own numbers move every few seconds. */
async function noteWaiting(meeting: LeanNotetakerMeeting, reason: string): Promise<void> {
  if (meeting.events.at(-1)?.action === 'WAITING') return;
  await NotetakerMeetingModel.updateOne({ _id: meeting._id, status: 'QUEUED' }, { $push: { events: event('WAITING', 'system', reason) } });
}

/** Why the next join waits, or '' when it may go now. */
export async function joinBlocker(settings: NotetakerSettingsValues): Promise<string> {
  const worker = await meetingWorker.load().catch((error: unknown) => {
    logs.server.warn('notetaker', 'worker-load', { error });
    return null;
  });
  return pauseReason(await readHost(), worker, settings);
}

/** Send the bot to the oldest queued meeting of a console that is on. */
export async function startNext(settings: NotetakerSettingsValues): Promise<'STARTED' | 'NOTHING' | 'PAUSED'> {
  const on = settings.sources.filter((s) => s.enabled);
  const next = await NotetakerMeetingModel.findOne({ status: 'QUEUED', shared_from: null, source: { $in: on.map((s) => s.source) } })
    .sort({ scheduled_at: 1, created_at: 1 })
    .lean<LeanNotetakerMeeting>();
  if (!next) return 'NOTHING';
  const blocker = await joinBlocker(settings);
  if (blocker) {
    await noteWaiting(next, blocker);
    return 'PAUSED';
  }
  const attempt = next.join_attempts + 1;
  const sessionId = `${String(next._id)}-${attempt}`;
  try {
    await meetingWorker.start({
      id: sessionId,
      meeting_url: next.meeting_url,
      display_name: next.bot_name,
      max_minutes: settings.max_minutes,
      segment_seconds: settings.segment_seconds,
      alone_minutes: settings.alone_minutes,
      starts_at: new Date(next.scheduled_at ?? next.created_at).toISOString(),
      wait_minutes: settings.no_show_minutes,
      admission_timeout_seconds: settings.admission_minutes * 60,
      silence_minutes: settings.silence_minutes,
      silence_warning_minutes: settings.silence_warning_minutes,
      silence_message: settings.silence_message,
      consent_message: on.find((s) => s.source === next.source)?.consent_message || settings.consent_message,
    });
  } catch (error) {
    if (error instanceof WorkerRefusal && (error.code === 'AT_CAPACITY' || error.code === 'DISK_FULL' || error.code === 'UNREACHABLE')) {
      await noteWaiting(next, error.message);
      return 'PAUSED';
    }
    const message = error instanceof Error ? error.message : 'The bot could not be started.';
    await updateWithEvent(next._id, { status: 'FAILED', failure_code: 'START_FAILED', failure_reason: message, join_attempts: attempt }, event('FAILED', 'system', message));
    await alertFailure(next._id);
    await shareOutcome(next._id);
    return 'STARTED';
  }
  await updateWithEvent(
    next._id,
    { status: 'JOINING', session_id: sessionId, join_attempts: attempt, started_at: new Date(), stop_requested: false, failure_code: '', failure_reason: '' },
    event('JOIN', 'system', `Joining as "${next.bot_name}".`)
  );
  return 'STARTED';
}

/** Ready pieces not yet brought home: download, keep privately, transcribe, then let the worker drop its copy. */
async function collectSegments(meeting: LeanNotetakerMeeting, session: WorkerSession): Promise<NotetakerSegment[]> {
  const have = new Set(meeting.segments.map((s) => s.index));
  const added: NotetakerSegment[] = [];
  let offsetMs = 0;
  for (const piece of [...session.segments].sort((a, b) => a.index - b.index)) {
    const startMs = offsetMs;
    offsetMs += piece.seconds * 1000;
    if (!piece.ready || have.has(piece.index)) continue;
    const audio = await meetingWorker.segment(session.id, piece.index);
    const fileId = await storeAndTranscribe(meeting, piece.index, audio);
    added.push({ index: piece.index, start_ms: startMs, seconds: piece.seconds, file_id: fileId, status: 'TRANSCRIBING', transcript_id: '', error: '', audio_deleted_at: null });
    await meetingWorker.dropSegment(session.id, piece.index);
  }
  return added;
}

const date = (value: string | null): Date | null => (value ? new Date(value) : null);

/** What the worker's state means for the meeting. A failure after admission still keeps what was recorded. */
function nextFields(meeting: LeanNotetakerMeeting, session: WorkerSession, segments: number): { set: Record<string, unknown>; note: string | null } {
  const set: Record<string, unknown> = { participants: session.participants, duration_seconds: Math.round(session.recorded_seconds) };
  switch (session.state) {
    case 'LAUNCHING':
    case 'JOINING':
      return { set: { ...set, status: 'JOINING' }, note: null };
    case 'WAITING_ADMISSION':
      return { set: { ...set, status: 'WAITING_ADMISSION' }, note: meeting.status === 'WAITING_ADMISSION' ? null : 'WAITING_ADMISSION' };
    case 'IN_MEETING':
      return { set: { ...set, status: 'RECORDING', admitted_at: meeting.admitted_at ?? date(session.admitted_at) ?? new Date() }, note: meeting.status === 'RECORDING' ? null : 'ADMITTED' };
    case 'LEFT':
      return { set: { ...set, status: 'PROCESSING', ended_at: date(session.ended_at) ?? new Date() }, note: 'LEFT' };
    default:
      if (segments > 0) return { set: { ...set, status: 'PROCESSING', ended_at: date(session.ended_at) ?? new Date(), failure_reason: session.reason ?? '' }, note: 'LEFT' };
      return { set: { ...set, status: 'FAILED', ended_at: date(session.ended_at), failure_code: session.reason_code ?? 'FAILED', failure_reason: session.reason ?? 'The bot could not join.' }, note: 'FAILED' };
  }
}

/** One meeting the bot is in: follow it, bring its audio home, and close the session once it is over. */
export async function follow(meeting: LeanNotetakerMeeting): Promise<void> {
  let session: WorkerSession;
  try {
    session = meeting.stop_requested ? await meetingWorker.leave(meeting.session_id) : await meetingWorker.session(meeting.session_id);
  } catch (error) {
    if (!(error instanceof WorkerRefusal) || error.status !== 404) throw error;
    const lost = 'The meeting worker restarted and lost this meeting.';
    const set = meeting.segments.length ? { status: 'PROCESSING', ended_at: new Date(), failure_reason: lost } : { status: 'FAILED', failure_code: 'WORKER_LOST', failure_reason: lost };
    await updateWithEvent(meeting._id, set, event(meeting.segments.length ? 'LEFT' : 'FAILED', 'system', lost));
    await alertFailure(meeting._id);
    await shareOutcome(meeting._id);
    return;
  }
  const added = await collectSegments(meeting, session);
  const { set, note } = nextFields(meeting, session, meeting.segments.length + added.length);
  const update: Record<string, unknown> = { $set: set };
  const pushes: Record<string, unknown> = {};
  if (added.length) pushes.segments = { $each: added };
  if (note) pushes.events = event(note, 'system', session.reason ?? '');
  if (Object.keys(pushes).length) update.$push = pushes;
  await NotetakerMeetingModel.updateOne({ _id: meeting._id }, update);
  if (set.status === 'FAILED') await alertFailure(meeting._id);
  await shareOutcome(meeting._id);
  if (session.state === 'LEFT' || session.state === 'FAILED') await meetingWorker.close(session.id);
}

/** Every meeting the bot is in. One meeting's trouble never stops the others. */
export async function followLive(): Promise<void> {
  const live = await NotetakerMeetingModel.find({ status: { $in: LIVE_STATUSES }, shared_from: null }).lean<LeanNotetakerMeeting[]>();
  for (const meeting of live) {
    await follow(meeting).catch((error: unknown) => logs.server.error('notetaker', 'follow', { error, meeting_id: String(meeting._id) }));
  }
}

export async function tick(): Promise<void> {
  const settings = await notetakerSettingsService.get();
  await followLive();
  if (!settings.enabled) return;
  await queueDue(settings);
  await attachDuplicates();
  await expireQueued();
  await startNext(settings);
}
