import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { logs } from '@observability/log';
import { applyCallStatus } from '../call.status';
import { emitCallStatus } from '../call.socket';
import { isTerminalStatus } from '../call.twiml';
import { requestCallTranscript } from '../call.speech.request';
import { callEventService } from '../events/callEvent.service';
import { hangupVobizCall, vobizCdr, vobizLiveStatus, type VobizCdr } from './vobiz.api';
import { vobizAuth } from './vobiz.config';
import { storeVobizRecording } from './vobiz.recording';

/**
 * What happens to a Vobiz call after it was placed: its status callbacks, the
 * cost read back from its call-detail record, the recording copied into our
 * private store, a reconcile when a callback never came, and ending it.
 */

export type VobizMode = 'PORTAL' | 'AI';
type Form = Record<string, unknown>;

const field = (form: Form, name: string): string => {
  const value = form[name];
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : '';
  return typeof value === 'string' ? value : '';
};

const modeOf = (meta: Record<string, unknown> | null): VobizMode => (meta?.mode === 'AI' ? 'AI' : 'PORTAL');

/** A call whose carrier leg is answered before the other phone (agent-first or incoming): it connects on the bridge. */
const isBridged = (meta: Record<string, unknown> | null): meta is Record<string, unknown> => meta?.bridge === 'AGENT_FIRST' || meta?.bridge === 'INBOUND' || meta?.bridge === 'IN_APP';

/**
 * An agent-first call's agent leg ending says nothing about the lead: it is
 * `completed` whenever the agent picked up. Until the lead answered (the
 * clock started) the call never connected, so its outcome is the bridge's.
 */
export function bridgedOutcome(meta: Record<string, unknown> | null, callStatus: string): string {
  if (!isBridged(meta) || meta.answered_at || callStatus.toLowerCase() !== 'completed') return callStatus;
  const dial = typeof meta.dial_status === 'string' ? meta.dial_status : '';
  return dial === 'busy' || dial === 'failed' ? dial : 'no-answer';
}

/** Talk time of an agent-first call: the dialled leg's billed seconds, never the agent's ringing wait. */
export function bridgedDuration(meta: Record<string, unknown> | null, duration: number | undefined): number | undefined {
  if (!isBridged(meta)) return duration;
  const talk = Number(meta.talk_seconds);
  return Number.isFinite(talk) && talk > 0 ? talk : 0;
}

/** One call's cost across both legs: an agent-first call is billed for the agent's leg and the dialled one. */
export function mergeCdrs(a: VobizCdr, b: VobizCdr | null): VobizCdr {
  if (!b) return a;
  const add = (x: number | null, y: number | null) => (x == null && y == null ? null : (x ?? 0) + (y ?? 0));
  return {
    ...a,
    totalCost: add(a.totalCost, b.totalCost),
    streamingCost: add(a.streamingCost, b.streamingCost),
    billsec: b.billsec,
    hangupCause: b.hangupCause || a.hangupCause,
    answeredAt: b.answeredAt,
  };
}

/** Vobiz writes a call's CDR only after it ends, sometimes a while after: read it on this schedule. */
export const COST_RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000];

/** The cost and billing facts of a finished call, as stored on its log. */
export function costMetadata(cdr: VobizCdr) {
  return {
    cost: {
      amount: cdr.totalCost,
      currency: cdr.currency,
      billed_seconds: cdr.billsec,
      streaming_cost: cdr.streamingCost,
      hangup_cause: cdr.hangupCause,
      hangup_source: cdr.hangupSource,
      synced_at: new Date().toISOString(),
    },
  };
}

/**
 * Read the call's cost from Vobiz and keep it on the log. Tries again on the
 * schedule above while the CDR is not written yet; `attempt` past the end of
 * it gives up and says so on the timeline (the Communications portal's
 * "refresh cost" can still fetch it later).
 */
