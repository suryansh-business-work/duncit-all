/**
 * A CRM call on the Twilio call line (Twilio rings the agent's phone, joins
 * the lead in, records and transcribes): its statuses, how each reads, the
 * live transcript and the call clock. Shared by the CRM portal's call window
 * and the Duncit CRM app's call screen, so both say and count the same.
 */
import type { CrmTone } from './crm-quality-labels';

export const CRM_CALL_STATUSES = [
  'INITIATED',
  'RINGING',
  'IN_PROGRESS',
  'COMPLETED',
  'NO_ANSWER',
  'BUSY',
  'FAILED',
] as const;

export type CrmCallStatus = (typeof CRM_CALL_STATUSES)[number];

const isCallStatus = (value: string): value is CrmCallStatus => (CRM_CALL_STATUSES as readonly string[]).includes(value);

/** A status string from the API as a known status, or null when it is not one. */
export const crmToCallStatus = (value: string | null | undefined): CrmCallStatus | null =>
  value && isCallStatus(value) ? value : null;

const TERMINAL = new Set<CrmCallStatus>(['COMPLETED', 'NO_ANSWER', 'BUSY', 'FAILED']);

/** True once the call is over, however it ended. */
export const crmIsTerminalCallStatus = (status: CrmCallStatus): boolean => TERMINAL.has(status);

/**
 * Where a call being placed has got to (the server's CommunicationLog
 * call_phase): the caller's own phone ringing, the contact's ringing, or both
 * on the line. Older calls have none.
 */
export const CRM_CALL_PHASES = ['AGENT_RINGING', 'LEAD_RINGING', 'CONNECTED'] as const;

export type CrmCallPhase = (typeof CRM_CALL_PHASES)[number];

/** A call_phase from the API as a known phase, or null when it is not one. */
export const crmToCallPhase = (value: string | null | undefined): CrmCallPhase | null =>
  value && (CRM_CALL_PHASES as readonly string[]).includes(value) ? (value as CrmCallPhase) : null;

/** Both people are on the line: in progress, and not still waiting for one side to join (older calls have no phase). */
const onTheLine = (status: CrmCallStatus, phase: CrmCallPhase | null) =>
  status === 'IN_PROGRESS' && (phase === null || phase === 'CONNECTED');

export interface CrmCallStatusView {
  /** Copy key for the status label. */
  labelKey: string;
  tone: CrmTone;
}

const VIEWS: Record<CrmCallStatus, CrmCallStatusView> = {
  INITIATED: { labelKey: 'crm.call.statusConnecting', tone: 'info' },
  RINGING: { labelKey: 'crm.call.statusRinging', tone: 'warning' },
  IN_PROGRESS: { labelKey: 'crm.call.statusInCall', tone: 'success' },
  COMPLETED: { labelKey: 'crm.call.statusOver', tone: 'default' },
  NO_ANSWER: { labelKey: 'crm.call.statusNoAnswer', tone: 'warning' },
  BUSY: { labelKey: 'crm.call.statusBusy', tone: 'warning' },
  FAILED: { labelKey: 'crm.call.statusFailed', tone: 'error' },
};

const PHASE_VIEWS: Record<Exclude<CrmCallPhase, 'CONNECTED'>, CrmCallStatusView> = {
  AGENT_RINGING: { labelKey: 'crm.call.phaseAgentRinging', tone: 'info' },
  LEAD_RINGING: { labelKey: 'crm.call.phaseLeadRinging', tone: 'warning' },
};

/**
 * A status (null = not placed yet) as a label key and a tone; a held call
 * reads "On hold". While the call is still being put through, the phase says
 * whose phone is ringing, and a call coming in reads "Incoming call".
 */
export function crmCallStatusView(
  status: CrmCallStatus | null,
  onHold = false,
  phase: CrmCallPhase | null = null,
  direction: string | null = null,
): CrmCallStatusView {
  if (!status) return { labelKey: 'crm.call.statusReady', tone: 'default' };
  if (crmIsTerminalCallStatus(status) || onTheLine(status, phase)) {
    if (status === 'IN_PROGRESS' && onHold) return { labelKey: 'crm.call.statusOnHold', tone: 'warning' };
    return VIEWS[status];
  }
  // One side picked up and the other is still being joined in.
  if (status === 'IN_PROGRESS') return VIEWS.INITIATED;
  if (direction === 'INBOUND') return { labelKey: 'crm.call.statusIncoming', tone: 'info' };
  if (phase === 'AGENT_RINGING' || phase === 'LEAD_RINGING') return PHASE_VIEWS[phase];
  return VIEWS[status] ?? VIEWS.INITIATED;
}

