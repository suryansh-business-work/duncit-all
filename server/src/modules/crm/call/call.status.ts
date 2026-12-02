import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { emitCallStatus } from './call.socket';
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
 * Apply a carrier status callback to the log and push it to the agent live.
 * Shared by Twilio and Vobiz, so the CRM sees one set of statuses whichever
 * carrier placed the call.
 */
export async function applyCallStatus(input: ApplyStatusInput) {
  const status = mapTwilioStatus(input.twilio_status);
  const patch: Parameters<typeof communicationLogService.update>[1] = { status };
  if (input.duration_seconds != null) patch.duration_seconds = input.duration_seconds;
  if (input.recording_url) patch.recording_url = input.recording_url;
  if (input.error_message) patch.error_message = input.error_message;
  // The first time the lead picks up starts the call clock the portal shows,
  // including after a reload; later polls of the same status leave it alone.
  if (status === 'IN_PROGRESS') {
    const meta = await communicationLogService.getMetadata(input.log_id);
    if (meta && !meta.answered_at) patch.metadata = { answered_at: new Date().toISOString() };
  }
  const updated = await communicationLogService.update(input.log_id, patch);
  emitCallStatus(input.user_id, {
    log_id: input.log_id,
    external_id: updated?.external_id ?? null,
    entity_type: updated?.entity_type ?? null,
    entity_id: updated?.entity_id ?? null,
    status,
    direction: updated?.direction ?? 'OUTBOUND',
    duration_seconds: updated?.duration_seconds ?? 0,
    contact_value: updated?.contact_value ?? null,
    recording_url: updated?.recording_url ?? null,
    error_message: updated?.error_message ?? null,
    answered_at: updated?.answered_at ?? null,
    mode: input.mode,
  });
  return { status, terminal: isTerminalStatus(status), log: updated };
}
