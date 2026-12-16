import {
  crmIsTerminalCallStatus,
  crmMergeSegment,
  crmToCallPhase,
  crmToCallStatus,
  isCrmCallProvider,
  type CrmCallPhase,
  type CrmCallProvider,
  type CrmCallProviderSetupLike,
  type CrmCallStatus,
} from '@duncit/utils';

import { isLeadKind, type LeadKind } from '@/features/leads/leadKinds';

/** The lead a call-line call is for, as the lead page or the dialer knows it. */
export interface CallLead {
  /** The contact's number, as stored on the lead. */
  to: string;
  kind: LeadKind;
  leadId: string;
  leadName: string;
  contactName?: string;
}

/** One carrier as `crmCallSetup.providers` describes it, with what its calls record. */
export interface CallProviderSetup extends CrmCallProviderSetupLike {
  recording_enabled: boolean;
  live_transcription: boolean;
}

/**
 * Whether a call-line call can be placed, and from which numbers (crmCallSetup).
 * The top-level fields describe the default carrier (`provider`); `providers`
 * lists every carrier, so one can be picked. Older servers send neither.
 */
export interface CallSetup {
  configured: boolean;
  missing: readonly string[];
  from_number?: string | null;
  agent_number?: string | null;
  recording_enabled: boolean;
  live_transcription: boolean;
  can_configure: boolean;
  provider?: CrmCallProvider | null;
  providers?: readonly CallProviderSetup[] | null;
}

/** What one carrier's call would be like: the picked carrier's own setup, else the default's (top-level). */
export interface CarrierView {
  provider: CrmCallProvider | null;
  configured: boolean;
  missing: readonly string[];
  from_number: string | null;
  recording_enabled: boolean;
  live_transcription: boolean;
}

export function carrierView(
  setup: CallSetup | null,
  provider: CrmCallProvider | null,
): CarrierView | null {
  if (!setup) return null;
  const own = setup.providers?.find((p) => p.provider === provider);
  const from = own ?? setup;
  return {
    provider: own?.provider ?? provider ?? setup.provider ?? null,
    configured: from.configured,
    missing: from.missing,
    from_number: from.from_number ?? null,
    recording_enabled: from.recording_enabled,
    live_transcription: from.live_transcription,
  };
}

/** The carrier a log or live call names, or null when it names none this app knows. */
export const callProviderOf = (value: string | null | undefined): CrmCallProvider | null =>
  isCrmCallProvider(value) ? value : null;

export type ControlAction = 'MUTE' | 'UNMUTE' | 'HOLD' | 'RESUME' | 'END';

export interface TranscriptLine {
  seq: number;
  speaker: string;
  text: string;
  at?: string | null;
}

export interface CallState {
  logId: string | null;
  status: CrmCallStatus | null;
  /** ISO time both people were on the line: the call clock starts here. */
  answeredAt: string | null;
  /** Whose phone is ringing while the call is put through; null on older calls. */
  phase: CrmCallPhase | null;
  /** INBOUND for a call coming in; OUTBOUND (or null before one is placed) otherwise. */
  direction: string | null;
  /** When the call was seen to be over (ms): its clock stops there, wherever it is shown next. */
  endedAt: number | null;
  muted: boolean;
  onHold: boolean;
  segments: TranscriptLine[];
  error: string | null;
  /** The server's reason when the call was not placed (e.g. TWILIO_NOT_CONFIGURED). */
  errorCode: string | null;
  /** The last status check failed; the next one is still coming. */
  connectionLost: boolean;
  /** The carrier the call was placed through; null = the server's default (or an older server). */
  provider: CrmCallProvider | null;
  /** The agent talks from this app (in-app calling): only the contact's phone rings. */
  inApp: boolean;
}

export const IDLE_CALL: CallState = {
  provider: null,
  inApp: false,
  logId: null,
  status: null,
  answeredAt: null,
  phase: null,
  direction: null,
  endedAt: null,
  muted: false,
  onHold: false,
  segments: [],
  error: null,
  errorCode: null,
  connectionLost: false,
};

/** True from the first ring until the call is over, however it ends. */
export const isLiveCall = ({ logId, status }: Pick<CallState, 'logId' | 'status'>): boolean =>
  !!logId && !!status && !crmIsTerminalCallStatus(status);

/** The same number of the same lead. */
export const isSameCall = (a: CallLead | null, b: CallLead): boolean =>
  a?.leadId === b.leadId && a.to === b.to;

/** The agent's live call as `myActiveCrmCall` returns it. */
export interface ActiveCall {
  id: string;
  entity_type: string;
  entity_id: string;
  contact_name?: string | null;
  contact_value: string;
  status: string;
  answered_at?: string | null;
  /** AGENT_RINGING, LEAD_RINGING or CONNECTED; absent from older servers. */
  call_phase?: string | null;
  /** INBOUND or OUTBOUND; absent from older servers. */
  direction?: string | null;
  muted: boolean;
  on_hold: boolean;
  /** TWILIO or VOBIZ; absent from servers older than carriers. */
  call_provider?: string | null;
  transcript_segments: TranscriptLine[];
}

/** Who a live call picked back up is with; null for a kind this app does not know. */
export function leadOfCall(active: ActiveCall): CallLead | null {
  if (!isLeadKind(active.entity_type)) return null;
  return {
    to: active.contact_value,
    kind: active.entity_type,
    leadId: active.entity_id,
    leadName: active.contact_name || active.contact_value,
    contactName: active.contact_name || undefined,
  };
}

/** A live call picked back up (the app was closed, or the screen reopened), transcript so far included. */
export function restoredCall(active: ActiveCall): CallState {
  return {
    ...IDLE_CALL,
    provider: callProviderOf(active.call_provider),
    logId: active.id,
    status: crmToCallStatus(active.status) ?? 'INITIATED',
    answeredAt: active.answered_at ?? null,
    phase: crmToCallPhase(active.call_phase),
    direction: active.direction ?? null,
    muted: active.muted,
    onHold: active.on_hold,
    segments: active.transcript_segments,
  };
}

/**
 * One status check folded into the call: Twilio's re-synced status wins, and
 * while the call is still the agent's live call its pick-up time, mute, hold
 * and new transcript lines come in too.
 */
export function applyStatusCheck(
  state: CallState,
  reconciled: string | null | undefined,
  active: ActiveCall | null | undefined,
  now: number = Date.now(),
): CallState {
  const next: CallState = { ...state, connectionLost: false };
  const ours = active?.id === state.logId ? active : null;
  next.status = crmToCallStatus(reconciled) ?? crmToCallStatus(ours?.status) ?? state.status;
  if (!isLiveCall(next)) next.endedAt = state.endedAt ?? now;
  if (!ours) return next;
  return {
    ...next,
    answeredAt: ours.answered_at ?? state.answeredAt,
    phase: crmToCallPhase(ours.call_phase) ?? state.phase,
    direction: ours.direction ?? state.direction,
    muted: ours.muted,
    onHold: ours.on_hold,
    segments: ours.transcript_segments.reduce(
      (all, line) => crmMergeSegment(all, line),
      state.segments,
    ),
  };
}