/** How the call screen moves: a ripple while a phone rings, a speech wave once both are talking, still otherwise. */
export type CrmCallMotion = 'ringing' | 'talking' | 'still';

export function crmCallMotion(status: CrmCallStatus | null, phase: CrmCallPhase | null = null): CrmCallMotion {
  if (!status || crmIsTerminalCallStatus(status)) return 'still';
  return onTheLine(status, phase) ? 'talking' : 'ringing';
}

interface SegmentKey {
  seq: number;
  speaker: string;
}

/**
 * Add a transcript segment once (Twilio may send it twice), keeping spoken
 * order. A repeat returns the same array, so React state does not change.
 */
export function crmMergeSegment<T extends SegmentKey>(segments: T[], next: T): T[] {
  if (segments.some((s) => s.seq === next.seq && s.speaker === next.speaker)) return segments;
  return [...segments, next].sort((a, b) => a.seq - b.seq);
}

/** Segments whose text contains the query, case-insensitively; the same array for an empty query. */
export function crmFilterSegments<T extends { text: string }>(segments: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return segments;
  return segments.filter((s) => s.text.toLowerCase().includes(q));
}

/** "m:ss", or "h:mm:ss" past an hour. */
export function crmFormatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = String(s % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/** Whole seconds since an ISO time (the contact picking up); 0 when there is none yet. */
export function crmElapsedSeconds(since: string | null | undefined, now: number = Date.now()): number {
  const start = since ? Date.parse(since) : Number.NaN;
  return Number.isNaN(start) ? 0 : Math.max(0, Math.floor((now - start) / 1000));
}

/** True when the call line is configured, both numbers are known and the contact has a number. */
export const crmCanStartCall = (
  setup: { configured: boolean; from_number?: string | null; agent_number?: string | null } | null | undefined,
  to: string | null | undefined,
): boolean => !!setup?.configured && !!setup.from_number && !!setup.agent_number && !!to?.trim();

export interface CrmAiCallVoice {
  /** The Sarvam speaker name sent to the voice API; empty = the Tech portal's default. */
  value: string;
  /** The speaker's own name, shown as it is in every language. */
  name: string;
  labelKey: string;
}

const aiVoice = (value: string, name: string, labelKey: string): CrmAiCallVoice => ({ value, name, labelKey });

/**
 * The Servam (Sarvam Bulbul v2) voices an AI Call can speak in. Sarvam has no
 * "list voices" API, so this is the one configured list the CRM portal's dialog
 * and the Duncit CRM app's sheet both offer.
 */
export const CRM_AI_CALL_VOICES: readonly CrmAiCallVoice[] = [
  aiVoice('', '', 'crm.aiCall.voiceDefault'),
  aiVoice('anushka', 'Anushka', 'crm.aiCall.voiceFemale'),
  aiVoice('manisha', 'Manisha', 'crm.aiCall.voiceFemale'),
  aiVoice('vidya', 'Vidya', 'crm.aiCall.voiceFemale'),
  aiVoice('arya', 'Arya', 'crm.aiCall.voiceFemale'),
  aiVoice('abhilash', 'Abhilash', 'crm.aiCall.voiceMale'),
  aiVoice('karun', 'Karun', 'crm.aiCall.voiceMale'),
  aiVoice('hitesh', 'Hitesh', 'crm.aiCall.voiceMale'),
];

/** A voice as the pickers show it, e.g. "Anushka (female)". */
export const crmAiCallVoiceLabel = (
  voice: CrmAiCallVoice,
  t: (key: string, options?: { vars?: Record<string, string> }) => string,
): string => t(voice.labelKey, { vars: { name: voice.name } });

/** An Indian number the way the call stage shows it: "+91 98…", the raw value when it already has a code. */
export function crmCallNumber(raw: string | null | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return '—';
  if (value.startsWith('+')) return value;
  return `+91 ${value.replaceAll(/\D/g, '').replace(/^0+/, '')}`;
}
