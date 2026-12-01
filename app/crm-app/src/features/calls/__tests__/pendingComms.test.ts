import { COMM_PENDING_MAX_MS, isCommPending, type PendingCommLog } from '../pendingComms';

/** Which logs are worth reading again: the ones still on their way, and not for ever. */

const NOW = Date.parse('2026-12-01T10:00:00.000Z');
const log = (over: Partial<PendingCommLog> = {}): PendingCommLog => ({
  type: 'CALL',
  status: 'COMPLETED',
  created_at: '2026-12-01T09:55:00.000Z',
  recording_url: null,
  transcript_status: 'NONE',
  summary: { status: 'NONE' },
  ...over,
});
const pending = (over: Partial<PendingCommLog>) => isCommPending(log(over), NOW);

describe('isCommPending', () => {
  it('follows a call until it is over', () => {
    for (const status of ['QUEUED', 'INITIATED', 'RINGING', 'IN_PROGRESS'])
      expect(pending({ status })).toBe(true);
    for (const status of ['COMPLETED', 'NO_ANSWER', 'BUSY', 'FAILED'])
      expect(pending({ status })).toBe(false);
  });

  it('follows a recording being transcribed and a summary being written', () => {
    expect(pending({ transcript_status: 'PENDING', recording_url: 'https://x/r.mp3' })).toBe(true);
    // Without a recording there is nothing to transcribe yet.
    expect(pending({ transcript_status: 'PENDING' })).toBe(false);
    expect(pending({ summary: { status: 'PENDING' } })).toBe(true);
    expect(pending({ summary: { status: 'FAILED' } })).toBe(false);
  });

  it('follows an email only while it waits to be sent', () => {
    expect(pending({ type: 'EMAIL', status: 'QUEUED' })).toBe(true);
    expect(pending({ type: 'EMAIL', status: 'SENT', summary: { status: 'PENDING' } })).toBe(false);
  });

  it('stops following one that never finished, or whose time is not known', () => {
    const at = (age: number) => new Date(NOW - age).toISOString();
    expect(pending({ status: 'RINGING', created_at: at(COMM_PENDING_MAX_MS - 1) })).toBe(true);
    expect(pending({ status: 'RINGING', created_at: at(COMM_PENDING_MAX_MS) })).toBe(false);
    expect(pending({ status: 'RINGING', created_at: null })).toBe(false);
  });
});
