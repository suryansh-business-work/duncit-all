/**
 * A Vobiz call after it was placed: status callbacks map to the CRM's
 * statuses, the cost is read back from the CDR (retrying while Vobiz has not
 * written it), the recording is copied privately and transcribed when there
 * was no live transcript, a missed callback is reconciled, and End hangs up.
 */
jest.mock('@modules/crm/communicationLog/communicationLog.service', () => ({
  communicationLogService: { get: jest.fn(), getMetadata: jest.fn(), update: jest.fn(), saveTranscript: jest.fn() },
}));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../call.status', () => ({ applyCallStatus: jest.fn() }));
jest.mock('../../call.socket', () => ({ emitCallStatus: jest.fn() }));
jest.mock('../../call.speech.request', () => ({ requestCallTranscript: jest.fn() }));
jest.mock('../../events/callEvent.service', () => ({ callEventService: { record: jest.fn() } }));
jest.mock('../../vobiz/vobiz.api', () => ({ hangupVobizCall: jest.fn(), vobizCdr: jest.fn(), vobizLiveStatus: jest.fn() }));
jest.mock('../../vobiz/vobiz.config', () => ({ vobizAuth: jest.fn() }));
jest.mock('../../vobiz/vobiz.recording', () => ({ storeVobizRecording: jest.fn() }));

import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { applyCallStatus } from '../../call.status';
import { emitCallStatus } from '../../call.socket';
import { requestCallTranscript } from '../../call.speech.request';
import { callEventService } from '../../events/callEvent.service';
import { hangupVobizCall, vobizCdr, vobizLiveStatus } from '../../vobiz/vobiz.api';
import { vobizAuth } from '../../vobiz/vobiz.config';
import { storeVobizRecording } from '../../vobiz/vobiz.recording';
import {
  COST_RETRY_DELAYS_MS,
  applyVobizStatus,
  bridgedDuration,
  bridgedOutcome,
  endVobizCall,
  mergeCdrs,
  reconcileVobiz,
  storeRecordingFor,
  syncVobizCost,
} from '../../vobiz/vobiz.lifecycle';

const LOG = '65f0000000000000000000aa';
const auth = { authId: 'MA_1', authToken: 't', apiBase: 'https://api.vobiz.ai' };
const mocks = {
  get: communicationLogService.get as jest.Mock,
  meta: communicationLogService.getMetadata as jest.Mock,
  update: communicationLogService.update as jest.Mock,
  apply: applyCallStatus as jest.Mock,
  event: callEventService.record as jest.Mock,
  cdr: vobizCdr as jest.Mock,
  live: vobizLiveStatus as jest.Mock,
  hangup: hangupVobizCall as jest.Mock,
  auth: vobizAuth as jest.Mock,
  store: storeVobizRecording as jest.Mock,
  transcript: requestCallTranscript as jest.Mock,
};
const cdr = { uuid: 'uuid-1', billsec: 61, totalCost: 0.95, streamingCost: 0.35, currency: 'INR', hangupCause: 'Normal Hangup', hangupSource: 'Callee', answeredAt: '2026-12-02 10:00:00' };

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mocks.auth.mockResolvedValue(auth);
  mocks.get.mockResolvedValue({ id: LOG, type: 'CALL', status: 'IN_PROGRESS', external_id: 'uuid-1', created_by: 'agent-1', transcript_segments: [] });
  mocks.meta.mockResolvedValue({ mode: 'AI', provider: 'VOBIZ' });
  mocks.update.mockImplementation(async (_id: string, patch: Record<string, unknown>) => ({ status: 'COMPLETED', transcript_segments: [], ...patch }));
  mocks.apply.mockResolvedValue({ status: 'COMPLETED', terminal: true });
});

