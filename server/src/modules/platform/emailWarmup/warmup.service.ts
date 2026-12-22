import type { Types } from 'mongoose';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { DAY_MS, HEALTH_WINDOW_DAYS } from './warmup.constants';
import { WarmupMailboxModel, WarmupMessageModel, type IWarmupMailbox, type IWarmupMessage, type IWarmupSettings } from './warmup.model';
import { dailyQuota, dayNumber } from './warmup.plan';
import { getSettings } from './warmup.settings';

/** The Mailboxes and Logs tables of the warm-up page (@duncit/table on the console). */

const MAILBOX_TABLE: TableEntityConfig = {
  searchFields: ['email', 'last_error'],
  sortFields: { email: 'email', kind: 'kind', status: 'status', health: 'health', enabled: 'enabled', started_at: 'started_at', created_at: 'created_at' },
  filterFields: { kind: { type: 'enum' }, status: { type: 'enum' }, enabled: { type: 'boolean' }, health: { type: 'number' } },
  defaultSort: { created_at: -1 },
};

const MESSAGE_TABLE: TableEntityConfig = {
  searchFields: ['from_email', 'to_email', 'subject', 'error'],
  sortFields: { sent_at: 'sent_at', from_email: 'from_email', to_email: 'to_email', kind: 'kind', status: 'status', placement: 'placement' },
  filterFields: {
    kind: { type: 'enum' },
    status: { type: 'enum' },
    placement: { type: 'enum' },
    from_email: { type: 'string' },
    to_email: { type: 'string' },
    sent_at: { type: 'date' },
  },
  defaultSort: { sent_at: -1 },
};

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : '');

/** Today's number of new warm-up mails for a mailbox. */
const quotaOf = (doc: IWarmupMailbox, settings: IWarmupSettings) =>
  dailyQuota(dayNumber(doc.started_at, new Date()), settings, doc.max_per_day, doc.status === 'NEEDS_RECOVERY');

export interface MailboxStats {
  sent_7d: number;
  inbox_7d: number;
  spam_7d: number;
  replies_7d: number;
}

export function pubMailbox(doc: IWarmupMailbox, stats: MailboxStats | undefined, todayQuota: number) {
  return {
    id: String(doc._id),
    email: doc.email,
    kind: doc.kind,
    enabled: doc.enabled,
    status: doc.status,
    health: doc.health,
    started_at: iso(doc.started_at),
    day: doc.started_at ? dayNumber(doc.started_at, new Date()) : 0,
    today_quota: doc.enabled ? todayQuota : 0,
    max_per_day: doc.max_per_day,
    reply_rate: doc.reply_rate,
    scopes: doc.scopes,
    last_error: doc.last_error,
    last_error_at: iso(doc.last_error_at),
    created_at: iso(doc.created_at),
    sent_7d: stats?.sent_7d ?? 0,
    inbox_7d: stats?.inbox_7d ?? 0,
    spam_7d: stats?.spam_7d ?? 0,
    replies_7d: stats?.replies_7d ?? 0,
  };
}

/** Last-7-days counts for the given sending mailboxes. */
export async function statsFor(ids: Types.ObjectId[], now = new Date()): Promise<Map<string, MailboxStats>> {
  if (ids.length === 0) return new Map();
  const rows = await WarmupMessageModel.aggregate<{ _id: unknown } & MailboxStats>([
    { $match: { from_mailbox: { $in: ids }, status: 'SENT', sent_at: { $gte: new Date(now.getTime() - HEALTH_WINDOW_DAYS * DAY_MS) } } },
    {
      $group: {
        _id: '$from_mailbox',
        sent_7d: { $sum: 1 },
        inbox_7d: { $sum: { $cond: [{ $in: ['$placement', ['INBOX', 'PROMOTIONS', 'OTHER_TAB']] }, 1, 0] } },
        spam_7d: { $sum: { $cond: [{ $eq: ['$placement', 'SPAM'] }, 1, 0] } },
        replies_7d: { $sum: { $cond: [{ $eq: ['$kind', 'REPLY'] }, 1, 0] } },
      },
    },
  ]);
  return new Map(rows.map(({ _id, ...stats }) => [String(_id), stats]));
}

export function pubMessage(doc: IWarmupMessage) {
  return {
    id: String(doc._id),
    kind: doc.kind,
    from_email: doc.from_email,
    to_email: doc.to_email,
    subject: doc.subject,
    status: doc.status,
    error: doc.error,
    placement: doc.placement,
    opened: Boolean(doc.opened),
    rescued: Boolean(doc.rescued),
    important: Boolean(doc.important),
    replied: Boolean(doc.replied),
    sent_at: iso(doc.sent_at),
    checked_at: iso(doc.checked_at),
  };
}

export const warmupTables = {
  async mailboxes(input: TableQueryInput | null | undefined) {
    const [{ docs, total, page, page_size }, settings] = await Promise.all([
      runTableQuery<IWarmupMailbox>(WarmupMailboxModel, {}, input, MAILBOX_TABLE),
      getSettings(),
    ]);
    const stats = await statsFor(docs.map((d) => d._id));
    const rows = docs.map((doc) => pubMailbox(doc, stats.get(String(doc._id)), quotaOf(doc, settings)));
    return { rows, total, page, page_size };
  },

  async messages(input: TableQueryInput | null | undefined) {
    const { docs, total, page, page_size } = await runTableQuery<IWarmupMessage>(WarmupMessageModel, {}, input, MESSAGE_TABLE);
    return { rows: docs.map(pubMessage), total, page, page_size };
  },
};

/** One mailbox as the table shows it, after a change to it. */
export async function mailboxRow(doc: IWarmupMailbox) {
  const [stats, settings] = await Promise.all([statsFor([doc._id]), getSettings()]);
  return pubMailbox(doc, stats.get(String(doc._id)), quotaOf(doc, settings));
}

export function pubSettings(doc: IWarmupSettings) {
  return {
    start_per_day: doc.start_per_day,
    ramp_per_day: doc.ramp_per_day,
    max_per_day: doc.max_per_day,
    reply_rate: doc.reply_rate,
    weekdays_only: doc.weekdays_only,
    window_start: doc.window_start,
    window_end: doc.window_end,
    timezone: doc.timezone,
    tag: doc.tag,
    label_name: doc.label_name,
    languages: doc.languages,
    pause_failure_rate: doc.pause_failure_rate,
    updated_at: iso(doc.updated_at),
  };
}
