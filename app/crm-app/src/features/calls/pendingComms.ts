import { crmIsTerminalCallStatus, crmToCallStatus } from '@duncit/utils';

/** The parts of a communication log that say whether more is on its way. */
export interface PendingCommLog {
  type: string;
  status: string;
  created_at?: string | null;
  recording_url?: string | null;
  transcript_status: string;
  summary: { status: string };
}

/** A log still unfinished after this long is not going to change; it stops being followed. */
export const COMM_PENDING_MAX_MS = 30 * 60 * 1000;

/** A call that is ringing or in progress, a recording being transcribed or a summary being written. */
function isCallPending(log: PendingCommLog): boolean {
  const status = crmToCallStatus(log.status);
  if (status && !crmIsTerminalCallStatus(status)) return true;
  if (log.transcript_status === 'PENDING' && log.recording_url) return true;
  return log.summary.status === 'PENDING';
}

/** Whether this log is worth reading again until the rest of it arrives. */
export function isCommPending(log: PendingCommLog, now: number = Date.now()): boolean {
  const age = now - Date.parse(log.created_at ?? '');
  if (Number.isNaN(age) || age >= COMM_PENDING_MAX_MS) return false;
  if (log.status === 'QUEUED') return true;
  return log.type === 'CALL' && isCallPending(log);
}
