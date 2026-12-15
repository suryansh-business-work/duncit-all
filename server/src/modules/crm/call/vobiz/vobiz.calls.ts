import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import type { CommsLogEntity } from '@modules/crm/communicationLog/communicationLog.model';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { signedLink } from '@utils/signed-link';
import { resolveAgentNumber } from '../call.config';
import { errorMessage, invalidContact, refused } from '../call.result';
import { callEventService } from '../events/callEvent.service';
import { defaultDialCode, isValidPhone, toE164 } from '../phone';
import { placeVobizCall } from './vobiz.api';
import { streamUrl, vobizCallSettings, vobizCreds, type VobizCreds } from './vobiz.config';

/**
 * Placing CRM calls through Vobiz. The lead is always dialled first, from the
 * Vobiz caller ID; what happens once they answer is the answer webhook's job
 * (vobiz.webhook.ts): a portal call bridges the agent's phone in, an AI call
 * opens a bidirectional audio stream to the real-time agent.
 *
 * Every callback carries the log id in its PATH, because Vobiz's signatures
 * cover the URL without its query string.
 */

const NOT_CONFIGURED = 'Vobiz is not configured. Set the VOBIZ Auth ID, Auth Token and phone number in the Tech portal.';
/** Hard ceiling for one CRM call, in seconds after answer. */
const CALL_TIME_LIMIT_SECONDS = 3600;
/** How long a stream token stays good: Vobiz connects within seconds, retries within minutes. */
const STREAM_TOKEN_TTL_MS = 15 * 60_000;

export type StreamKind = 'AI' | 'LISTEN';
const streamLink = signedLink('vobiz-call-stream', STREAM_TOKEN_TTL_MS);

/** The signed stream address for one call's audio. */
export function signedStreamUrl(baseUrl: string, logId: string, kind: StreamKind): string {
  return `${streamUrl(baseUrl)}?token=${streamLink.sign(`${logId}:${kind}`)}`;
}

/** The call and kind a stream token names, or null when it is forged or expired. */
export function verifyStreamToken(token: string): { logId: string; kind: StreamKind } | null {
  const named = streamLink.verify(token);
  const [logId, kind] = (named ?? '').split(':');
  if (!logId || (kind !== 'AI' && kind !== 'LISTEN')) return null;
  return { logId, kind };
}

export const vobizUrls = (baseUrl: string, logId: string) => ({
  answer: (mode: 'portal' | 'ai') => `${baseUrl}/vobiz/answer/${mode}/${logId}`,
  ring: `${baseUrl}/vobiz/ring/${logId}`,
  hangup: `${baseUrl}/vobiz/hangup/${logId}`,
  dial: `${baseUrl}/vobiz/dial/${logId}`,
  recording: `${baseUrl}/vobiz/recording/${logId}`,
  recordAction: `${baseUrl}/vobiz/record-action/${logId}`,
  streamStatus: `${baseUrl}/vobiz/stream-status/${logId}`,
  /** Live events of a bridge (`DialAnswer`, `DialHangup`): the call clock starts on the answer. */
  dialEvent: `${baseUrl}/vobiz/dial-event/${logId}`,
  /** The recording notice, played to whoever picks up the bridged phone. */
  notice: `${baseUrl}/vobiz/notice/${logId}`,
});

/**
 * Hand the prepared call to Vobiz. The log already exists, so a refused dial
 * is recorded as FAILED rather than silently missing from the CRM.
 */
async function fire(creds: VobizCreds, logId: string, to: string, mode: 'portal' | 'ai', placedMessage: string) {
  const urls = vobizUrls(creds.baseUrl, logId);
  const eventMode = mode === 'ai' ? 'AI' : 'PORTAL';
  try {
    const placed = await placeVobizCall(creds, {
      from: creds.fromNumber,
      to,
      answerUrl: urls.answer(mode),
      ringUrl: urls.ring,
      hangupUrl: urls.hangup,
      timeLimit: CALL_TIME_LIMIT_SECONDS,
    });
    if (!placed.ok) {
      await communicationLogService.update(logId, { status: 'FAILED', error_message: placed.message });
      callEventService.record({ log_id: logId, provider: 'VOBIZ', mode: eventMode, kind: 'ERROR', level: 'ERROR', message: placed.message, data: { http_status: placed.status } });
      return refused('VOBIZ_REJECTED', placed.message);
    }
    const updated = await communicationLogService.update(logId, { external_id: placed.callUuid });
    callEventService.record({ log_id: logId, provider: 'VOBIZ', mode: eventMode, kind: 'PLACED', message: 'Vobiz accepted the call' });
    return { ok: true as const, message: placedMessage, log: updated, code: null };
  } catch (error) {
    const message = errorMessage(error) || 'Vobiz call request failed';
    await communicationLogService.update(logId, { status: 'FAILED', error_message: message });
    callEventService.record({ log_id: logId, provider: 'VOBIZ', mode: eventMode, kind: 'ERROR', level: 'ERROR', message });
    return refused('VOBIZ_REJECTED', message);
  }
}