describe('applyVobizStatus', () => {
  it('adopts the callback’s CallUUID, applies the status and keeps the hangup cause', async () => {
    jest.useFakeTimers();
    await applyVobizStatus(LOG, { CallUUID: 'uuid-9', CallStatus: 'completed', Duration: '42', HangupCause: 'NORMAL_CLEARING' }, 'completed');
    expect(mocks.update).toHaveBeenCalledWith(LOG, { external_id: 'uuid-9' });
    expect(mocks.apply).toHaveBeenCalledWith({ log_id: LOG, user_id: 'agent-1', twilio_status: 'completed', duration_seconds: 42, mode: 'AI' });
    expect(mocks.update).toHaveBeenCalledWith(LOG, { metadata: { hangup_cause: 'NORMAL_CLEARING' } });
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ kind: 'STATUS', message: 'Call completed' }));
  });

  it('falls back to the route’s status and schedules the cost read when the call ends', async () => {
    jest.useFakeTimers();
    mocks.cdr.mockResolvedValue(cdr);
    await applyVobizStatus(LOG, {}, 'completed');
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ twilio_status: 'completed' }));
    expect(mocks.cdr).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(COST_RETRY_DELAYS_MS[0]);
    expect(mocks.cdr).toHaveBeenCalledWith(auth, 'uuid-1');
  });

  it('does nothing for an unknown log, and schedules no cost read for a live call', async () => {
    mocks.get.mockResolvedValueOnce(null);
    expect(await applyVobizStatus(LOG, {}, 'ringing')).toBeNull();
    mocks.apply.mockResolvedValue({ status: 'RINGING', terminal: false });
    jest.useFakeTimers();
    await applyVobizStatus(LOG, { CallStatus: 'ringing' }, 'ringing');
    await jest.advanceTimersByTimeAsync(COST_RETRY_DELAYS_MS[0]);
    expect(mocks.cdr).not.toHaveBeenCalled();
  });
});

describe('syncVobizCost', () => {
  it('stores the billed cost from the call record', async () => {
    mocks.cdr.mockResolvedValue(cdr);
    expect(await syncVobizCost(LOG)).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith(LOG, {
      metadata: { cost: expect.objectContaining({ amount: 0.95, currency: 'INR', billed_seconds: 61, streaming_cost: 0.35, hangup_cause: 'Normal Hangup' }) },
    });
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ kind: 'COST', message: 'Call cost 0.95 INR' }));
  });

  it('retries on the schedule while the record is not written, then gives up and says so', async () => {
    jest.useFakeTimers();
    mocks.cdr.mockResolvedValue(null);
    expect(await syncVobizCost(LOG)).toBe(false);
    for (const delay of COST_RETRY_DELAYS_MS) await jest.advanceTimersByTimeAsync(delay);
    expect(mocks.cdr).toHaveBeenCalledTimes(COST_RETRY_DELAYS_MS.length + 1);
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ kind: 'COST', level: 'WARN' }));
  });

  it('does nothing without credentials or a call id', async () => {
    mocks.auth.mockResolvedValueOnce(null);
    expect(await syncVobizCost(LOG)).toBe(false);
    expect(mocks.cdr).not.toHaveBeenCalled();
  });
});

