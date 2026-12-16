import { crmToCallPhase } from '@duncit/utils';
import { isTerminalCallStatus, type CallStatusPayload } from '../../lib/callSocket';
import type { CallSessionState } from './callSession.types';

/**
 * A call coming in to this agent, as the call window shows it: the lead it is
 * from and where the call has got to. Calls come in on the Vobiz line only.
 * Null for anything else: an outbound call, one already over, or a caller the
 * server could not match to a lead.
 */
export function incomingCallState(payload: CallStatusPayload): CallSessionState | null {
  const { log_id: logId, entity_type: entityType, entity_id: entityId } = payload;
  if (payload.direction !== 'INBOUND' || !logId || !entityType || !entityId) return null;
  if (isTerminalCallStatus(payload.status)) return null;
  const number = payload.contact_value ?? '';
  return {
    lead: {
      to: number,
      entityType,
      entityId,
      displayName: payload.contact_name || number,
      contactName: payload.contact_name ?? undefined,
    },
    logId,
    status: payload.status,
    answeredAt: payload.answered_at ?? null,
    phase: crmToCallPhase(payload.call_phase),
    direction: 'INBOUND',
    muted: false,
    onHold: false,
    segments: [],
    error: null,
    errorCode: null,
    provider: 'VOBIZ',
    talkFrom: null,
    inApp: false,
  };
}
