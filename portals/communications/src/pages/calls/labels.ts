import type { Translate } from '@duncit/forms/schemas';
import { EM_DASH, type DuncitColumnOption } from '@duncit/table';
import {
  CRM_CALL_PROVIDERS,
  CRM_CALL_PROVIDER_LABEL_KEYS,
  CRM_CALL_STATUSES,
  CRM_MOVE_LEAD_TYPE_KEY,
  crmCallStatusView,
  crmFormatCallCost,
  isCrmCallProvider,
} from '@duncit/utils';
import type { CrmCallEvent } from './queries';

/** Where a carrier's keys are edited: its tab on Carrier Settings. */
export const carrierSettingsPath = (provider: 'vobiz' | 'twilio') => `/calls/settings?selectedtab=${provider}`;

const MODE_KEYS: Readonly<Record<string, string>> = {
  PORTAL: 'tech.calls.modePortal',
  AI: 'tech.calls.modeAi',
  DEVICE: 'tech.calls.modeDevice',
};

export const KIND_KEYS: Readonly<Record<string, string>> = {
  PLACED: 'tech.calls.kindPlaced',
  STATUS: 'tech.calls.kindStatus',
  WEBHOOK: 'tech.calls.kindWebhook',
  STREAM: 'tech.calls.kindStream',
  AI_TURN: 'tech.calls.kindAiTurn',
  RECORDING: 'tech.calls.kindRecording',
  COST: 'tech.calls.kindCost',
  CONTROL: 'tech.calls.kindControl',
  ERROR: 'tech.calls.kindError',
  WORKFLOW: 'tech.calls.kindWorkflow',
};

const LEVEL_KEYS: Readonly<Record<string, string>> = {
  INFO: 'tech.calls.levelInfo',
  WARN: 'tech.calls.levelWarn',
  ERROR: 'tech.calls.levelError',
};

const DIRECTION_KEYS: Readonly<Record<string, string>> = {
  INBOUND: 'tech.calls.directionInbound',
  OUTBOUND: 'tech.calls.directionOutbound',
};

/** What the Vobiz number an incoming call came in on is for (server telephony purposes). */
const PURPOSE_KEYS: Readonly<Record<string, string>> = {
  crm_calls: 'tech.calls.purposeCrmCalls',
  inbound_support: 'tech.calls.purposeInboundSupport',
  ai_calls: 'tech.calls.purposeAiCalls',
};

export type Tone = 'default' | 'warning' | 'error';

const LEVEL_TONE: Readonly<Record<string, Tone>> = { WARN: 'warning', ERROR: 'error' };

/** WARN and ERROR stand out; anything else reads as plain information. */
export const levelTone = (level: string): Tone => LEVEL_TONE[level] ?? 'default';

/** A copy key's words, or the raw value when the server sent one this build does not know. */
const keyed = (t: Translate, keys: Readonly<Record<string, string>>, value: string) =>
  keys[value] ? t(keys[value]) : value;

export const kindLabel = (t: Translate, kind: string) => keyed(t, KIND_KEYS, kind);
export const levelLabel = (t: Translate, level: string) => keyed(t, LEVEL_KEYS, level);
export const directionLabel = (t: Translate, direction: string | null | undefined) =>
  direction ? keyed(t, DIRECTION_KEYS, direction) : EM_DASH;
/** An outgoing call has no purpose: it was not answered by a number's application. */
export const purposeLabel = (t: Translate, purpose: string | null | undefined) =>
  purpose ? keyed(t, PURPOSE_KEYS, purpose) : EM_DASH;

export const providerLabel = (t: Translate, provider: string | null | undefined): string =>
  isCrmCallProvider(provider) ? t(CRM_CALL_PROVIDER_LABEL_KEYS[provider]) : EM_DASH;

/** "AI · Real-time" for a streamed AI call, "Portal" for a portal one. */
export function modeLabel(t: Translate, mode: string | null | undefined, engine?: string | null): string {
  if (!mode) return EM_DASH;
  const label = keyed(t, MODE_KEYS, mode);
  return engine === 'REALTIME' ? `${label} · ${t('tech.calls.realtime')}` : label;
}

