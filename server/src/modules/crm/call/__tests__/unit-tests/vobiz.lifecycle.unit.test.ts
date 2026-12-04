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
import { COST_RETRY_DELAYS_MS, applyVobizStatus, endVobizCall, reconcileVobiz, storeRecordingFor, syncVobizCost } from '../../vobiz/vobiz.lifecycle';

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