interface LeadTarget {
  entity_type: CommsLogEntity;
  entity_id: string;
  to: string;
  contact_name?: string | null;
  user_id: string;
}

/** The agent leg: the number typed for this call, the caller's own profile phone, then the VOBIZ entry's and the Twilio entry's. */
async function agentNumberFor(typed: string | null | undefined, userId: string, configured: string): Promise<string | null> {
  const dialCode = await defaultDialCode();
  if (typed?.trim()) return toE164(typed.trim(), dialCode);
  return (await resolveAgentNumber(userId, configured ? [toE164(configured, dialCode)] : []))?.number ?? null;
}

export async function startVobizPortalCall(input: LeadTarget & { agent_number?: string | null }) {
  const creds = await vobizCreds();
  if (!creds) return refused('VOBIZ_NOT_CONFIGURED', NOT_CONFIGURED);
  const settings = await vobizCallSettings();
  const agent = await agentNumberFor(input.agent_number, input.user_id, settings.agentNumber);
  if (!agent) {
    return refused('NO_AGENT_NUMBER', 'No agent number configured. Set "Agent Phone Number" on the VOBIZ entry in the Tech portal.');
  }
  if (!isValidPhone(agent)) {
    return refused('INVALID_AGENT_NUMBER', `The agent number (${agent}) is not valid. Fix "Agent Phone Number" on the VOBIZ entry in the Tech portal.`);
  }
  const to = toE164(input.to, await defaultDialCode());
  if (!isValidPhone(to)) return invalidContact(to);

  const log = await communicationLogService.create({
    type: 'CALL',
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    contact_name: input.contact_name ?? '',
    contact_value: to,
    subject: 'Portal Call',
    status: 'INITIATED',
    provider_name: 'vobiz',
    created_by: input.user_id,
    // Agent first, like a normal phone: the agent's own phone rings, and once they pick up the
    // lead's number is dialled; the clock starts only when the lead answers (DialAnswer).
    metadata: {
      mode: 'PORTAL',
      provider: 'VOBIZ',
      bridge: 'AGENT_FIRST',
      answer_on_bridge: true,
      a_leg: 'AGENT',
      call_phase: 'AGENT_RINGING',
      user_id: input.user_id,
      from_number: creds.fromNumber,
      agent_number: agent,
      lead_number: to,
    },
  });
  return fire(creds, log.id, agent, 'portal', `Your phone is ringing — pick up and ${to} will be dialled`);
}

export async function startVobizAiCall(
  input: LeadTarget & { prompt_id: string; voice?: string | null; ai_model?: string | null; language?: string | null }
) {
  const prompt = await callPromptService.resolveContext(input.prompt_id);
  if (!prompt) return refused('PROMPT_MISSING', 'Selected AI prompt is missing or inactive.');
  const creds = await vobizCreds();
  if (!creds) return refused('VOBIZ_NOT_CONFIGURED', NOT_CONFIGURED);
  const to = toE164(input.to, await defaultDialCode());
  if (!isValidPhone(to)) return invalidContact(to);

  const log = await communicationLogService.create({
    type: 'CALL',
    entity_type: input.entity_type,
    entity_id: input.entity_id,
    contact_name: input.contact_name ?? '',
    contact_value: to,
    subject: `AI Call · ${prompt.name}`,
    status: 'INITIATED',
    provider_name: 'vobiz',
    created_by: input.user_id,
    metadata: {
      mode: 'AI',
      provider: 'VOBIZ',
      engine: 'REALTIME',
      prompt_id: prompt.id,
      voice: input.voice ?? '',
      ai_model: input.ai_model ?? '',
      language: input.language || prompt.language || 'auto',
      user_id: input.user_id,
      from_number: creds.fromNumber,
    },
  });
  return fire(creds, log.id, to, 'ai', `AI call placed to ${to}`);
}