/** The value as text, or a dash when there is none. */
export const orDash = (value: string | number | null | undefined): string =>
  value == null || value === '' ? EM_DASH : String(value);

/** A carrier's cost, or a dash until the carrier has reported one. */
export const costText = (amount: number | null | undefined, currency: string | null | undefined): string =>
  crmFormatCallCost(amount, currency) || EM_DASH;

/** "320 ms", or a dash when nothing was measured. */
export const msText = (t: Translate, value: number | null | undefined): string =>
  value == null ? EM_DASH : t('tech.calls.ms', { vars: { value: Math.round(value) } });

/** "64%", or a dash when there is nothing to divide by. */
export const percentText = (part: number, whole: number): string =>
  whole > 0 ? `${Math.round((part / whole) * 100)}%` : EM_DASH;

/** "STT 120 ms · Model 340 ms · Total 700 ms" — only the parts an AI turn measured. */
export function latencySummary(t: Translate, event: Pick<CrmCallEvent, 'stt_ms' | 'llm_first_token_ms' | 'tts_first_audio_ms' | 'total_ms'>): string {
  const parts: Array<[string, number | null | undefined]> = [
    ['tech.calls.latencySttShort', event.stt_ms],
    ['tech.calls.latencyModelShort', event.llm_first_token_ms],
    ['tech.calls.latencyVoiceShort', event.tts_first_audio_ms],
    ['tech.calls.latencyTotalShort', event.total_ms],
  ];
  return parts
    .filter(([, value]) => value != null)
    .map(([key, value]) => `${t(key)} ${msText(t, value)}`)
    .join(' · ');
}

/** An event's data as an object, or null when it is empty, not JSON or not an object. */
function jsonObject(raw: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const textOf = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

/**
 * A Dynamic Content step on an AI call (a WORKFLOW event), in words: which
 * workflow and step, the action it ran and whether it worked, and why the AI
 * moved. '' for any other event, or when its data is not JSON.
 */
export function workflowSummary(t: Translate, event: Pick<CrmCallEvent, 'kind' | 'data'>): string {
  const data = event.kind === 'WORKFLOW' ? jsonObject(event.data) : null;
  if (!data) return '';
  const workflow = textOf(data.workflow_id);
  const node = textOf(data.node_id);
  const action = textOf(data.action);
  const reason = textOf(data.reason);
  const parts = [
    workflow && t('tech.calls.workflowId', { vars: { id: workflow } }),
    node && t('tech.calls.workflowNode', { vars: { id: node } }),
    action && t('tech.calls.workflowAction', { vars: { action } }),
    typeof data.ok === 'boolean' ? t(data.ok ? 'tech.calls.workflowDone' : 'tech.calls.workflowFailed') : '',
    reason && t('tech.calls.workflowReason', { vars: { reason } }),
  ];
  return parts.filter(Boolean).join(' · ');
}

const options = (t: Translate, keys: Readonly<Record<string, string>>): DuncitColumnOption[] =>
  Object.entries(keys).map(([value, key]) => ({ value, label: t(key) }));

export const statusOptions = (t: Translate): DuncitColumnOption[] =>
  CRM_CALL_STATUSES.map((status) => ({ value: status, label: t(crmCallStatusView(status).labelKey) }));
export const modeOptions = (t: Translate) => options(t, MODE_KEYS);
export const leadTypeOptions = (t: Translate) => options(t, CRM_MOVE_LEAD_TYPE_KEY);
export const kindOptions = (t: Translate) => options(t, KIND_KEYS);
export const levelOptions = (t: Translate) => options(t, LEVEL_KEYS);
export const directionOptions = (t: Translate) => options(t, DIRECTION_KEYS);
export const purposeOptions = (t: Translate) => options(t, PURPOSE_KEYS);
export const providerOptions = (t: Translate): DuncitColumnOption[] =>
  CRM_CALL_PROVIDERS.map((provider) => ({ value: provider, label: t(CRM_CALL_PROVIDER_LABEL_KEYS[provider]) }));
