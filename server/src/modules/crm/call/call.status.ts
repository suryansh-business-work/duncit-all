import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { emitCallStatus, type CrmCallStatusPayload } from './call.socket';
import { isTerminalStatus, mapTwilioStatus } from './call.twiml';

export interface ApplyStatusInput {
  log_id: string;
  user_id: string;
  /**
   * The carrier's own word: Twilio's call/dial status, or Vobiz's CallStatus
   * (`cancel` and `timeout` are mapped like Twilio's `canceled`/`no-answer`).
   */
  twilio_status: string;
  duration_seconds?: number;
  recording_url?: string | null;
  error_message?: string | null;
  mode?: 'PORTAL' | 'AI';
}

/**
 * Where a call is on its way to a conversation, for the calling screen's
 * words and animation: whose phone is ringing, or that both are talking.
 */
export const CALL_PHASES = ['AGENT_RINGING', 'LEAD_RINGING', 'CONNECTED'] as const;
export type CallPhase = (typeof CALL_PHASES)[number];

type Log = Awaited<ReturnType<typeof communicationLogService.update>>;

/** The socket payload for a log as it now stands. */
function statusPayload(logId: string, log: Log, extra: Partial<CrmCallStatusPayload> & { status: string }): CrmCallStatusPayload {
  return {
    log_id: logId,
    external_id: log?.external_id ?? null,
    entity_type: log?.entity_type ?? null,
    entity_id: log?.entity_id ?? null,
    direction: log?.direction ?? 'OUTBOUND',
    duration_seconds: log?.duration_seconds ?? 0,
    contact_value: log?.contact_value ?? null,
    contact_name: log?.contact_name ?? null,
    recording_url: log?.recording_url ?? null,
    error_message: log?.error_message ?? null,
    answered_at: log?.answered_at ?? null,
    call_phase: log?.call_phase ?? null,
    ...extra,
  };
}

/**
 * Apply a carrier status callback to the log and push it to the agent live.
 * Shared by Twilio and Vobiz, so the CRM sees one set of statuses whichever
 * carrier placed the call.
 *
 * The call clock (`answered_at`) starts when the conversation can start. On a
 * call the lead answers straight into (an AI call, a lead-first bridge) that
 * is their pick-up; on a bridged call (`answer_on_bridge`) the carrier's
 * answer is only one of the two legs, so the clock waits for
 * {@link markCallConnected}.
 */
export async function applyCallStatus(input: ApplyStatusInput) {
  const status = mapTwilioStatus(input.twilio_status);
  const patch: Parameters<typeof communicationLogService.update>[1] = { status };
  if (input.duration_seconds != null) patch.duration_seconds = input.duration_seconds;
  if (input.recording_url) patch.recording_url = input.recording_url;
  if (input.error_message) patch.error_message = input.error_message;
  if (status === 'IN_PROGRESS') {
    const meta = await communicationLogService.getMetadata(input.log_id);
    // Later polls of the same status leave the first pick-up alone.
    if (meta && !meta.answered_at && meta.answer_on_bridge !== true) {
      patch.metadata = { answered_at: new Date().toISOString(), call_phase: 'CONNECTED' };
    }
  }
  const updated = await communicationLogService.update(input.log_id, patch);
  emitCallStatus(input.user_id, statusPayload(input.log_id, updated, { status, mode: input.mode }));
  return { status, terminal: isTerminalStatus(status), log: updated };
}

/**
 * Both people are on the line: the agent's phone joined the lead (or the
 * lead's joined the agent). Starts the call clock once and tells the agent's
 * screen. A repeat (a retried callback) changes nothing.
 */
export async function markCallConnected(logId: string, mode?: 'PORTAL' | 'AI') {
  const meta = await communicationLogService.getMetadata(logId);
  if (!meta || meta.answered_at) return null;
  const updated = await communicationLogService.update(logId, {
    status: 'IN_PROGRESS',
    metadata: { answered_at: new Date().toISOString(), call_phase: 'CONNECTED' },
  });
  emitCallStatus(updated?.created_by ?? '', statusPayload(logId, updated, { status: 'IN_PROGRESS', mode }));
  return updated;
}

/** Say whose phone is ringing now, unless the call is already connected or over. The status is left as it is. */
export async function setCallPhase(logId: string, phase: Exclude<CallPhase, 'CONNECTED'>, mode?: 'PORTAL' | 'AI') {
  const log = await communicationLogService.get(logId);
  if (!log || log.answered_at || isTerminalStatus(log.status)) return null;
  const updated = await communicationLogService.update(logId, { metadata: { call_phase: phase } });
  emitCallStatus(updated?.created_by ?? '', statusPayload(logId, updated, { status: updated?.status ?? log.status, mode }));
  return updated;
}