export async function syncVobizCost(logId: string, attempt = 0): Promise<boolean> {
  const [log, auth] = await Promise.all([communicationLogService.get(logId), vobizAuth()]);
  if (!log?.external_id || !auth) return false;
  const meta = await communicationLogService.getMetadata(logId);
  const bLeg = typeof meta?.b_leg_uuid === 'string' ? meta.b_leg_uuid : '';
  const [aCdr, bCdr] = await Promise.all([
    vobizCdr(auth, log.external_id).catch(() => null),
    bLeg ? vobizCdr(auth, bLeg).catch(() => null) : Promise.resolve(null),
  ]);
  // A bridged leg's record can lag its parent's: wait for both before settling the cost.
  const cdr = aCdr && (!bLeg || bCdr) ? mergeCdrs(aCdr, bCdr) : null;
  if (cdr) {
    await communicationLogService.update(logId, { metadata: costMetadata(cdr) });
    callEventService.record({
      log_id: logId,
      provider: 'VOBIZ',
      mode: modeOf(meta),
      kind: 'COST',
      message: cdr.totalCost == null ? 'Call record read; no cost on it' : `Call cost ${cdr.totalCost} ${cdr.currency}`,
      data: { billed_seconds: cdr.billsec, streaming_cost: cdr.streamingCost, hangup_cause: cdr.hangupCause },
    });
    return true;
  }
  const delay = COST_RETRY_DELAYS_MS[attempt];
  if (delay == null) {
    callEventService.record({ log_id: logId, provider: 'VOBIZ', mode: modeOf(meta), kind: 'COST', level: 'WARN', message: 'Vobiz had no call record for this call yet' });
    return false;
  }
  scheduleCostSync(logId, attempt + 1, delay);
  return false;
}

export function scheduleCostSync(logId: string, attempt: number, delayMs: number): void {
  const timer = setTimeout(() => {
    syncVobizCost(logId, attempt).catch((error: unknown) => {
      logs.server.warn('vobiz', 'cost-sync', { error, log_id: logId, msg: 'Could not read the call cost' });
    });
  }, delayMs);
  timer.unref();
}

/** A status callback (ring, answer, hangup): the same statuses Twilio's give. */
export async function applyVobizStatus(logId: string, form: Form, fallbackStatus: string) {
  const log = await communicationLogService.get(logId);
  if (!log) return null;
  const meta = await communicationLogService.getMetadata(logId);
  const callUuid = field(form, 'CallUUID');
  // The uuid Vobiz answered the dial with can differ from the call's own: the callback's wins.
  if (callUuid && callUuid !== log.external_id) await communicationLogService.update(logId, { external_id: callUuid });
  const callStatus = bridgedOutcome(meta, field(form, 'CallStatus') || fallbackStatus);
  const duration = bridgedDuration(meta, Number(field(form, 'Duration') || 0) || undefined);
  const hangupCause = field(form, 'HangupCause') || field(form, 'HangupCauseName');
  const applied = await applyCallStatus({
    log_id: logId,
    user_id: log.created_by ?? '',
    twilio_status: callStatus,
    duration_seconds: duration,
    mode: modeOf(meta),
  });
  callEventService.record({
    log_id: logId,
    provider: 'VOBIZ',
    mode: modeOf(meta),
    kind: 'STATUS',
    level: applied.status === 'FAILED' ? 'WARN' : 'INFO',
    message: `Call ${applied.status.toLowerCase().replaceAll('_', ' ')}`,
    data: { call_status: callStatus, ...(hangupCause ? { hangup_cause: hangupCause } : {}), ...(duration ? { duration } : {}) },
  });
  if (applied.terminal) {
    if (hangupCause) await communicationLogService.update(logId, { metadata: { hangup_cause: hangupCause } });
    scheduleCostSync(logId, 0, COST_RETRY_DELAYS_MS[0]);
  }
  return applied;
}

/**
 * The whole-call recording is ready: copy it into the private store, show it
 * on the log, and transcribe it when the call had no live transcript.
 */
