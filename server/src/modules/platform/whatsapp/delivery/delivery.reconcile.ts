import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { inSequence } from '@utils/in-sequence';
import { AISENSY_OUTCOMES, campaignOutcome, type AisensyContactOutcome, type AisensyOutcome } from '@modules/platform/aisensy/aisensy.insights';
import { isProjectApiConfigured, listCampaigns } from '@modules/platform/aisensy/aisensy.project';
import { WaMessageLogModel, type IWaMessageLog } from '../waMessageLog.model';
import { applyReceipt, type ApplyResult } from './delivery.apply';
import { UNKNOWN_AFTER_MS } from './delivery.lifecycle';
import type { DeliveryReceipt } from './delivery.receipt';

/**
 * Asking AiSensy what became of a message no receipt has told us about.
 *
 * AiSensy offers no "status of one message" call; what it does offer is a
 * campaign's audience by outcome (delivered to, read by, answered by, failed)
 * over a window. A message is matched in it by its number AND by being the
 * send nearest to when AiSensy says it went — the same campaign can reach the
 * same number twice in a day. Whatever is found is written through
 * `applyReceipt`, the one place a delivery fact is stored, so a reconciliation
 * and a late webhook can never disagree or double up.
 *
 * Nothing here ever sends anything. A message nobody can account for stays
 * SUBMITTED and, once old, reads UNKNOWN — it is never resent automatically.
 */

const MINUTE_MS = 60_000;
/** AiSensy's clock and ours may differ a little. */
const SLACK_MS = 5 * MINUTE_MS;
/** A figure belongs to the send nearest to when AiSensy says it went. */
const SAME_MESSAGE_MS = 30 * MINUTE_MS;
/** Too new to ask about: a receipt usually lands within seconds. */
const SETTLE_MS = 10 * MINUTE_MS;
const RECHECK_YOUNG_MS = 15 * MINUTE_MS;
const RECHECK_OLD_MS = 60 * MINUTE_MS;
const YOUNG_MS = 6 * 60 * MINUTE_MS;
const PER_TICK = 40;

const STATE_OF: Readonly<Record<AisensyOutcome, DeliveryReceipt['state']>> = {
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  REPLIED: 'REPLIED',
  CLICKED: 'READ',
  FAILED: 'FAILED',
};

type Row = Pick<IWaMessageLog, '_id' | 'campaign' | 'destination' | 'submitted_message_id' | 'created_at'>;

const notConfigured = () =>
  new GraphQLError('Add the AiSensy Project ID and Project API Key in the Tech portal to read delivery from AiSensy', {
    extensions: { code: 'BAD_REQUEST' },
  });

function momentFor(outcome: AisensyOutcome, contact: AisensyContactOutcome): Date | null {
  if (outcome === 'DELIVERED') return contact.delivered_at;
  if (outcome === 'READ') return contact.read_at;
  if (outcome === 'FAILED') return contact.failed_at;
  return null;
}

const isTheirs = (row: Row, contact: AisensyContactOutcome): boolean =>
  !contact.sent_at || Math.abs(row.created_at.getTime() - contact.sent_at.getTime()) <= SAME_MESSAGE_MS;

export interface ReconcileOutcome {
  id: string;
  /** What was found and written, in the order AiSensy was asked. */
  found: ApplyResult[];
  error: string;
}

/** Ask one AiSensy campaign about a group of its messages, and write what it says. */
async function reconcileGroup(campaignId: string, rows: readonly Row[], now: Date): Promise<ReconcileOutcome[]> {
  const times = rows.map((row) => row.created_at.getTime());
  const from = new Date(Math.min(...times) - SLACK_MS);
  const to = new Date(Math.min(now.getTime(), Math.max(...times) + UNKNOWN_AFTER_MS));
  const asked = rows.map((row) => ({ row, result: { id: String(row._id), found: [] as ApplyResult[], error: '' } }));
  await inSequence(AISENSY_OUTCOMES, async (outcome) => {
    const contacts = await campaignOutcome(campaignId, outcome, from, to);
    await inSequence(asked, async ({ row, result }) => {
      const contact = contacts.find((entry) => entry.number === row.destination && isTheirs(row, entry));
      if (!contact) return;
      const receipt: DeliveryReceipt = {
        message_id: row.submitted_message_id,
        wamid: '',
        state: STATE_OF[outcome],
        provider_status: outcome,
        at: momentFor(outcome, contact) ?? now,
        failure_code: outcome === 'FAILED' ? contact.failure_code : '',
        failure_reason: outcome === 'FAILED' ? contact.failure_reason : '',
        event_id: '',
      };
      result.found.push(await applyReceipt(receipt, { source: 'RECONCILE', now }));
    });
  });
  return asked.map(({ result }) => result);
}

