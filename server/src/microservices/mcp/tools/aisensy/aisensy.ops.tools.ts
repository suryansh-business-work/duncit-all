import { z } from 'zod';
import { runCrm as run } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import {
  between,
  DELIVERY_LOG,
  eq,
  isoDate,
  LISTED_ON,
  logId,
  pageArgs,
  RECONCILE,
  REFRESH,
  REPLAY_WEBHOOK,
  RETRY,
  STATS,
  WALLET,
  WEBHOOK_HEALTH,
  WEBHOOK_LOG,
  WEBHOOK_LOGS,
} from './aisensy.shared';

/**
 * Keeping delivery tracking honest: the webhook's posts and health, asking
 * AiSensy again, replaying a post, what was billed, the wallet, a diagnosis —
 * and the one tool that sends (a failed message again, after confirming).
 * None of them resends a message whose fate is unknown.
 */

const webhookId = z.string().trim().regex(/^[a-f\d]{24}$/i, 'must be a 24-character webhook log id');

export const getWebhookLogsTool = defineTool({
  name: 'aisensy_get_webhook_logs',
  title: 'AiSensy webhook logs',
  description:
    '[Communications · Read-only] Every post AiSensy made to the webhook, newest first (redacted, kept 180 days): accepted or refused and why (SECRET_MISSING, SECRET_WRONG, MALFORMED_JSON…), and for a receipt what processing did with it (PROCESSED, DUPLICATE, UNMATCHED, FAILED) and which message it matched. Filter by result, processing status, event, a message/wamid/campaign id and a date range.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z
    .object({
      result: z.enum(['ACCEPTED', 'REJECTED']).optional(),
      processing_status: z.enum(['RECEIVED', 'PROCESSED', 'DUPLICATE', 'UNMATCHED', 'FAILED']).optional(),
      event: z.string().trim().max(60).optional().describe('e.g. message, receipt.delivered, receipt.failed, ignored, unknown.'),
      search: z.string().trim().max(200).optional().describe('An exact message id, wamid or campaign id.'),
      from: isoDate,
      to: isoDate,
      ...pageArgs,
    })
    .strict(),
  run(context, args) {
    const { page, page_size, ...filter } = args;
    return run<unknown>(context, WEBHOOK_LOGS, { filter, page: page ?? 1, page_size: page_size ?? 25 }, 'aisensyWebhookLogs');
  },
});

export const getWebhookEventTool = defineTool({
  name: 'aisensy_get_webhook_event',
  title: 'AiSensy webhook event',
  description: '[Communications · Read-only] One webhook post in full by its log id: the redacted payload, the receipt as it was read, what processing did and any error. found false when it is not (or no longer) kept.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ id: webhookId }).strict(),
  async run(context, args) {
    const event = await run<unknown>(context, WEBHOOK_LOG, { id: args.id }, 'aisensyWebhookLog');
    return event ? { found: true, event } : { found: false, message: `No webhook post with the id ${args.id} is kept.` };
  },
});

export const getWebhookHealthTool = defineTool({
  name: 'aisensy_get_webhook_health',
  title: 'AiSensy webhook health',
  description:
    '[Communications · Read-only] Whether delivery tracking works: OK, WARN or FAIL per check — webhook secret set, Project API set, receipts arriving (WARN when messages went out but no receipt came for 6 hours), processing failures, refused posts, the reconciler — with 24-hour counts, the last event and receipt, and how many messages wait to be asked about.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({}).strict(),
  run(context) {
    return run<unknown>(context, WEBHOOK_HEALTH, {}, 'whatsappWebhookHealth');
  },
});

export const replayFailedWebhookTool = defineTool({
  name: 'aisensy_replay_failed_webhook',
  title: 'Replay AiSensy webhook',
  description:
    '[Communications · Writes data] Apply one stored webhook receipt again (one that FAILED or was UNMATCHED, e.g. after the message’s row was written late). Safe to repeat: a receipt already applied changes nothing, and a state never moves backwards. Sends nothing. Refused for a refused post or one that carried no receipt. Confirm with the user first.',
  category: 'communications',
  risk: 'WRITE',
  confirm: true,
  listedOn: LISTED_ON,
  schema: z.object({ id: webhookId }).strict(),
  async run(context, args) {
    return { event: await run<unknown>(context, REPLAY_WEBHOOK, { id: args.id }, 'replayAisensyWebhook') };
  },
});

export const syncMessageStatusTool = defineTool({
  name: 'aisensy_sync_message_status',
  title: 'Ask AiSensy about a message',
  description:
    '[Communications · Writes data] Ask AiSensy now what happened to one message it accepted (an automatic, test or one-time-code message; campaign sends refresh with their campaign) and write what it reports. Never sends anything. AiSensy has no per-message endpoint, so the answer comes from the campaign’s analytics by number; found empty means AiSensy has reported nothing yet.',
  category: 'communications',
  risk: 'WRITE',
  listedOn: LISTED_ON,
  schema: z.object({ log_id: logId }).strict(),
  run(context, args) {
    return run<unknown>(context, REFRESH, { id: args.log_id }, 'refreshWhatsappDeliveryStatus');
  },
});

export const reconcileDeliveryTool = defineTool({
  name: 'aisensy_reconcile_delivery',
  title: 'Reconcile WhatsApp delivery',
  description:
    '[Communications · Writes data] Run the reconciler now (it also runs every 5 minutes): ask AiSensy about every message still waiting to hear from WhatsApp (sent in the last 72 hours, not asked recently) and write what it reports. Never sends or resends anything. Returns how many messages were asked about.',
  category: 'communications',
  risk: 'WRITE',
  listedOn: LISTED_ON,
  schema: z.object({}).strict(),
  async run(context) {
    return { asked_about: await run<number>(context, RECONCILE, {}, 'reconcileWhatsappDelivery') };
  },
});

