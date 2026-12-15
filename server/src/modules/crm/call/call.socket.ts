import { getIo, type AuthedSocket } from '@realtime/io';

/**
 * Real-time channel for CRM softphone / AI calls. Each agent lands in their own
 * `crm:call:user:<id>` room on connect, so call-lifecycle events (RINGING,
 * IN_PROGRESS, COMPLETED, …) emitted from the Twilio status-callback webhook
 * reach the exact agent who placed the call — letting the CRM mark a call
 * "over" the moment Twilio reports it ended.
 */
export const crmCallUserRoom = (userId: string) => `crm:call:user:${userId}`;

export const CRM_CALL_EVENT = 'crm_call_status';

export function attachCallHandlers() {
  const io = getIo();
  io.on('connection', (socket: AuthedSocket) => {
    if (!socket.userId) return;
    socket.join(crmCallUserRoom(socket.userId));
  });
}

export interface CrmCallStatusPayload {
  log_id?: string | null;
  external_id?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  status: string;
  direction?: string;
  duration_seconds?: number;
  contact_value?: string | null;
  /** The lead or caller name, so an incoming call can be shown before its lead is opened. */
  contact_name?: string | null;
  recording_url?: string | null;
  error_message?: string | null;
  mode?: 'PORTAL' | 'AI';
  /** ISO time the lead picked up — the portal's call clock starts here. */
  answered_at?: string | null;
  /** AGENT_RINGING, LEAD_RINGING or CONNECTED: whose phone rings now (null on older calls). */
  call_phase?: string | null;
  muted?: boolean;
  on_hold?: boolean;
  /** Set when the AI summary of a finished call changed state. */
  summary_status?: string;
}

/** One finished utterance of a live call, pushed to the agent's transcript panel. */
export const CRM_CALL_TRANSCRIPT_EVENT = 'crm_call_transcript';

export interface CrmCallTranscriptPayload {
  log_id: string;
  seq: number;
  speaker: 'AGENT' | 'LEAD';
  text: string;
  confidence: number | null;
  at: string | null;
}

/** Push one transcript segment to the agent who owns the call. */
export function emitCallTranscript(userId: string, payload: CrmCallTranscriptPayload) {
  if (!userId) return;
  try {
    getIo().to(crmCallUserRoom(userId)).emit(CRM_CALL_TRANSCRIPT_EVENT, payload);
  } catch {
    // Socket server not initialised (seed scripts / tests) — safe to skip.
  }
}

/** Emit a call-status update to the agent who owns the call. */
export function emitCallStatus(userId: string, payload: CrmCallStatusPayload) {
  if (!userId) return;
  try {
    getIo().to(crmCallUserRoom(userId)).emit(CRM_CALL_EVENT, payload);
  } catch {
    // Socket server not initialised yet (seed scripts) — safe to skip.
  }
}
