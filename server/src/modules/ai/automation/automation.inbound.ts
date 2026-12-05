import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import {
  AutomationFlowModel,
  AutomationRunModel,
  DEFAULT_PROVIDER,
  type AutomationFlowFields,
  type WhatsappProvider,
} from './automation.model';
import { admitsSender, DEFAULT_NUMBER, providerOf, servesNumber, takeoverHoursOf, waitingRunFilter } from './bot/bot.routing';
import { chatState, isQuiet, type ChatRef } from './bot/bot.state';
import { recordBotEvent } from './bot/bot.events';
import type { BotIgnoreReason } from './bot/bot.model';
import { whatsappPreferenceService } from '@modules/platform/whatsapp/whatsapp.preference.service';
import { resumeWithReply, startRun } from './automation.engine';
import { hasKeywords, matchesKeywords } from './automation.vars';
import { scalarText, str } from './automation.graph';
import { noteOutreachReply } from '@modules/crm/marketing/outreach/outreach.inbound';

/**
 * Where a message from outside enters the automation.
 *
 * Two doors, one rule each. A message from someone a run is WAITING on is that
 * run's reply, whatever it says — a keyword flow must not steal the answer to
 * "which day suits you?". Otherwise it starts every active flow whose trigger
 * matches, with one tiebreak: a flow with keywords outranks a catch-all, so a
 * "pricing" flow and an "answer everything" flow do not both fire on
 * "pricing please".
 */

const digits = (value: unknown): string => scalarText(value).replaceAll(/\D/g, '');

export interface InboundWhatsapp {
  from: string;
  name: string;
  text: string;
  /** Who delivered it; absent is AiSensy, the only provider before bots had a choice. */
  provider?: WhatsappProvider;
  /** The number it reached; absent is the AiSensy main number. */
  account_key?: string;
}

