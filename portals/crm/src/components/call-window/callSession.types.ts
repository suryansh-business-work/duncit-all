import type { CrmCallPhase, CrmCallProvider, CrmTalkFrom } from '@duncit/utils';
import type { CrmLeadEntityType } from '../../api/crm.types';
import type { TranscriptSegment } from '../../api/call.gql';
import type { CallStatus } from '../../lib/callSocket';

/** The lead a call is for, as the lead page knows it. */
export interface CallLead {
  /** The contact's number, as stored on the lead. */
  to: string;
  entityType: CrmLeadEntityType;
  entityId: string;
  displayName: string;
  contactName?: string;
}

export type ControlAction = 'MUTE' | 'UNMUTE' | 'HOLD' | 'RESUME' | 'END';

export interface CallSessionState {
  lead: CallLead | null;
  logId: string | null;
  status: CallStatus | null;
  /** ISO time both people were on the line: the call clock starts here. */
  answeredAt: string | null;
  /** Whose phone is ringing while the call is put through; null on older calls. */
  phase: CrmCallPhase | null;
  /** INBOUND for a call coming in; OUTBOUND (or null before one is placed) otherwise. */
  direction: string | null;
  muted: boolean;
  onHold: boolean;
  segments: TranscriptSegment[];
  error: string | null;
  /** The server's reason code when the call was not placed (e.g. TWILIO_NOT_CONFIGURED). */
  errorCode: string | null;
  /** The carrier picked for (or used by) the call; null = the server's default. */
  provider: CrmCallProvider | null;
  /** Where the agent picked to talk from; null = the default (this browser when it can call). */
  talkFrom: CrmTalkFrom | null;
  /** The agent talks through this browser on this call (in-app calling). */
  inApp: boolean;
}