describe('storeRecordingFor', () => {
  it('copies the recording privately, shows it, and transcribes a call with no live transcript', async () => {
    mocks.store.mockResolvedValue({ fileId: 'vps-private:x.mp3', url: 'https://server.test/upload/private/x.mp3', bytes: 2048 });
    mocks.transcript.mockResolvedValue('');
    await storeRecordingFor(LOG, { RecordUrl: 'https://media.vobiz.ai/r.mp3', RecordingID: 'r1', RecordingDuration: '60' });
    expect(mocks.store).toHaveBeenCalledWith(auth, 'https://media.vobiz.ai/r.mp3', LOG);
    expect(mocks.update).toHaveBeenCalledWith(LOG, {
      recording_url: 'https://server.test/upload/private/x.mp3',
      metadata: { recording_file_id: 'vps-private:x.mp3', recording_id: 'r1', recording_seconds: 60 },
    });
    expect(emitCallStatus).toHaveBeenCalledWith('agent-1', expect.objectContaining({ recording_url: 'https://server.test/upload/private/x.mp3' }));
    expect(mocks.transcript).toHaveBeenCalledWith(expect.objectContaining({ recording_file_id: 'vps-private:x.mp3', mode: 'AI' }));
  });

  it('does not transcribe again when the call already has a live transcript', async () => {
    mocks.store.mockResolvedValue({ fileId: 'vps-private:x.mp3', url: 'u', bytes: 1 });
    mocks.update.mockResolvedValue({ status: 'COMPLETED', transcript_segments: [{ seq: 1 }] });
    await storeRecordingFor(LOG, { RecordFile: 'https://media.vobiz.ai/r.mp3' });
    expect(mocks.transcript).not.toHaveBeenCalled();
  });

  it('records a failed copy on the timeline instead of throwing', async () => {
    mocks.store.mockRejectedValue(new Error('The server is low on storage'));
    await expect(storeRecordingFor(LOG, { RecordUrl: 'https://media.vobiz.ai/r.mp3' })).resolves.toBeUndefined();
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ kind: 'RECORDING', level: 'ERROR', message: 'The server is low on storage' }));
  });

  it('ignores a callback with no recording address', async () => {
    await storeRecordingFor(LOG, {});
    expect(mocks.store).not.toHaveBeenCalled();
  });
});

describe('reconcileVobiz', () => {
  it('leaves an ended call alone', async () => {
    mocks.get.mockResolvedValue({ type: 'CALL', status: 'COMPLETED', external_id: 'uuid-1' });
    expect(await reconcileVobiz(LOG)).toEqual({ ok: true, message: 'Already ended', status: 'COMPLETED', terminal: true });
  });

  it('applies the live status while the call is live', async () => {
    mocks.live.mockResolvedValue('in-progress');
    mocks.apply.mockResolvedValue({ status: 'IN_PROGRESS', terminal: false });
    expect(await reconcileVobiz(LOG)).toMatchObject({ ok: true, status: 'IN_PROGRESS', terminal: false });
  });

  it('closes a call that is no longer live from its CDR, with its cost', async () => {
    mocks.live.mockResolvedValue(null);
    mocks.cdr.mockResolvedValue(cdr);
    await reconcileVobiz(LOG);
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ twilio_status: 'completed', duration_seconds: 61 }));
    expect(mocks.update).toHaveBeenCalledWith(LOG, { metadata: expect.objectContaining({ cost: expect.objectContaining({ amount: 0.95 }) }) });
  });

  it('marks an unanswered call NO_ANSWER and waits while Vobiz has no record', async () => {
    mocks.live.mockResolvedValue(null);
    mocks.cdr.mockResolvedValueOnce({ ...cdr, billsec: 0, answeredAt: null });
    await reconcileVobiz(LOG);
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ twilio_status: 'no-answer' }));
    mocks.cdr.mockResolvedValueOnce(null);
    expect(await reconcileVobiz(LOG)).toMatchObject({ message: 'Waiting for Vobiz', terminal: false });
  });

  it('says why it cannot sync', async () => {
    mocks.get.mockResolvedValueOnce({ type: 'EMAIL' });
    expect((await reconcileVobiz(LOG)).message).toBe('Not a call');
    mocks.auth.mockResolvedValueOnce(null);
    expect((await reconcileVobiz(LOG)).message).toBe('Vobiz not configured');
    mocks.get.mockResolvedValueOnce({ type: 'CALL', status: 'INITIATED', external_id: '' });
    expect((await reconcileVobiz(LOG)).message).toBe('No call id yet');
  });
});

