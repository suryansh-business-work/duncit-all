import { z } from 'zod';
import { runCrm as run } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';
import { between, DELIVERY_LOG, DELIVERY_STATES, eq, inList, isoDate, LISTED_ON, logId, MESSAGE, MESSAGE_BY_ID, messageId, pageArgs } from './aisensy.shared';

/**
 * One WhatsApp message, or a page of them, from the unified delivery log
 * (Communications › WhatsApp › AiSensy › Logs). Read-only: nothing here sends,
 * asks AiSensy, or changes a record.
 */

type Message = Record<string, unknown> & { delivery_status: string; verification: string; message_status: string };
interface Page {
  rows: Record<string, unknown>[];
  total: number;
  page: number;
  page_size: number;
}

const KINDS = ['MESSAGE', 'RECIPIENT', 'COMMUNICATION'] as const;
const kind = z.enum(KINDS).optional().describe('The kind the log row carries. Give it with log_id.');

/** Find one message by a provider id, or by the log row's kind and id. Null when no record has it. */
function findMessage(context: ToolContext, args: { message_id?: string; log_id?: string; kind?: (typeof KINDS)[number] }): Promise<Message | null> {
  if (args.message_id) return run<Message | null>(context, MESSAGE_BY_ID, { message_id: args.message_id }, 'whatsappDeliveryByMessageId');
  return run<Message | null>(context, MESSAGE, { kind: args.kind ?? 'MESSAGE', id: args.log_id }, 'whatsappDeliveryMessage');
}

const lookup = z
  .object({ message_id: messageId.optional(), log_id: logId.optional(), kind })
  .strict()
  .refine((value) => Boolean(value.message_id) !== Boolean(value.log_id), { message: 'Give exactly one of message_id or log_id' });

const notFound = (args: { message_id?: string; log_id?: string }) => {
  const which = args.message_id ? 'the id ' + args.message_id : 'the log id ' + String(args.log_id);
  return { found: false, message: `No WhatsApp message has ${which}. Nothing was sent or changed.` };
};

const SURENESS: Readonly<Record<string, string>> = {
  PROVIDER_CONFIRMED: 'reported by WhatsApp',
  SUBMITTED_ONLY: 'only the provider’s acceptance is known; WhatsApp has not reported delivery',
};

/** What a person reads first: where it is, and how sure that is. */
function statusLine(message: Message): string {
  const sure = SURENESS[message.verification] ?? 'it never reached the provider';
  return `${message.delivery_status} (${sure}).`;
}

function page(context: ToolContext, filters: object[], args: { search?: string; page?: number; page_size?: number; sort_by?: string; sort_dir?: string }) {
  const input = { filters, search: args.search ?? null, page: args.page ?? 1, page_size: args.page_size ?? 25, sort_by: args.sort_by ?? 'created_at', sort_dir: args.sort_dir ?? 'desc' };
  return run<Page>(context, DELIVERY_LOG, { input }, 'whatsappDeliveryLog');
}

export const getMessageStatusTool = defineTool({
  name: 'aisensy_get_message_status',
  title: 'WhatsApp message status',
  description:
    '[Communications · Read-only] Where one WhatsApp message is: CREATED, QUEUED, SUBMITTED, SENT, DELIVERED, READ, REPLIED, FAILED, REJECTED, SKIPPED, EXPIRED or UNKNOWN, with how sure that is (PROVIDER_CONFIRMED, SUBMITTED_ONLY, NOT_SENT), each time it moved, and the failure reason. message_status SENT only means AiSensy accepted it. Find it by AiSensy’s message id / Meta wamid, or by a delivery-log row id.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: lookup,
  async run(context, args) {
    const message = await findMessage(context, args);
    if (!message) return notFound(args);
    const { id, kind: rowKind, message_status, delivery_status, verification, submitted_at, sent_at, delivered_at, read_at, replied_at, failed_at, expired_at } = message;
    return {
      found: true,
      summary: statusLine(message),
      id,
      kind: rowKind,
      message_status,
      delivery_status,
      verification,
      times: { submitted_at, sent_at, delivered_at, read_at, replied_at, failed_at, expired_at },
      failure_code: message.failure_code,
      failure_reason: message.failure_reason,
      last_checked_at: message.last_checked_at,
      check_error: message.check_error,
    };
  },
});

export const getMessageDetailsTool = defineTool({
  name: 'aisensy_get_message_details',
  title: 'WhatsApp message details',
  description:
    '[Communications · Read-only] One WhatsApp message in full, as the log drawer shows it: recipient, campaign and template, the message as WhatsApp draws it (static links exactly as approved, dynamic links filled), the lifecycle timeline, provider and Meta ids, AiSensy’s own answer to the send, every webhook post about it, API calls, cost (estimated and what AiSensy reported), retries, who sent it, and whether it can be refreshed or retried.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: lookup,
  async run(context, args) {
    const message = await findMessage(context, args);
    return message ? { found: true, summary: statusLine(message), message } : notFound(args);
  },
});

