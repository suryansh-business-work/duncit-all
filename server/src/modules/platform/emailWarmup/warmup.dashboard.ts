import { DAY_MS, HEALTH_WINDOW_DAYS, MAX_MAILBOXES } from './warmup.constants';
import { WarmupDomainCheckModel, WarmupMailboxModel, WarmupMessageModel, type IWarmupDomainCheck, type IWarmupMailbox } from './warmup.model';
import { getSettings } from './warmup.settings';

/**
 * The warm-up dashboard: the pool at a glance (how many mailboxes, how many
 * ready, which need help), the last 7 days of placement (inbox, tabs, spam,
 * lost), a day-by-day chart and each sending domain's DNS health. Everything
 * is counted in the database; nothing here touches Gmail.
 */

export interface DailyPoint {
  date: string;
  sent: number;
  inbox: number;
  spam: number;
  replies: number;
}

/** Calendar day (YYYY-MM-DD) of an instant in a time zone. */
export const localDate = (at: Date, timezone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

/** One point per day for the last `days` days, oldest first, zero where nothing was sent. */
export function fillDays(rows: DailyPoint[], days: number, timezone: string, now: Date): DailyPoint[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return Array.from({ length: days }, (_, i) => {
    const date = localDate(new Date(now.getTime() - (days - 1 - i) * DAY_MS), timezone);
    return byDate.get(date) ?? { date, sent: 0, inbox: 0, spam: 0, replies: 0 };
  });
}

const count = (rows: { _id: string; n: number }[], key: string) => rows.find((r) => r._id === key)?.n ?? 0;

export async function warmupDashboard(days = 14, now = new Date()) {
  const settings = await getSettings();
  const since7 = new Date(now.getTime() - HEALTH_WINDOW_DAYS * DAY_MS);
  const sinceChart = new Date(now.getTime() - days * DAY_MS);
  const [mailboxes, placements, statuses, daily, domains] = await Promise.all([
    WarmupMailboxModel.find().select('email kind enabled status health').lean<IWarmupMailbox[]>(),
    WarmupMessageModel.aggregate<{ _id: string; n: number }>([
      { $match: { status: 'SENT', sent_at: { $gte: since7 } } },
      { $group: { _id: '$placement', n: { $sum: 1 } } },
    ]),
    WarmupMessageModel.aggregate<{ _id: string; n: number }>([
      { $match: { sent_at: { $gte: since7 } } },
      { $group: { _id: { $concat: ['$kind', ':', '$status'] }, n: { $sum: 1 } } },
    ]),
    WarmupMessageModel.aggregate<DailyPoint>([
      { $match: { status: 'SENT', sent_at: { $gte: sinceChart } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$sent_at', timezone: settings.timezone } },
          sent: { $sum: 1 },
          inbox: { $sum: { $cond: [{ $in: ['$placement', ['INBOX', 'PROMOTIONS', 'OTHER_TAB']] }, 1, 0] } },
          spam: { $sum: { $cond: [{ $eq: ['$placement', 'SPAM'] }, 1, 0] } },
          replies: { $sum: { $cond: [{ $eq: ['$kind', 'REPLY'] }, 1, 0] } },
        },
      },
      { $project: { _id: 0, date: '$_id', sent: 1, inbox: 1, spam: 1, replies: 1 } },
    ]),
    WarmupDomainCheckModel.find().sort({ domain: 1 }).lean<IWarmupDomainCheck[]>(),
  ]);
  const scores = mailboxes.map((m) => m.health).filter((h): h is number => typeof h === 'number');
  const byStatus = (status: string) => mailboxes.filter((m) => m.status === status).length;
  return {
    max_mailboxes: MAX_MAILBOXES,
    mailboxes: mailboxes.length,
    gmail: mailboxes.filter((m) => m.kind === 'GMAIL').length,
    smtp: mailboxes.filter((m) => m.kind === 'SMTP').length,
    warming: byStatus('WARMING'),
    ready: byStatus('READY'),
    needs_recovery: byStatus('NEEDS_RECOVERY'),
    paused: byStatus('PAUSED'),
    errors: byStatus('ERROR'),
    average_health: scores.length ? Math.round(scores.reduce((sum, h) => sum + h, 0) / scores.length) : null,
    week: {
      sent: count(statuses, 'SEND:SENT'),
      replies: count(statuses, 'REPLY:SENT'),
      failed: count(statuses, 'SEND:FAILED') + count(statuses, 'REPLY:FAILED'),
      skipped: count(statuses, 'SEND:SKIPPED') + count(statuses, 'REPLY:SKIPPED'),
      inbox: count(placements, 'INBOX'),
      promotions: count(placements, 'PROMOTIONS'),
      other_tab: count(placements, 'OTHER_TAB'),
      spam: count(placements, 'SPAM'),
      not_found: count(placements, 'NOT_FOUND'),
      pending: count(placements, 'PENDING'),
    },
    daily: fillDays(daily, days, settings.timezone, now),
    domains: domains.map((d) => ({
      domain: d.domain,
      score: d.score,
      spf: d.spf,
      dmarc: d.dmarc,
      dkim_selectors: d.dkim_selectors,
      mx: d.mx,
      blacklisted_on: d.blacklisted_on,
      unchecked_lists: d.unchecked_lists,
      checked_at: d.checked_at.toISOString(),
    })),
  };
}