describe('endVobizCall', () => {
  it('hangs the call up and notes why on the log and the timeline', async () => {
    mocks.hangup.mockResolvedValue({ ok: true, message: 'Call ended' });
    expect(await endVobizCall(LOG, 'The call reached its time limit')).toBe(true);
    expect(mocks.hangup).toHaveBeenCalledWith(auth, 'uuid-1');
    expect(mocks.update).toHaveBeenCalledWith(LOG, { error_message: 'The call reached its time limit' });
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ kind: 'CONTROL', message: 'The call reached its time limit' }));
  });

  it('reports a failed hangup', async () => {
    mocks.hangup.mockResolvedValue({ ok: false, message: 'Vobiz could not end the call (HTTP 500)' });
    expect(await endVobizCall(LOG)).toBe(false);
    expect(mocks.event).toHaveBeenCalledWith(expect.objectContaining({ level: 'WARN' }));
  });
});

describe('bridged calls (agent-first and incoming)', () => {
  const agentFirst = { bridge: 'AGENT_FIRST', a_leg: 'AGENT' };

  it('reports a bridge that never connected by the dial result, not the agent leg', () => {
    expect(bridgedOutcome({ ...agentFirst, dial_status: 'busy' }, 'completed')).toBe('busy');
    expect(bridgedOutcome({ bridge: 'INBOUND', dial_status: 'failed' }, 'completed')).toBe('failed');
    expect(bridgedOutcome({ ...agentFirst, dial_status: 'timeout' }, 'completed')).toBe('no-answer');
    expect(bridgedOutcome(agentFirst, 'completed')).toBe('no-answer');
  });

  it('keeps the carrier’s word once connected, for other statuses and for unbridged calls', () => {
    expect(bridgedOutcome({ ...agentFirst, answered_at: '2026-12-15T10:00:00Z' }, 'completed')).toBe('completed');
    expect(bridgedOutcome(agentFirst, 'ringing')).toBe('ringing');
    expect(bridgedOutcome({ bridge: 'DIAL' }, 'completed')).toBe('completed');
    expect(bridgedOutcome(null, 'completed')).toBe('completed');
  });

  it('counts only the dialled leg’s talk time', () => {
    expect(bridgedDuration({ ...agentFirst, talk_seconds: 42 }, 90)).toBe(42);
    expect(bridgedDuration(agentFirst, 90)).toBe(0);
    expect(bridgedDuration({ bridge: 'INBOUND', talk_seconds: 'x' }, 90)).toBe(0);
    expect(bridgedDuration({ bridge: 'DIAL' }, 90)).toBe(90);
  });

  it('adds both legs’ costs and takes the talk facts from the dialled leg', () => {
    const b = { ...cdr, uuid: 'uuid-b', billsec: 40, totalCost: 0.6, streamingCost: null, hangupCause: '', answeredAt: '2026-12-02 10:00:20' };
    const merged = mergeCdrs(cdr as never, b as never);
    expect(merged.totalCost).toBeCloseTo(1.55, 6);
    expect(merged).toMatchObject({ streamingCost: 0.35, billsec: 40, hangupCause: 'Normal Hangup', answeredAt: '2026-12-02 10:00:20' });
    expect(mergeCdrs({ ...cdr, totalCost: null, streamingCost: null } as never, { ...b, totalCost: null } as never)).toMatchObject({ totalCost: null, streamingCost: null });
    expect(mergeCdrs(cdr as never, { ...b, hangupCause: 'NO_ANSWER' } as never).hangupCause).toBe('NO_ANSWER');
    expect(mergeCdrs(cdr as never, null)).toBe(cdr);
    // The parent leg not yet priced: the dialled leg's cost alone.
    expect(mergeCdrs({ ...cdr, totalCost: null } as never, b as never).totalCost).toBe(0.6);
  });

  it('settles an agent-first call’s cost only once both legs’ records exist', async () => {
    mocks.meta.mockResolvedValue({ ...agentFirst, b_leg_uuid: 'uuid-b' });
    mocks.cdr.mockImplementation(async (_auth: unknown, id: string) => (id === 'uuid-b' ? { ...cdr, uuid: 'uuid-b', totalCost: 0.5 } : cdr));
    expect(await syncVobizCost(LOG)).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith(LOG, { metadata: { cost: expect.objectContaining({ amount: 1.45 }) } });
  });

  it('waits when the dialled leg’s record is not written yet (or cannot be read)', async () => {
    jest.useFakeTimers();
    mocks.meta.mockResolvedValue({ ...agentFirst, b_leg_uuid: 'uuid-b' });
    mocks.cdr.mockImplementation(async (_auth: unknown, id: string) => {
      if (id === 'uuid-b') throw new Error('timeout');
      return cdr;
    });
    expect(await syncVobizCost(LOG)).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('treats a call record that cannot be read like one not written yet', async () => {
    jest.useFakeTimers();
    mocks.meta.mockResolvedValue({ mode: 'PORTAL' });
    mocks.cdr.mockRejectedValue(new Error('timeout'));
    expect(await syncVobizCost(LOG)).toBe(false);
    expect(mocks.update).not.toHaveBeenCalled();
    jest.useRealTimers();
  });

  it('closes a never-connected agent-first call as unanswered with no talk time', async () => {
    mocks.meta.mockResolvedValue({ ...agentFirst, dial_status: 'no-answer' });
    await applyVobizStatus(LOG, { CallStatus: 'completed', Duration: '25' }, 'completed');
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ twilio_status: 'no-answer', duration_seconds: 0 }));
  });

  it('reconciles an agent-first call from its records by whether the lead ever answered', async () => {
    mocks.live.mockResolvedValue(null);
    mocks.cdr.mockResolvedValue(cdr);
    mocks.meta.mockResolvedValue({ ...agentFirst, answered_at: '2026-12-15T10:00:00Z', talk_seconds: 50 });
    await reconcileVobiz(LOG);
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ twilio_status: 'completed', duration_seconds: 50 }));
  });
});

