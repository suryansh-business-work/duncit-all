import { isValidObjectId } from 'mongoose';
import { communicationLogService } from '@modules/crm/communicationLog/communicationLog.service';
import { logs } from '@observability/log';
import { refused, invalidContact } from '../call.result';
import { emitCallStatus } from '../call.socket';
import { callEventService } from '../events/callEvent.service';
import { defaultDialCode, isValidPhone, toE164 } from '../phone';
import { signedStreamUrl, vobizUrls } from './vobiz.calls';
import { vobizCallSettings, vobizCreds, type VobizCreds } from './vobiz.config';
import { createVobizPortalLog, type LeadTarget } from './vobiz.portalLog';
import { crmCallsAppId } from './vobiz.token';
import { vobizBridgeXml, vobizSayHangup } from './vobiz.xml';

/**
 * In-app calls: the agent talks from the CRM web or app (a Vobiz SIP user
 * signed in with a short-lived token), and only the lead's phone rings.
 *
 * 1. `startVobizInAppCall` writes the call log and hands its id to the client.
 * 2. The client places the SIP call with that id in the `X-VH-LogId` header.
 * 3. Vobiz asks the CRM calls application's answer URL what to do; that lands
 *    in {@link answerInApp}, which dials the number stored on the log, never a
 *    number the client sent, and only for the agent who created the log, within
 *    {@link IN_APP_CLAIM_WINDOW_MS}, once (the toll-fraud guard).
 * The bridge, recording, live transcript, hangup and cost then follow the
 * agent-first phone bridge's path (the agent's leg is the browser instead).
 */

/** How long after Start Call the client may place the call it was given. */
export const IN_APP_CLAIM_WINDOW_MS = 2 * 60_000;
/** The custom SIP header carrying the log id (Vobiz forwards only `X-VH-*`). */
export const LOG_ID_HEADER = 'X-VH-LogId';
/** Spoken to the agent when the call they placed cannot be matched to a fresh log of theirs. */
export const IN_APP_REFUSED = 'This call could not be matched to a call you started. Press Start Call again.';
const NOT_CONFIGURED = 'Vobiz is not configured. Set the VOBIZ Auth ID, Auth Token and phone number in the Tech portal.';
const NO_APP = 'Talking from the browser needs the CRM calls application on Vobiz. Push it in Tech › Environment › Vobiz apps.';

type Form = Record<string, unknown>;

const text = (form: Form, name: string): string => {
  const value = form[name];
  return typeof value === 'string' ? value.trim() : '';
};

/** A posted field by name, whatever case Vobiz spelled the header in. */
export function formField(form: Form, name: string): string {
  const wanted = name.toLowerCase();
  const key = Object.keys(form).find((k) => k.toLowerCase() === wanted);
  return key ? text(form, key) : '';
}

/** The call came from a SIP user (the CRM web or app), not from a phone. */
export const isAppOriginated = (form: Form): boolean =>
  text(form, 'From').toLowerCase().startsWith('sip:') || text(form, 'RouteType').toLowerCase() === 'sip';

/**
 * The CRM user a token-signed client registered as. Vobiz names it
 * `<sub>_<auth_id>`, and `sub` is the CRM user id, so a client of another
 * account, or one not minted by this server, never matches.
 */
export function agentOfSipFrom(from: string, authId: string): string | null {
  const user = from.replace(/^sip:/i, '').split('@')[0];
  const suffix = `_${authId}`;
  if (!authId || !user.endsWith(suffix)) return null;
  const id = user.slice(0, -suffix.length);
  return isValidObjectId(id) ? id : null;
}

/** Write the in-app call's log; nothing is dialled until the client places the call with its id. */
export async function startVobizInAppCall(input: LeadTarget) {
  const creds = await vobizCreds();
  if (!creds) return refused('VOBIZ_NOT_CONFIGURED', NOT_CONFIGURED);
  if (!(await crmCallsAppId())) return refused('IN_APP_UNAVAILABLE', NO_APP);
  const to = toE164(input.to, await defaultDialCode());
  if (!isValidPhone(to)) return invalidContact(to);
  // The agent's leg is the browser or app: like agent-first, the clock waits for the lead's DialAnswer.
  const log = await createVobizPortalLog(input, to, creds.fromNumber, {
    bridge: 'IN_APP',
    talk_from: 'IN_APP',
    call_phase: 'LEAD_RINGING',
  });
  callEventService.record({ log_id: log.id, provider: 'VOBIZ', mode: 'PORTAL', kind: 'PLACED', message: 'In-app call prepared; waiting for the browser or app to place it' });
  return { ok: true as const, message: `Calling ${to} from your browser`, log, code: null };
}

function refuse(reason: string, data: Record<string, unknown>): string {
  logs.server.warn('vobiz', 'in-app-answer', { msg: reason, ...data });
  return vobizSayHangup(IN_APP_REFUSED);
}

/** A browser or app call reached the CRM calls answer URL: dial the lead on its log, or refuse. */
export async function answerInApp(form: Form, creds: VobizCreds): Promise<string> {
  const logId = formField(form, LOG_ID_HEADER);
  const callUuid = text(form, 'CallUUID');
  const agent = agentOfSipFrom(text(form, 'From'), creds.authId);
  if (!agent || !isValidObjectId(logId) || !callUuid) return refuse('In-app call without a valid agent or log id', { has_agent: !!agent, has_log: !!logId });
  const log = await communicationLogService.claimInAppCall(logId, agent, callUuid, new Date(Date.now() - IN_APP_CLAIM_WINDOW_MS));
  if (!log || !isValidPhone(log.contact_value)) {
    callEventService.record({ log_id: logId, provider: 'VOBIZ', mode: 'PORTAL', kind: 'WEBHOOK', level: 'WARN', message: 'In-app call refused: not a fresh in-app log of this agent' });
    return refuse('In-app call refused', { log_id: logId });
  }
  callEventService.record({ log_id: log.id, provider: 'VOBIZ', mode: 'PORTAL', kind: 'STATUS', message: 'The browser placed the call; ringing the contact' });
  emitCallStatus(agent, {
    log_id: log.id,
    external_id: callUuid,
    entity_type: log.entity_type,
    entity_id: log.entity_id,
    status: 'RINGING',
    call_phase: 'LEAD_RINGING',
    contact_value: log.contact_value,
    contact_name: log.contact_name,
    answered_at: null,
    mode: 'PORTAL',
  });
  const settings = await vobizCallSettings();
  const urls = vobizUrls(creds.baseUrl, log.id);
  return vobizBridgeXml({
    to: log.contact_value,
    callerId: creds.fromNumber,
    actionUrl: urls.dial,
    callbackUrl: urls.dialEvent,
    noticeUrl: settings.record || settings.liveTranscription ? urls.notice : null,
    record: settings.record ? { callbackUrl: urls.recording, actionUrl: urls.recordAction } : null,
    listen: settings.liveTranscription ? { url: signedStreamUrl(creds.baseUrl, log.id, 'LISTEN'), statusUrl: urls.streamStatus } : null,
  });
}
