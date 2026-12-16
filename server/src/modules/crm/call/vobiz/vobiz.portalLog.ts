import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import type { CommsLogEntity } from '@modules/crm/communicationLog/communicationLog.model';

/** Who a portal call is with and who placed it. */
export interface LeadTarget {
  entity_type: CommsLogEntity;
  entity_id: string;
  to: string;
  contact_name?: string | null;
  user_id: string;
}

/**
 * A Vobiz portal call's log, written before anything is dialled. The agent is
 * always the A leg and the clock waits for the lead to answer (DialAnswer);
 * `leg` says how the agent is reached (their phone first, or the browser/app).
 */
export function createVobizPortalLog(input: LeadTarget, to: string, fromNumber: string, leg: Record<string, unknown>) {
  return communicationLogService.create({
    type: 'CALL',
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    contact_name: input.contact_name ?? '',
    contact_value: to,
    subject: 'Portal Call',
    status: 'INITIATED',
    provider_name: 'vobiz',
    created_by: input.user_id,
    metadata: {
      mode: 'PORTAL',
      provider: 'VOBIZ',
      answer_on_bridge: true,
      a_leg: 'AGENT',
      user_id: input.user_id,
      from_number: fromNumber,
      lead_number: to,
      ...leg,
    },
  });
}