export const getBillingLogsTool = defineTool({
  name: 'aisensy_get_billing_logs',
  title: 'AiSensy billing',
  description:
    '[Communications · Read-only] What WhatsApp sends cost in a window (default the last 7 days): the billable AiSensy messages, newest first, with each one’s cost (a delivered campaign message at the price AiSensy billed its country, any other at the rate when it was sent — AiSensy bills a campaign by country, not per message), the window’s estimated total, what AiSensy actually reported billing where it did (null when it reported nothing), and the wallet. For one campaign’s bill use aisensy_get_campaign_analytics.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ from: isoDate, to: isoDate, ...pageArgs }).strict(),
  async run(context, args) {
    const filters = [eq('provider', 'AISENSY'), { field: 'cost', op: 'gte', value: '0.0001' }, ...between('created_at', args.from, args.to)];
    const input = { filters, page: args.page ?? 1, page_size: args.page_size ?? 25, sort_by: 'created_at', sort_dir: 'desc' };
    const [messages, stats] = await Promise.all([
      run<unknown>(context, DELIVERY_LOG, { input }, 'whatsappDeliveryLog'),
      run<{ total: { estimated_cost: number }; actual_cost: number | null; wallet: unknown; from: string; to: string }>(
        context,
        STATS,
        { from: args.from ?? null, to: args.to ?? null, provider: 'AISENSY' },
        'whatsappDeliveryStats'
      ),
    ]);
    return { from: stats.from, to: stats.to, estimated_cost: stats.total.estimated_cost, actual_cost: stats.actual_cost, wallet: stats.wallet, messages };
  },
});

export const getWalletBalanceTool = defineTool({
  name: 'aisensy_get_wallet_balance',
  title: 'AiSensy wallet balance',
  description:
    '[Communications · Read-only] The AiSensy wallet as AiSensy has it: balance and currency, low-balance warning, messaging tier and daily limit, quality rating, plan and its renewal, and the number. error says why it could not be read (e.g. NOT_CONFIGURED). fresh skips the one-minute copy.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ fresh: z.boolean().optional() }).strict(),
  run(context, args) {
    return run<unknown>(context, WALLET, { fresh: args.fresh ?? false }, 'whatsappWallet');
  },
});

/** " (value)" when there is one, else nothing. */
const inBrackets = (value?: string | null): string => (value ? ' (' + value + ')' : '');

interface Health {
  status: string;
  checks: { key: string; level: string; value: string }[];
}
interface Stats {
  total: { attempts: number; accepted: number; delivered: number; failed: number; unknown: number; pending: number; delivery_rate: number };
  failure_reasons: { reason: string; code: string; count: number }[];
}

export const runDiagnosticsTool = defineTool({
  name: 'aisensy_run_diagnostics',
  title: 'Diagnose WhatsApp delivery',
  description:
    '[Communications · Read-only] A plain diagnosis of why WhatsApp messages may be marked sent but not received: webhook health checks, the last days’ funnel (accepted → delivered), how many are still unknown or waiting, and the top failure reasons — with the next step for each finding. Reads only; sends and changes nothing.',
  category: 'communications',
  listedOn: LISTED_ON,
  schema: z.object({ from: isoDate, to: isoDate }).strict(),
  async run(context, args) {
    const [health, stats] = await Promise.all([
      run<Health>(context, WEBHOOK_HEALTH, {}, 'whatsappWebhookHealth'),
      run<Stats>(context, STATS, { from: args.from ?? null, to: args.to ?? null, provider: 'AISENSY' }, 'whatsappDeliveryStats'),
    ]);
    const findings: string[] = [];
    for (const check of health.checks.filter((entry) => entry.level !== 'OK')) findings.push(`${check.key} is ${check.level}${inBrackets(check.value)}.`);
    if (stats.total.accepted > 0 && stats.total.delivered === 0) {
      findings.push('AiSensy accepted messages but none is reported delivered: check the webhook URL and secret in AiSensy, then run aisensy_reconcile_delivery.');
    }
    if (stats.total.unknown > 0) findings.push(`${stats.total.unknown} message(s) heard nothing for 72 hours (UNKNOWN). They are never resent automatically.`);
    const top = stats.failure_reasons[0];
    if (top) findings.push(`Most common failure: ${top.reason || 'no reason given'}${inBrackets(top.code)}, ${top.count} time(s).`);
    return { status: health.status, findings: findings.length ? findings : ['No problem found.'], health, funnel: stats.total, failure_reasons: stats.failure_reasons };
  },
});

export const retryFailedMessageTool = defineTool({
  name: 'aisensy_retry_failed_message',
  title: 'Send a failed WhatsApp message again',
  description:
    '[Communications · Writes data] Send one FAILED or REJECTED one-off WhatsApp message again, as a new message (a new log row linked to the old one). It is a real, paid message to a real person: show the user the message and confirm first. Refused for a one-time code, a campaign recipient, an opted-out number, a switched-off scenario, or while sends are paused. Never for a message whose fate is unknown.',
  category: 'communications',
  risk: 'WRITE',
  confirm: true,
  outward: true,
  listedOn: LISTED_ON,
  schema: z.object({ log_id: logId }).strict(),
  run(context, args) {
    return run<unknown>(context, RETRY, { id: args.log_id }, 'retryWhatsappMessage');
  },
});

export const AISENSY_OPS_TOOLS = [
  getWebhookLogsTool,
  getWebhookEventTool,
  getWebhookHealthTool,
  replayFailedWebhookTool,
  syncMessageStatusTool,
  reconcileDeliveryTool,
  getBillingLogsTool,
  getWalletBalanceTool,
  runDiagnosticsTool,
  retryFailedMessageTool,
] as const;