/** Reconcile rows, grouped by their AiSensy campaign so each campaign is asked once per outcome. */
export async function reconcileRows(rows: readonly Row[], now = new Date()): Promise<ReconcileOutcome[]> {
  if (rows.length === 0) return [];
  const campaigns = await listCampaigns();
  const idByName = new Map(campaigns.filter((campaign) => campaign.id).map((campaign) => [campaign.name, String(campaign.id)]));
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.campaign, [...(groups.get(row.campaign) ?? []), row]);
  const outcomes: ReconcileOutcome[] = [];
  await inSequence([...groups], async ([name, group]) => {
    const campaignId = idByName.get(name);
    let results: ReconcileOutcome[];
    if (campaignId) {
      results = await reconcileGroup(campaignId, group, now).catch((error: unknown) => {
        const message = error instanceof Error ? error.message.slice(0, 300) : 'AiSensy did not answer';
        return group.map((row) => ({
          id: String(row._id),
          found: [],
          error: message,
        }));
      });
    } else {
      results = group.map((row) => ({
        id: String(row._id),
        found: [],
        error: `AiSensy has no campaign named "${name}" to read delivery from`,
      }));
    }
    await inSequence(results, (result) =>
      WaMessageLogModel.updateOne({ _id: result.id }, { $set: { last_checked_at: now, check_error: result.error } }).then(() => undefined)
    );
    outcomes.push(...results);
  });
  return outcomes;
}

const ROW_FIELDS = 'campaign destination submitted_message_id created_at';

/** Ask AiSensy now about one message. Refused for a message AiSensy never took. */
export async function reconcileMessage(id: string, now = new Date()): Promise<ReconcileOutcome> {
  if (!(await isProjectApiConfigured())) throw notConfigured();
  const row = await WaMessageLogModel.findById(id).select(`${ROW_FIELDS} status`).lean<Row & { status: string }>();
  if (!row)
    throw new GraphQLError('That message is not in the log', {
      extensions: { code: 'NOT_FOUND' },
    });
  if (row.status !== 'SENT' || !row.submitted_message_id) {
    throw new GraphQLError('AiSensy never accepted this message, so it has nothing to report about it', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const [outcome] = await reconcileRows([row], now);
  return outcome;
}

/** The messages still waiting to hear from WhatsApp that are due a question. */
export function dueFilter(now: Date): Record<string, unknown> {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const notSince = (ms: number) => [{ last_checked_at: null }, { last_checked_at: { $lt: ago(ms) } }];
  return {
    status: 'SENT',
    submitted_message_id: { $gt: '' },
    delivered_at: null,
    failed_at: null,
    expired_at: null,
    created_at: { $gte: ago(UNKNOWN_AFTER_MS), $lt: ago(SETTLE_MS) },
    $or: [
      { created_at: { $gte: ago(YOUNG_MS) }, $or: notSince(RECHECK_YOUNG_MS) },
      { created_at: { $lt: ago(YOUNG_MS) }, $or: notSince(RECHECK_OLD_MS) },
    ],
  };
}

/** The scheduled sweep: every few minutes, the messages nobody has heard back about. */
export async function reconcileDue(now = new Date()): Promise<number> {
  if (!(await isProjectApiConfigured())) return 0;
  const rows = await WaMessageLogModel.find(dueFilter(now)).select(ROW_FIELDS).sort({ last_checked_at: 1, created_at: 1 }).limit(PER_TICK).lean<Row[]>();
  try {
    await reconcileRows(rows, now);
  } catch (error) {
    logs.server.warn('whatsapp', 'reconcileDue', { error, rows: rows.length });
  }
  return rows.length;
}
