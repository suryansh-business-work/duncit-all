import {
  CALL_SENTIMENTS,
  COMMS_LOG_DIRECTIONS,
  COMMS_LOG_ENTITIES,
} from '@modules/crm/communicationLog/communicationLog.model';
import { consoleLink } from './links';
import { userNames } from './lookups';
import type { AnalyticsWindow } from './window';
import { countOf, splitPeriod, sumBy, type PeriodTotals } from './aggregates';
import { within } from './signals';
import {
  breakdown,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsColumn,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import { CALL_OUTCOMES, loadOutreach, type LogCombo, type LogDay } from './crmOutreach.data';
import type { Broadcast } from './crmOutreach.whatsapp';

/**
 * Analytics > CRM Outreach: what the CRM team sends and calls. Calls (from the
 * portal, by AI, on their own phones), emails, WhatsApp messages and bulk
 * sends, the notes they keep and the reminders they owe.
 */

const HOME = consoleLink('crm', '/');
const WHATSAPP = consoleLink('crm', '/user-leads');
const BROADCASTS = consoleLink('crm', '/user-leads?selectedtab=broadcasts');
const REMINDERS = consoleLink('crm', '/reminders');

/** A call whose end nobody reported stands under one name, whatever stage it stopped at. */
const UNFINISHED = 'UNFINISHED';
const CALL_MODES = ['PORTAL', 'AI', 'DEVICE', 'OTHER'];
const BROADCAST_OUTCOMES = ['SENT', 'FAILED', 'SKIPPED', 'PENDING'];
const STAFF_COLUMNS: AnalyticsColumn[] = [
  { key: 'out_staff_calls', format: 'COUNT' },
  { key: 'out_staff_talk', format: 'DURATION' },
  { key: 'out_staff_emails', format: 'COUNT' },
  { key: 'out_staff_whatsapp', format: 'COUNT' },
  { key: 'out_staff_notes', format: 'COUNT' },
];
/** The talk-time column. */
const TALK = 1;

type Outreach = Awaited<ReturnType<typeof loadOutreach>>;

function outreachFigures(data: Outreach, window: AnalyticsWindow) {
  const log = (valueOf: (row: LogDay) => number) => splitPeriod(data.logDays, window, valueOf);
  return {
    calls: log((row) => row.calls),
    finished: log((row) => row.finished),
    connected: log((row) => row.connected),
    talked: log((row) => row.talked),
    talkSeconds: log((row) => row.talk_seconds),
    emails: log((row) => row.emails),
    emailsFailed: log((row) => row.emails_failed),
    sent: splitPeriod(data.messageDays, window, (row) => row.sent),
    received: splitPeriod(data.messageDays, window, (row) => row.received),
    optOuts: splitPeriod(data.optOuts, window, countOf),
    notes: splitPeriod(data.notes, window, (row) => row.count),
    due: splitPeriod(data.reminders, window, (row) => row.due),
    done: splitPeriod(data.reminders, window, (row) => row.done),
  };
}

type Figures = ReturnType<typeof outreachFigures>;

const broadcastSums = (rows: readonly Broadcast[]) => ({
  total: total(rows.map((row) => row.total)),
  sent: total(rows.map((row) => row.sent)),
  failed: total(rows.map((row) => row.failed)),
  skipped: total(rows.map((row) => row.skipped)),
  replied: total(rows.map((row) => row.replied)),
});

const startedIn = (rows: readonly Broadcast[], from: Date, to: Date) =>
  broadcastSums(within(rows, (row) => row.started_at, from, to));

const rate = (part: PeriodTotals, whole: PeriodTotals) =>
  [pct(part.now, whole.now), pct(part.before, whole.before)] as const;

/** The average connected call, in milliseconds; 0 when nobody was reached. */
const callLength = (seconds: number, calls: number) => (calls > 0 ? Math.round((seconds / calls) * 1000) : 0);

function outreachKpis(figures: Figures, data: Outreach, window: AnalyticsWindow): AnalyticsKpi[] {
  const { calls, talked, talkSeconds, emails, emailsFailed, sent, received, optOuts } = figures;
  const bulk = startedIn(data.broadcasts, window.from, window.to);
  const bulkBefore = startedIn(data.broadcasts, window.prevFrom, window.prevTo);
  const worse = { higherIsBetter: false };
  return [
    kpi('out_calls', calls.now, calls.before, { link: HOME }),
    kpi('out_connect_rate', ...rate(figures.connected, figures.finished), { format: 'PERCENT', link: HOME }),
    kpi(
      'out_call_length',
      callLength(talkSeconds.now, talked.now),
      callLength(talkSeconds.before, talked.before),
      { format: 'DURATION', link: HOME }
    ),
    kpi('out_emails', emails.now, emails.before, { link: HOME }),
    kpi('out_emails_failed', emailsFailed.now, emailsFailed.before, { ...worse, link: HOME }),
    kpi('out_wa_sent', sent.now, sent.before, { link: WHATSAPP }),
    kpi('out_wa_received', received.now, received.before, { link: WHATSAPP }),
    kpi('out_bulk_sent', bulk.sent, bulkBefore.sent, { link: BROADCASTS }),
    kpi('out_bulk_reply_rate', pct(bulk.replied, bulk.sent), pct(bulkBefore.replied, bulkBefore.sent), {
      format: 'PERCENT',
      link: BROADCASTS,
    }),
    kpi('out_opt_outs', optOuts.now, optOuts.before, { ...worse, link: WHATSAPP }),
    kpi('out_reminders_kept', ...rate(figures.done, figures.due), { format: 'PERCENT', link: REMINDERS }),
    kpi('out_reminders_overdue', data.overdue, null, { ...worse, link: REMINDERS }),
  ];
}

function outreachTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  const { calls, emails, sent, received, optOuts, notes, due, done } = figures;
  return [
    trend('out_contacts', window, [
      { key: 'out_calls', values: calls.series },
      { key: 'out_emails', values: emails.series },
      { key: 'out_wa_sent', values: sent.series },
    ]),
    trend(
      'out_whatsapp',
      window,
      [
        { key: 'out_wa_sent', values: sent.series },
        { key: 'out_wa_received', values: received.series },
        { key: 'out_opt_outs', values: optOuts.series },
      ],
      'COUNT',
      WHATSAPP
    ),
    trend(
      'out_follow_ups',
      window,
      [
        { key: 'out_notes', values: notes.series },
        { key: 'out_reminders_due', values: due.series },
        { key: 'out_reminders_done', values: done.series },
      ],
      'COUNT',
      REMINDERS
    ),
  ];
}