/** Loose on purpose: a provider payload is read, never trusted, and every value it yields is coerced below. */
const pick = (source: Record<string, any> | null | undefined, ...keys: string[]): any => {
  for (const key of keys) {
    const value = source?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};

/**
 * The sender and the words, out of whichever shape the provider posts.
 *
 * AiSensy forwards Meta's Cloud API message object (`entry[].changes[].value`),
 * some of its webhook events wrap the same fields under `data`, and a manual
 * relay posts them flat. All three name a sender and a text body; this reads
 * the first one it finds and refuses anything that has neither.
 */
export function parseWhatsappInbound(body: unknown): InboundWhatsapp | null {
  if (!body || typeof body !== 'object') return null;
  const root = body as Record<string, any>;
  const value = root.entry?.[0]?.changes?.[0]?.value;
  const meta = value?.messages?.[0];
  const data = root.data && typeof root.data === 'object' ? root.data : null;
  const source: Record<string, any> = meta ?? data ?? root;

  const from = digits(pick(source, 'from', 'sender', 'wa_id', 'waId', 'phone', 'destination', 'mobile'));
  const text = firstString(
    pick(source, 'text')?.body,
    pick(source, 'text'),
    pick(source, 'message')?.text?.body,
    pick(source, 'message')?.text,
    pick(source, 'message'),
    pick(source, 'body', 'content')
  );
  const name = str(
    value?.contacts?.[0]?.profile?.name ??
      pick(source, 'profile')?.name ??
      pick(source, 'name', 'senderName', 'user_name', 'userName')
  );
  if (!from || !text) return null;
  return { from, name, text: text.slice(0, 4000) };
}

/** The first candidate that is actual text — a media message carries an object here, not words. */
const firstString = (...candidates: unknown[]): string => {
  const hit = candidates.find((candidate) => typeof candidate === 'string' && candidate.trim() !== '');
  return typeof hit === 'string' ? hit.trim() : '';
};

type LeanFlow = AutomationFlowFields & { _id: unknown };

function triggerData(flow: LeanFlow): Record<string, unknown> {
  return flow.nodes.find((node) => node.kind === 'trigger')?.data ?? {};
}

/** The active flows this message should start: keyworded matches first, catch-alls only when none matched. */
function matchingFlows(flows: LeanFlow[], trigger: string, text: string, extra: (data: Record<string, unknown>) => boolean): LeanFlow[] {
  const candidates = flows.filter((flow) => {
    const data = triggerData(flow);
    return str(data.trigger) === trigger && extra(data) && matchesKeywords(text, str(data.keywords));
  });
  const keyworded = candidates.filter((flow) => hasKeywords(triggerData(flow).keywords));
  return keyworded.length ? keyworded : candidates;
}

export interface InboundOutcome {
  resumed: number;
  started: number;
  /** Set when the message started nothing: why, as the bot log shows it. */
  ignored?: BotIgnoreReason;
}

/** The bots that may hear this message: on this provider and number, letting this sender in, not quieted here. */
async function eligibleFlows(ref: ChatRef): Promise<{ flows: LeanFlow[]; ignored?: BotIgnoreReason }> {
  const active = await AutomationFlowModel.find({ channel: 'WHATSAPP', status: 'ACTIVE' }).lean<LeanFlow[]>();
  const onNumber = active.filter((flow) => providerOf(flow) === ref.provider && servesNumber(flow, ref.account_key));
  if (!onNumber.length) return { flows: [], ignored: 'NO_MATCHING_BOT' };
  const admitted = onNumber.filter((flow) => admitsSender(flow, ref.contact_key));
  if (!admitted.length) return { flows: [], ignored: 'TEST_MODE' };
  const state = await chatState(ref);
  const awake = admitted.filter((flow) => !isQuiet(state, takeoverHoursOf(flow)));
  return awake.length ? { flows: awake } : { flows: [], ignored: 'TAKEN_OVER' };
}

async function ignore(ref: ChatRef, reason: BotIgnoreReason, text: string): Promise<InboundOutcome> {
  await recordBotEvent({ ...ref, type: 'IGNORED', reason, text });
  return { resumed: 0, started: 0, ignored: reason };
}

/** The reply a waiting run asked for — unless a person has taken the chat since. */
async function resumeWaiting(ref: ChatRef, message: InboundWhatsapp): Promise<InboundOutcome | null> {
  const waiting = await AutomationRunModel.findOne(waitingRunFilter(ref.provider, ref.account_key, ref.contact_key)).sort({ updated_at: -1 });
  if (!waiting) return null;
  const flow = await AutomationFlowModel.findById(waiting.flow_id).select('takeover_hours').lean<Pick<LeanFlow, 'takeover_hours'>>();
  if (isQuiet(await chatState(ref), takeoverHoursOf(flow ?? {}))) return ignore(ref, 'TAKEN_OVER', message.text);
  await resumeWithReply(waiting, message.text);
  await recordBotEvent({
    ...ref,
    type: 'ROUTED',
    reason: 'REPLY',
    flow_id: String(waiting.flow_id),
    flow_name: waiting.flow_name,
    run_id: String(waiting._id),
    text: message.text,
  });
  return { resumed: 1, started: 0 };
}

export async function inboundWhatsapp(message: InboundWhatsapp): Promise<InboundOutcome> {
  const provider = message.provider ?? DEFAULT_PROVIDER;
  const ref: ChatRef = { provider, account_key: message.account_key || DEFAULT_NUMBER, contact_key: message.from };
  // STOP / START is a preference change, never the opening of a flow.
  const keyword = await whatsappPreferenceService.applyReplyKeyword(message.from, message.text);
  // An outreach lead writing back, or opting out (read from the preference just applied), stops its sequences.
  await noteOutreachReply('WHATSAPP', message.from);
  if (keyword) return ignore(ref, 'OPT_OUT_KEYWORD', message.text);

  const resumed = await resumeWaiting(ref, message);
  if (resumed) return resumed;

  const eligible = await eligibleFlows(ref);
  if (eligible.ignored) return ignore(ref, eligible.ignored, message.text);
  const chosen = matchingFlows(eligible.flows, 'INBOUND_MESSAGE', message.text, () => true);
  if (!chosen.length) return ignore(ref, 'NO_MATCHING_BOT', message.text);
  // One flow after another, as before: each start writes its own run and event.
  const outcomes = await inSequence(chosen, async (flow) => {
    try {
      const run = await startRun({
        flow: { id: String(flow._id), name: flow.name, channel: 'WHATSAPP' },
        graph: { nodes: flow.nodes, edges: flow.edges },
        contact: { name: message.name || message.from, phone: message.from, email: '' },
        text: message.text,
        subject: '',
        mode: 'LIVE',
        deliver: true,
        provider,
        account_key: ref.account_key,
      });
      await recordBotEvent({ ...ref, type: 'ROUTED', reason: 'STARTED', flow_id: String(flow._id), flow_name: flow.name, run_id: String(run._id), text: message.text });
      return true;
    } catch (error) {
      logs.server.error('automation', 'inboundWhatsapp', { error, flow_id: String(flow._id) });
      const detail = error instanceof Error ? error.message : String(error);
      await recordBotEvent({ ...ref, type: 'SEND_FAILED', reason: 'START_FAILED', flow_id: String(flow._id), flow_name: flow.name, text: message.text, detail });
      return false;
    }
  });
  return { resumed: 0, started: outcomes.filter(Boolean).length };
}

export interface InboundEmail {
  /** The connected Gmail mailbox the message reached. */
  mailbox: string;
  fromEmail: string;
  fromName: string;
  subject: string;
  text: string;
}

export async function inboundEmail(message: InboundEmail): Promise<{ started: number }> {
  const mailbox = message.mailbox.toLowerCase();
  await noteOutreachReply('EMAIL', message.fromEmail);
  const flows = await AutomationFlowModel.find({ channel: 'EMAIL', status: 'ACTIVE' }).lean<LeanFlow[]>();
  const haystack = `${message.subject}\n${message.text}`;
  const chosen = matchingFlows(flows, 'INBOUND_EMAIL', haystack, (data) => str(data.mailbox).toLowerCase() === mailbox);
  for (const flow of chosen) {
    await startRun({
      flow: { id: String(flow._id), name: flow.name, channel: 'EMAIL' },
      graph: { nodes: flow.nodes, edges: flow.edges },
      contact: { name: message.fromName || message.fromEmail, phone: '', email: message.fromEmail.toLowerCase() },
      text: message.text.slice(0, 8000),
      subject: message.subject,
      mode: 'LIVE',
      deliver: true,
    }).catch((error) => logs.server.error('automation', 'inboundEmail', { error, flow_id: String(flow._id) }));
  }
  return { started: chosen.length };
}
