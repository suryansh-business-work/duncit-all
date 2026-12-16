import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import type { CommsLogEntity } from '@modules/crm/communicationLog/communicationLog.model';
import { lookupPhone } from '@modules/crm/deviceCall/deviceCall.lookup';
import { LEAD_MODELS } from '@modules/crm/crm/leadModels';
import type { CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { callPromptService } from '@modules/crm/callPrompt/callPrompt.service';
import { profilePhone } from '../call.config';
import { emitCallStatus } from '../call.socket';
import { callEventService } from '../events/callEvent.service';
import { defaultDialCode, isValidPhone, toE164 } from '../phone';
import type { TelephonyPurpose } from '../telephony/purposes';
import { TelephonyAppModel } from '../telephony/telephonyApp.model';
import { signedStreamUrl, vobizUrls } from './vobiz.calls';
import { vobizCallSettings, vobizCreds, type VobizCreds } from './vobiz.config';
import { applyVobizStatus } from './vobiz.lifecycle';
import { answerInApp, isAppOriginated } from './vobiz.inapp';
import { vobizAiXml, vobizBridgeXml, vobizSayHangup } from './vobiz.xml';

/**
 * Calls that come IN to a Vobiz number, by the purpose of the application the
 * number is attached to. Like a normal phone: a known lead's call rings the
 * agent who last called them, then the lead's owner, then the shared Agent
 * Phone; the support line rings the shared Agent Phone first; the AI line is
 * answered by the real-time AI agent. Each ringing step shows on that agent's
 * CRM screen (portal and app), and the call is logged on the lead.
 */

export const INBOUND_SETUP_FAILED = 'Sorry, we could not take your call right now. We will call you back. Goodbye.';
export const INBOUND_NO_ANSWER = 'Sorry, nobody could take your call. We will call you back soon. Goodbye.';
/** The AI line's application has its audio stream switched off in Tech. */
export const INBOUND_AI_UNAVAILABLE = 'Sorry, our assistant is not taking calls right now. We will call you back soon. Goodbye.';
/** Agents rung one after another before the caller is told we will call back. */
const MAX_STEPS = 3;
/** Seconds each agent's phone rings before the next is tried. */
const INBOUND_RING_SECONDS = 30;

type Form = Record<string, unknown>;
export interface InboundStep {
  user_id: string | null;
  number: string;
}
interface LeadRef {
  entity_type: CrmLeadEntityType;
  lead_id: string;
  lead_name: string;
}
/** The per-application settings a Tech manager saved, as far as an incoming call reads them. */
interface InboundApp {
  _id: unknown;
  ai_prompt_id?: string | null;
  ai_voice?: string | null;
  recording?: { enabled?: boolean | null } | null;
  stream?: { enabled?: boolean | null } | null;
}
interface InboundCall {
  purpose: TelephonyPurpose;
  creds: VobizCreds;
  callUuid: string;
  caller: string;
  lead: LeadRef | null;
  app: InboundApp | null;
  dialCode: string;
}

const text = (form: Form, name: string): string => {
  const value = form[name];
  return typeof value === 'string' ? value.trim() : '';
};

/** The newest lead whose contact holds the caller's number, or null for an unknown caller. */
async function leadFor(caller: string): Promise<LeadRef | null> {
  const { matches } = await lookupPhone(caller);
  const first = matches[0];
  return first ? { entity_type: first.entity_type, lead_id: first.lead_id, lead_name: first.lead_name } : null;
}

/**
 * The application the call came in on: the one the dialled number is attached
 * to, else the purpose's newest. Null (nothing saved) keeps the global settings.
 */
async function storedApp(purpose: TelephonyPurpose, dialled: string): Promise<InboundApp | null> {
  const byNumber = dialled ? await TelephonyAppModel.findOne({ attached_numbers: dialled }).sort({ updated_at: -1 }).lean() : null;
  return byNumber ?? (await TelephonyAppModel.findOne({ purpose }).sort({ updated_at: -1 }).lean());
}

/** An application switched recording off; anything else follows the global switch. */
const appRecords = (app: InboundApp | null): boolean => app?.recording?.enabled !== false;
const appId = (app: InboundApp | null): string | null => (app ? String(app._id) : null);

async function ownerOf(lead: LeadRef): Promise<string | null> {
  const model = LEAD_MODELS[lead.entity_type] as unknown as {
    findById(id: string): { select(f: string): { lean(): Promise<{ assigned_user_id?: unknown } | null> } };
  };
  const doc = await model.findById(lead.lead_id).select('assigned_user_id').lean();
  return doc?.assigned_user_id ? String(doc.assigned_user_id) : null;
}

/** Who to ring, in order, without ringing one phone twice. */
export async function inboundSteps(purpose: TelephonyPurpose, lead: LeadRef | null, shared: string): Promise<InboundStep[]> {
  const users: string[] = [];
  if (purpose === 'crm_calls' && lead) {
    const last = await communicationLogService.lastCallAgentFor(lead.lead_id);
    const owner = await ownerOf(lead);
    for (const id of [last, owner]) if (id && !users.includes(id)) users.push(id);
  }
  const steps: InboundStep[] = [];
  for (const user_id of users) {
    const number = await profilePhone(user_id);
    if (number && isValidPhone(number)) steps.push({ user_id, number });
  }
  if (shared && isValidPhone(shared)) steps.push({ user_id: null, number: shared });
  const seen = new Set<string>();
  return steps.filter((s) => !seen.has(s.number) && seen.add(s.number)).slice(0, MAX_STEPS);
}

/** The Dial for one ringing step; the clock starts when that phone answers. */
async function dialStep(creds: VobizCreds, logId: string, step: InboundStep, greet: boolean, recordable: boolean): Promise<string> {
  const settings = await vobizCallSettings();
  const urls = vobizUrls(creds.baseUrl, logId);
  const record = settings.record && recordable;
  // The caller hears the recording notice once, before the first phone rings.
  const noticed = greet && (record || settings.liveTranscription);
  return vobizBridgeXml({
    greeting: noticed ? settings.notice : null,
    to: step.number,
    callerId: creds.fromNumber,
    actionUrl: urls.dial,
    callbackUrl: urls.dialEvent,
    noticeUrl: null,
    record: record ? { callbackUrl: urls.recording, actionUrl: urls.recordAction } : null,
    listen: greet && settings.liveTranscription ? { url: signedStreamUrl(creds.baseUrl, logId, 'LISTEN'), statusUrl: urls.streamStatus } : null,
    ringSeconds: INBOUND_RING_SECONDS,
  });
}

/** Tell the agent whose phone now rings (and the previous one that it moved on). */
function announce(logId: string, log: Awaited<ReturnType<typeof communicationLogService.update>>, previous: string | null) {
  if (previous && previous !== log?.created_by) emitCallStatus(previous, { log_id: logId, status: 'NO_ANSWER', direction: 'INBOUND' });
  emitCallStatus(log?.created_by ?? '', {
    log_id: logId,
    status: 'RINGING',
    direction: 'INBOUND',
    entity_type: log?.entity_type ?? null,
    entity_id: log?.entity_id ?? null,
    contact_value: log?.contact_value ?? null,
    contact_name: log?.contact_name ?? null,
    call_phase: 'AGENT_RINGING',
    answered_at: null,
    // Only routed (person-to-person) calls ring an agent: the AI line never does.
    mode: 'PORTAL',
  });
}

async function aiAnswer({ creds, lead, caller, callUuid, app }: InboundCall & { lead: LeadRef }): Promise<string> {
  if (app?.stream?.enabled === false) return vobizSayHangup(INBOUND_AI_UNAVAILABLE);
  const prompt = app?.ai_prompt_id ? await callPromptService.resolveContext(app.ai_prompt_id) : null;
  if (!prompt) return vobizSayHangup(INBOUND_SETUP_FAILED);
  const log = await communicationLogService.create({
    type: 'CALL',
    direction: 'INBOUND',
    entity_type: lead.entity_type as CommsLogEntity,
    entity_id: lead.lead_id,
    contact_name: lead.lead_name,
    contact_value: caller,
    subject: `AI Call · ${prompt.name}`,
    status: 'IN_PROGRESS',
    provider_name: 'vobiz',
    external_id: callUuid,
    created_by: await ownerOf(lead),
    metadata: {
      mode: 'AI',
      provider: 'VOBIZ',
      engine: 'REALTIME',
      purpose: 'ai_calls',
      telephony_app_id: appId(app),
      prompt_id: prompt.id,
      voice: app?.ai_voice ?? '',
      language: prompt.language || 'auto',
      a_leg: 'LEAD',
      answered_at: new Date().toISOString(),
      call_phase: 'CONNECTED',
      from_number: creds.fromNumber,
    },
  });
  const settings = await vobizCallSettings();
  const urls = vobizUrls(creds.baseUrl, log.id);
  callEventService.record({ log_id: log.id, provider: 'VOBIZ', mode: 'AI', kind: 'WEBHOOK', message: 'Incoming call answered by the AI agent' });
  return vobizAiXml({
    record: settings.record && appRecords(app) ? { callbackUrl: urls.recording, actionUrl: urls.recordAction } : null,
    streamUrl: signedStreamUrl(creds.baseUrl, log.id, 'AI'),
    statusUrl: urls.streamStatus,
  });
}

/**
 * An incoming call reached the purpose's answer URL. A retried answer (same
 * CallUUID) picks up the call already logged instead of logging it twice.
 */
export async function answerInbound(purpose: TelephonyPurpose, form: Form): Promise<string> {
  const creds = await vobizCreds();
  const callUuid = text(form, 'CallUUID');
  if (!creds || !callUuid) return vobizSayHangup(INBOUND_SETUP_FAILED);
  // A call placed from the CRM web or app (a SIP user): only the CRM calls line dials out for it.
  if (isAppOriginated(form)) return purpose === 'crm_calls' ? answerInApp(form, creds) : vobizSayHangup(INBOUND_SETUP_FAILED);
  const dialCode = await defaultDialCode();
  const caller = toE164(text(form, 'From'), dialCode);
  const dialled = text(form, 'To');
  const [lead, app] = await Promise.all([leadFor(caller), storedApp(purpose, dialled ? toE164(dialled, dialCode) : '')]);
  const call: InboundCall = { purpose, creds, callUuid, caller, lead, app, dialCode };
  if (purpose === 'ai_calls') return lead ? aiAnswer({ ...call, lead }) : vobizSayHangup(INBOUND_SETUP_FAILED);
  return routeInbound(call);
}

/** A person-to-person line: ring the agents in turn, logging the call on a known lead. */
async function routeInbound({ purpose, creds, callUuid, caller, lead, app, dialCode }: InboundCall): Promise<string> {
  const settings = await vobizCallSettings();
  const steps = await inboundSteps(purpose, lead, settings.agentNumber ? toE164(settings.agentNumber, dialCode) : '');
  if (!steps.length) return vobizSayHangup(INBOUND_NO_ANSWER);
  // An unknown caller has no lead to log the call on: they still reach a person.
  if (!lead) {
    return vobizBridgeXml({ to: steps[0].number, callerId: creds.fromNumber, actionUrl: null, callbackUrl: null, noticeUrl: null, record: null, listen: null, ringSeconds: INBOUND_RING_SECONDS });
  }
  const existing = await communicationLogService.findCallByExternalId(callUuid);
  const log =
    existing ??
    (await communicationLogService.create({
      type: 'CALL',
      direction: 'INBOUND',
      entity_type: lead.entity_type as CommsLogEntity,
      entity_id: lead.lead_id,
      contact_name: lead.lead_name,
      contact_value: caller,
      subject: purpose === 'inbound_support' ? 'Support call' : 'Incoming call',
      status: 'RINGING',
      provider_name: 'vobiz',
      external_id: callUuid,
      created_by: steps[0].user_id,
      metadata: {
        mode: 'PORTAL',
        provider: 'VOBIZ',
        bridge: 'INBOUND',
        purpose,
        telephony_app_id: appId(app),
        recording_enabled: appRecords(app),
        answer_on_bridge: true,
        a_leg: 'LEAD',
        call_phase: 'AGENT_RINGING',
        route: steps,
        route_step: 0,
        agent_number: steps[0].number,
        from_number: creds.fromNumber,
      },
    }));
  if (!existing) {
    announce(log.id, log, null);
    callEventService.record({ log_id: log.id, provider: 'VOBIZ', mode: 'PORTAL', kind: 'WEBHOOK', message: `Incoming call (${purpose})`, data: { steps: steps.length } });
  }
  return dialStep(creds, log.id, steps[0], true, appRecords(app));
}

/** The ringing phone did not answer: ring the next one, or null when none is left. */
export async function nextInboundStep(logId: string, meta: Record<string, unknown>): Promise<string | null> {
  const route = Array.isArray(meta.route) ? (meta.route as InboundStep[]) : [];
  const step = Number(meta.route_step ?? 0) + 1;
  const next = route[step];
  const creds = await vobizCreds();
  if (!next || !creds) return null;
  const before = await communicationLogService.get(logId);
  const updated = await communicationLogService.update(logId, {
    ...(next.user_id ? { created_by: next.user_id } : {}),
    metadata: { route_step: step, agent_number: next.number },
  });
  announce(logId, updated, before?.created_by ?? null);
  // The application's recording switch, as saved on the call when it came in.
  return dialStep(creds, logId, next, false, meta.recording_enabled !== false);
}

/** The caller hung up (the application's hangup URL): close the call logged for it. */
export async function hangupInbound(form: Form): Promise<void> {
  const log = await communicationLogService.findCallByExternalId(text(form, 'CallUUID'));
  if (log) await applyVobizStatus(log.id, form, 'completed');
}