const outcomeOf = ({ _id }: LogCombo) => CALL_OUTCOMES.find((status) => status === _id.status) ?? UNFINISHED;
const counted = (combos: readonly LogCombo[], keyOf: (combo: LogCombo) => string) =>
  sumBy(combos, keyOf, (combo) => combo.count);

function outreachBreakdowns(data: Outreach, window: AnalyticsWindow): AnalyticsBreakdown[] {
  const calls = data.combos.filter(({ _id }) => _id.type === 'CALL');
  const delivered = data.combos.filter(({ _id }) => _id.type === 'CALL' || _id.status !== 'FAILED');
  const bulk = startedIn(data.broadcasts, window.from, window.to);
  const recipients = new Map([
    ['SENT', bulk.sent],
    ['FAILED', bulk.failed],
    ['SKIPPED', bulk.skipped],
    ['PENDING', Math.max(0, bulk.total - bulk.sent - bulk.failed - bulk.skipped)],
  ]);
  const inOrder = { ordered: true };
  return [
    breakdown('out_call_outcome', fixedSlices([...CALL_OUTCOMES, UNFINISHED], counted(calls, outcomeOf)), inOrder),
    breakdown('out_call_mode', fixedSlices(CALL_MODES, counted(calls, ({ _id }) => _id.mode))),
    breakdown('out_call_direction', fixedSlices(COMMS_LOG_DIRECTIONS, counted(calls, ({ _id }) => _id.direction))),
    breakdown(
      'out_call_sentiment',
      fixedSlices(CALL_SENTIMENTS, counted(calls, ({ _id }) => _id.sentiment ?? 'none')),
      inOrder
    ),
    breakdown('out_by_lead_type', fixedSlices(COMMS_LOG_ENTITIES, counted(delivered, ({ _id }) => _id.entity))),
    breakdown('out_bulk_outcome', fixedSlices(BROADCAST_OUTCOMES, recipients), { ...inOrder, link: BROADCASTS }),
  ];
}

/** Calls, emails, hand-written WhatsApp messages and notes per team member, the busiest first. */
async function staffLeaderboard(data: Outreach): Promise<AnalyticsLeaderboard> {
  const work = new Map<string, number[]>();
  const add = (id: string, column: number, value: number) => {
    const values = work.get(id) ?? STAFF_COLUMNS.map(() => 0);
    values[column] += value;
    work.set(id, values);
  };
  for (const row of data.staffLogs) {
    add(row._id, 0, row.calls);
    add(row._id, TALK, row.talk_seconds * 1000);
    add(row._id, 2, row.emails);
  }
  for (const row of data.staffMessages) add(row._id.toHexString(), 3, row.count);
  for (const { _id, count } of data.notes) {
    if (_id.current && _id.by) add(_id.by, 4, count);
  }
  // Talk time is how long the calls ran, not a piece of work of its own, so it only breaks ties.
  const done = (values: readonly number[]) => total(values) - values[TALK];
  const ranked = [...work.entries()].sort(([, a], [, b]) => done(b) - done(a) || b[TALK] - a[TALK]).slice(0, 10);
  const names = await userNames(ranked.map(([id]) => id));
  return {
    key: 'out_staff',
    columns: STAFF_COLUMNS,
    rows: ranked.map(([id, values]) => ({ id, name: names.get(id) ?? '', caption: null, values })),
    link: HOME,
  };
}

export async function crmOutreachAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const data = await loadOutreach(window);
  const figures = outreachFigures(data, window);
  return linkEverything(
    {
      kpis: outreachKpis(figures, data, window),
      trends: outreachTrends(figures, window),
      breakdowns: outreachBreakdowns(data, window),
      leaderboard: await staffLeaderboard(data),
    },
    HOME
  );
}
