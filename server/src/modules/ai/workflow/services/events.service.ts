import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { startOfAppDay } from '@utils/app-time';
import { inSequence } from '@utils/in-sequence';
import { asText, isEmpty } from '../graph/values';
import { WorkflowModel, type IWorkflow } from '../models/workflow.model';
import { WorkflowRunModel } from '../models/workflowRun.model';
import { WORKFLOW_LIMITS, type EventSource } from '../workflow.constants';
import { getWorkflowSettings } from './settings.service';

/**
 * Workflows that start by themselves when something comes in: a WhatsApp
 * message, a comment or a direct message on a connected social account.
 *
 * Whoever calls this has stored the event once and already knows it is not our
 * own, so a workflow never answers itself. What a stranger wrote is only ever
 * data ({{event.text}}): every tool call made with it passes the injection
 * guard and the approval rules like any other.
 */

const HOUR_MS = 3_600_000;

export interface WorkflowEvent {
  source: EventSource;
  /** What a step answers: a WhatsApp message id, a Duncit comment id, or a direct message's own id. */
  id: string;
  account_id: string;
  /** The WhatsApp chat, or the Duncit conversation; '' for a comment. */
  chat_id: string;
  platform: string;
  author_id: string;
  author_name: string;
  text: string;
  at: string;
}

type Listener = Pick<IWorkflow, '_id' | 'nodes'>;

const words = (value: unknown): string[] => (Array.isArray(value) ? value.map((one) => asText(one).trim().toLowerCase()).filter(Boolean) : []);
const admits = (allowed: string[], value: string): boolean => allowed.length === 0 || allowed.includes(value.toLowerCase());

/** Whether this Start listens to this event. */
export function hears(config: Readonly<Record<string, unknown>>, event: WorkflowEvent): boolean {
  if (config.starts_on !== event.source || !admits(words(config.accounts), event.account_id)) return false;
  // A personal number is in many chats: WhatsApp is only ever heard where somebody named the chat.
  if (event.source === 'WHATSAPP_MESSAGE' && !words(config.chats).includes(event.chat_id.toLowerCase())) return false;
  const keywords = words(config.keywords);
  const text = event.text.toLowerCase();
  return keywords.length === 0 || keywords.some((keyword) => text.includes(keyword));
}

const startOf = (workflow: Listener) => workflow.nodes.find((node) => node.kind === 'start')?.config ?? {};

/** Why this workflow passes the event over, or '' when it may start. */
async function heldBack(workflow: Listener, now: Date): Promise<string> {
  const most = Math.min(Number(startOf(workflow).max_per_hour) || 1, WORKFLOW_LIMITS.maxEventRunsPerHour);
  const lastHour = await WorkflowRunModel.countDocuments({ workflow_id: workflow._id, trigger: 'EVENT', created_at: { $gte: new Date(now.getTime() - HOUR_MS) } });
  if (lastHour >= most) return `It already started ${lastHour} times in the last hour.`;
  const [settings, today] = await Promise.all([getWorkflowSettings(), WorkflowRunModel.countDocuments({ trigger: 'EVENT', created_at: { $gte: startOfAppDay() } })]);
  return today >= settings.max_runs_per_day * WORKFLOW_LIMITS.eventShareOfDay ? 'Messages have used their share of the runs of today.' : '';
}

async function startOne(workflow: Listener, event: WorkflowEvent, now: Date): Promise<boolean> {
  const workflowId = String(workflow._id);
  const held = await heldBack(workflow, now);
  if (held) {
    logs.server.warn('workflow', 'event', { workflow: workflowId, source: event.source, msg: held });
    return false;
  }
  try {
    const { startRun } = await import('./runs.service');
    await startRun({ workflowId, inputs: {}, mode: 'LIVE', trigger: 'EVENT', event: { ...event } });
    return true;
  } catch (error) {
    // Switched off, paused or busy is an answer, not a fault.
    if (error instanceof GraphQLError) logs.server.warn('workflow', 'event', { workflow: workflowId, source: event.source, msg: error.message });
    else logs.server.error('workflow', 'event', { error, workflow: workflowId });
    return false;
  }
}

/** Starts every active workflow that listens to this. Answers how many. Never throws: whoever delivered it has been answered. */
export async function startOnEvent(raw: WorkflowEvent, now = new Date()): Promise<number> {
  try {
    const event = { ...raw, text: raw.text.slice(0, WORKFLOW_LIMITS.maxEventText) };
    const listeners = await WorkflowModel.find({ status: 'ACTIVE', deleted_at: null, nodes: { $elemMatch: { kind: 'start', 'config.starts_on': event.source } } })
      .select('nodes')
      .lean<Listener[]>();
    const heard = listeners.filter((workflow) => hears(startOf(workflow), event));
    let started = 0;
    await inSequence(heard, async (workflow) => {
      if (await startOne(workflow, event, now)) started += 1;
    });
    return started;
  } catch (error) {
    logs.server.error('workflow', 'event', { error, source: raw.source });
    return 0;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** A gateway delivery as an event, or null when it is not a message from somebody else with words in it. */
export function whatsappEvent(name: string, data: unknown, account: string | null): WorkflowEvent | null {
  if (name !== 'message.received' || !account || !isRecord(data)) return null;
  if (data.fromMe === true || data.isStatusBroadcast === true || isEmpty(data.body)) return null;
  const contact = isRecord(data.contact) ? data.contact : {};
  const seconds = Number(data.timestamp);
  return {
    source: 'WHATSAPP_MESSAGE',
    id: asText(data.id),
    account_id: account,
    chat_id: asText(data.chatId) || asText(data.from),
    platform: 'WHATSAPP',
    author_id: asText(data.author) || asText(data.from),
    author_name: asText(contact.pushName) || asText(contact.name),
    text: asText(data.body),
    at: new Date(seconds > 0 ? seconds * 1000 : Date.now()).toISOString(),
  };
}

export async function startOnWhatsapp(name: string, data: unknown, account: string | null): Promise<number> {
  const event = whatsappEvent(name, data, account);
  return event ? startOnEvent(event) : 0;
}