export async function storeRecordingFor(logId: string, form: Form): Promise<void> {
  const recordingUrl = field(form, 'RecordUrl') || field(form, 'RecordFile');
  const auth = await vobizAuth();
  const log = await communicationLogService.get(logId);
  if (!recordingUrl || !auth || !log) return;
  const meta = await communicationLogService.getMetadata(logId);
  const mode = modeOf(meta);
  try {
    const stored = await storeVobizRecording(auth, recordingUrl, logId);
    const updated = await communicationLogService.update(logId, {
      recording_url: stored.url,
      metadata: { recording_file_id: stored.fileId, recording_id: field(form, 'RecordingID'), recording_seconds: Number(field(form, 'RecordingDuration') || 0) },
    });
    callEventService.record({ log_id: logId, provider: 'VOBIZ', mode, kind: 'RECORDING', message: 'Recording stored', data: { bytes: stored.bytes } });
    emitCallStatus(log.created_by ?? '', { log_id: logId, status: updated?.status ?? log.status, recording_url: stored.url, mode });
    if (updated && updated.transcript_segments.length === 0) {
      const refusedReason = await requestCallTranscript({
        log_id: logId,
        recording_url: stored.url,
        recording_file_id: stored.fileId,
        mode,
        requested_by: log.created_by ?? '',
      });
      if (refusedReason) await communicationLogService.saveTranscript(logId, { error: refusedReason });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The recording could not be stored';
    callEventService.record({ log_id: logId, provider: 'VOBIZ', mode, kind: 'RECORDING', level: 'ERROR', message });
    logs.server.error('vobiz', 'recording', { error, log_id: logId, msg: 'Could not store the call recording' });
  }
}

/** The browser has this long to place an in-app call (vobiz.inapp.ts's claim window). */
const IN_APP_PLACE_WINDOW_MS = 2 * 60_000;
type ReconcileLog = NonNullable<Awaited<ReturnType<typeof communicationLogService.get>>>;

/**
 * A call with no carrier id yet. An in-app call the browser or app never placed
 * in time (closed tab, refused microphone) can no longer be claimed, so it is
 * closed as failed instead of hanging in the agent's call window.
 */
async function expireUnplacedInApp(log: ReconcileLog) {
  const meta = await communicationLogService.getMetadata(log.id);
  const age = Date.now() - new Date(log.created_at ?? 0).getTime();
  if (meta?.bridge !== 'IN_APP' || age < IN_APP_PLACE_WINDOW_MS) return { ok: false, message: 'No call id yet', status: log.status, terminal: false };
  const applied = await applyCallStatus({
    log_id: log.id,
    user_id: log.created_by ?? '',
    twilio_status: 'failed',
    error_message: 'The browser or app never placed this call.',
    mode: 'PORTAL',
  });
  return { ok: true, message: 'Never placed', status: applied.status, terminal: applied.terminal };
}

/**
 * Re-sync a call whose callbacks never arrived. A call still live keeps its
 * status; one no longer live is closed from its CDR (answered when it has
 * billable seconds), which also brings its cost.
 */
export async function reconcileVobiz(logId: string) {
  const log = await communicationLogService.get(logId);
  if (log?.type !== 'CALL') return { ok: false, message: 'Not a call', status: null as string | null, terminal: false };
  if (isTerminalStatus(log.status)) return { ok: true, message: 'Already ended', status: log.status, terminal: true };
  const auth = await vobizAuth();
  if (!auth) return { ok: false, message: 'Vobiz not configured', status: log.status, terminal: false };
  if (!log.external_id) return expireUnplacedInApp(log);
  const live = await vobizLiveStatus(auth, log.external_id).catch(() => null);
  const meta = await communicationLogService.getMetadata(logId);
  if (live) {
    const applied = await applyCallStatus({ log_id: logId, user_id: log.created_by ?? '', twilio_status: live, mode: modeOf(meta) });
    return { ok: true, message: 'Synced', status: applied.status, terminal: applied.terminal };
  }
  const cdr = await vobizCdr(auth, log.external_id).catch(() => null);
  if (!cdr) return { ok: true, message: 'Waiting for Vobiz', status: log.status, terminal: false };
  const applied = await applyCallStatus({
    log_id: logId,
    user_id: log.created_by ?? '',
    twilio_status: bridgedOutcome(meta, cdr.billsec > 0 || cdr.answeredAt ? 'completed' : 'no-answer'),
    duration_seconds: bridgedDuration(meta, cdr.billsec),
    mode: modeOf(meta),
  });
  await communicationLogService.update(logId, { metadata: costMetadata(cdr) });
  return { ok: true, message: 'Synced', status: applied.status, terminal: applied.terminal };
}

/** End a live Vobiz call (the agent's End, or the agent leg that never joined). */
export async function endVobizCall(logId: string, reason?: string): Promise<boolean> {
  const [log, auth] = await Promise.all([communicationLogService.get(logId), vobizAuth()]);
  if (!log?.external_id || !auth) return false;
  const ended = await hangupVobizCall(auth, log.external_id);
  if (reason) await communicationLogService.update(logId, { error_message: reason });
  const meta = await communicationLogService.getMetadata(logId);
  callEventService.record({
    log_id: logId,
    provider: 'VOBIZ',
    mode: modeOf(meta),
    kind: 'CONTROL',
    level: ended.ok ? 'INFO' : 'WARN',
    message: ended.ok ? reason || 'Call ended by the agent' : ended.message,
  });
  return ended.ok;
}