export const getDeliveryReceiptsTool = defineTool({
  name: 'aisensy_get_delivery_receipts',
  title: 'WhatsApp delivery receipts',
  description:
    '[Communications · Read-only] Every delivery receipt heard about one message, oldest first: from AiSensy’s webhook, the reconciler or a replay, with what each post did (PROCESSED, DUPLICATE, UNMATCHED, FAILED). An empty list means WhatsApp has reported nothing yet — not that the message was delivered.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: lookup,
  async run(context, args) {
    const message = await findMessage(context, args);
    if (!message) return notFound(args);
    const timeline = message.timeline as { source: string }[];
    return {
      found: true,
      summary: statusLine(message),
      delivery_status: message.delivery_status,
      receipts: timeline.filter((entry) => ['WEBHOOK', 'RECONCILE', 'REPLAY'].includes(entry.source)),
      webhook_events: message.webhook_events,
    };
  },
});

export const getFailureDetailsTool = defineTool({
  name: 'aisensy_get_failure_details',
  title: 'WhatsApp failure details',
  description:
    '[Communications · Read-only] Why one WhatsApp message failed: the provider’s code and own words, the WhatsApp error code it matches (resolved_failure_code, e.g. 131026 not on WhatsApp, 131049 Meta’s marketing limit, 131030 a test number’s allowed list), whether it can be sent again and why not. Says plainly when the message did not fail.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: lookup,
  async run(context, args) {
    const message = await findMessage(context, args);
    if (!message) return notFound(args);
    const failed = ['FAILED', 'REJECTED', 'EXPIRED'].includes(message.delivery_status);
    return {
      found: true,
      failed,
      summary: failed ? statusLine(message) : `This message did not fail: it is ${message.delivery_status}.`,
      delivery_status: message.delivery_status,
      failure_code: message.failure_code,
      resolved_failure_code: message.resolved_failure_code,
      failure_reason: message.failure_reason,
      failed_at: message.failed_at,
      provider_response: message.provider_response,
      retry_block: message.retry_block,
      can_retry: failed && !message.retry_block,
    };
  },
});

const sortable = z.enum(['created_at', 'updated_at', 'phone', 'campaign', 'template', 'delivery_status', 'message_status', 'cost']).optional();

export const searchMessagesTool = defineTool({
  name: 'aisensy_search_messages',
  title: 'Search WhatsApp messages',
  description:
    '[Communications · Read-only] Search the unified WhatsApp delivery log (AiSensy and OpenWA): free text over name, phone, campaign, template, message id and failure; filter by provider, delivery status, campaign, template, phone, source and a date range. Paged, newest first by default. Open one with aisensy_get_message_details (log_id + kind).',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z
    .object({
      search: z.string().trim().max(200).optional(),
      provider: z.enum(['AISENSY', 'OPENWA']).optional(),
      delivery_status: z.array(z.enum(DELIVERY_STATES)).max(12).optional(),
      campaign: z.string().trim().max(200).optional(),
      template: z.string().trim().max(200).optional(),
      phone: z.string().trim().max(20).optional(),
      source: z.string().trim().max(40).optional(),
      from: isoDate.describe('Created at or after (ISO 8601).'),
      to: isoDate.describe('Created at or before (ISO 8601).'),
      sort_by: sortable,
      sort_dir: z.enum(['asc', 'desc']).optional(),
      ...pageArgs,
    })
    .strict(),
  run(context, args) {
    const filters = [
      ...(args.provider ? [eq('provider', args.provider)] : []),
      ...(args.delivery_status?.length ? [inList('delivery_status', args.delivery_status)] : []),
      ...(args.campaign ? [eq('campaign', args.campaign)] : []),
      ...(args.template ? [eq('template', args.template)] : []),
      ...(args.phone ? [{ field: 'phone', op: 'contains', value: args.phone }] : []),
      ...(args.source ? [eq('source', args.source)] : []),
      ...between('created_at', args.from, args.to),
    ];
    return page(context, filters, args);
  },
});

export const getFailedMessagesTool = defineTool({
  name: 'aisensy_get_failed_messages',
  title: 'Failed WhatsApp messages',
  description:
    '[Communications · Read-only] WhatsApp messages that failed (FAILED, REJECTED or EXPIRED by default), newest first, with each one’s reason and code. Narrow by provider, campaign or a date range. Explain one with aisensy_get_failure_details.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z
    .object({
      states: z.array(z.enum(['FAILED', 'REJECTED', 'EXPIRED', 'SKIPPED'])).max(4).optional(),
      provider: z.enum(['AISENSY', 'OPENWA']).optional(),
      campaign: z.string().trim().max(200).optional(),
      from: isoDate,
      to: isoDate,
      ...pageArgs,
    })
    .strict(),
  run(context, args) {
    const filters = [
      inList('delivery_status', args.states?.length ? args.states : ['FAILED', 'REJECTED', 'EXPIRED']),
      ...(args.provider ? [eq('provider', args.provider)] : []),
      ...(args.campaign ? [eq('campaign', args.campaign)] : []),
      ...between('created_at', args.from, args.to),
    ];
    return page(context, filters, args);
  },
});

export const AISENSY_MESSAGE_TOOLS = [
  getMessageStatusTool,
  getMessageDetailsTool,
  searchMessagesTool,
  getDeliveryReceiptsTool,
  getFailedMessagesTool,
  getFailureDetailsTool,
] as const;