describe('in-app calls', () => {
  it('count like a bridge: the outcome and talk time are the lead leg’s', () => {
    expect(bridgedOutcome({ bridge: 'IN_APP' }, 'completed')).toBe('no-answer');
    expect(bridgedOutcome({ bridge: 'IN_APP', dial_status: 'busy' }, 'completed')).toBe('busy');
    expect(bridgedOutcome({ bridge: 'IN_APP', answered_at: 'x' }, 'completed')).toBe('completed');
    expect(bridgedDuration({ bridge: 'IN_APP', talk_seconds: 33 }, 90)).toBe(33);
  });

  it('closes an in-app call the browser never placed within the window, as failed', async () => {
    mocks.meta.mockResolvedValue({ bridge: 'IN_APP', provider: 'VOBIZ' });
    mocks.apply.mockResolvedValue({ status: 'FAILED', terminal: true });
    mocks.get.mockResolvedValueOnce({ id: LOG, type: 'CALL', status: 'INITIATED', external_id: '', created_by: 'agent-1', created_at: new Date(Date.now() - 3 * 60_000).toISOString() });
    expect(await reconcileVobiz(LOG)).toEqual({ ok: true, message: 'Never placed', status: 'FAILED', terminal: true });
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ log_id: LOG, user_id: 'agent-1', twilio_status: 'failed', error_message: 'The browser or app never placed this call.' }));
  });

  it('keeps waiting while the browser is still within its window, and for owner-less logs too', async () => {
    mocks.meta.mockResolvedValue({ bridge: 'IN_APP', provider: 'VOBIZ' });
    mocks.get.mockResolvedValueOnce({ id: LOG, type: 'CALL', status: 'INITIATED', external_id: '', created_at: new Date().toISOString() });
    expect(await reconcileVobiz(LOG)).toMatchObject({ ok: false, message: 'No call id yet', terminal: false });
    expect(mocks.apply).not.toHaveBeenCalled();
    mocks.get.mockResolvedValueOnce({ id: LOG, type: 'CALL', status: 'INITIATED', external_id: '', created_by: null, created_at: null });
    mocks.apply.mockResolvedValue({ status: 'FAILED', terminal: true });
    expect(await reconcileVobiz(LOG)).toMatchObject({ message: 'Never placed' });
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ user_id: '' }));
  });
});
