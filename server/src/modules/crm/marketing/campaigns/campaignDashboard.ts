import { GraphQLError } from 'graphql';
import { CAMPAIGN_LIMITS } from './campaign.limits';
import { DAY_MS, isSocialChannel, type CampaignChannel } from './campaign.types';
import { heatmap, timeline } from './campaignEvent.service';
import { campaignRows, campaignsOf, currencySymbol } from './campaignService';
import type { CampaignRow } from './campaignStore';

/** The Campaigns dashboard: what went out in a window, what people did with it, and what needs somebody now. */

export interface DashboardInput {
  from: string;
  to: string;
  channels: readonly CampaignChannel[];
}

/** A window of whole days, as the dashboard's range picker sends it. */
function windowOf({ from, to }: Pick<DashboardInput, 'from' | 'to'>): { start: Date; end: Date } {
  const start = new Date(from);
  const end = new Date(to);
  const days = (end.getTime() - start.getTime()) / DAY_MS;
  if (Number.isNaN(days) || days < 0 || days > CAMPAIGN_LIMITS.dashboardDays) {
    throw new GraphQLError(`Pick a range of at most ${CAMPAIGN_LIMITS.dashboardDays} days`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { start, end };
}

const SUMMED = ['reachable', 'sent', 'delivered', 'opened', 'clicked', 'replied', 'unsubscribed', 'skipped', 'failed', 'conversions', 'revenue', 'cost'] as const;
type Totals = Record<(typeof SUMMED)[number], number>;

function totalsOf(rows: readonly CampaignRow[]): Totals {
  const totals = Object.fromEntries(SUMMED.map((key) => [key, 0])) as Totals;
  for (const row of rows) for (const key of SUMMED) totals[key] += row[key];
  return { ...totals, revenue: Math.round(totals.revenue * 100) / 100, cost: Math.round(totals.cost * 100) / 100 };
}

const ratio = (part: number, whole: number): number => (whole > 0 ? Math.round((part / whole) * 10_000) / 10_000 : 0);

const rates = (totals: Totals) => ({
  delivery_rate: ratio(totals.delivered, totals.sent),
  open_rate: ratio(totals.opened, totals.delivered),
  click_rate: ratio(totals.clicked, totals.delivered),
  unsubscribe_rate: ratio(totals.unsubscribed, totals.delivered),
  conversion_rate: ratio(totals.conversions, totals.clicked),
});

/** A post is seen, not delivered to anybody: its clicks are a share of whoever it reached. */
const postRates = (totals: Totals) => ({ ...rates({ ...totals, sent: 0, delivered: totals.opened }), open_rate: 0 });

/** Rates are of people written to. Posts beside messages are added up with them, and left out of the rates. */
const figures = (rows: readonly CampaignRow[]) => {
  const messages = rows.filter((row) => !isSocialChannel(row.channel));
  const totals = totalsOf(rows);
  return { campaigns: rows.length, ...totals, ...(messages.length > 0 ? rates(totalsOf(messages)) : postRates(totals)) };
};

const WENT_OUT = ['SENDING', 'PAUSED', 'SENT', 'PARTIAL', 'LIVE', 'ENDED', 'FAILED'];
const TOP = 8;

const best = (rows: readonly CampaignRow[]): CampaignRow[] => {
  const score = (row: CampaignRow) => row.conversions * 1_000_000 + row.clicked * 1_000 + row.opened;
  return [...rows].filter((row) => score(row) > 0).sort((a, b) => score(b) - score(a)).slice(0, TOP);
};

const dueAt = (row: CampaignRow): number => row.scheduled_at?.getTime() ?? 0;

export async function campaignDashboard(input: DashboardInput) {
  const { start, end } = windowOf(input);
  const length = end.getTime() - start.getTime();
  const [rows, before, open, currency] = await Promise.all([
    campaignRows(input.channels, { state: { $in: WENT_OUT }, started_at: { $gte: start, $lte: end } }),
    campaignRows(input.channels, { state: { $in: WENT_OUT }, started_at: { $gte: new Date(start.getTime() - length), $lt: start } }),
    campaignRows(input.channels, { state: { $in: ['SCHEDULED', 'SENDING', 'PAUSED', 'LIVE', 'DRAFT', 'FAILED'] } }, [{ $limit: 200 }]),
    currencySymbol(),
  ]);
  const ids = rows.map((row) => row.campaign_id);
  const match = { campaign_id: { $in: ids }, at: { $gte: start, $lte: end } };
  const [points, hours] = await Promise.all([timeline(match, 'day'), heatmap(match)]);
  const inState = (...states: string[]) => open.filter((row) => states.includes(row.state));
  return {
    currency,
    totals: figures(rows),
    previous: figures(before),
    by_channel: input.channels.map((channel) => ({ channel, ...figures(rows.filter((row) => row.channel === channel)) })).filter((one) => one.campaigns > 0),
    timeline: points,
    heatmap: hours,
    top: await campaignsOf(best(rows)),
    upcoming: await campaignsOf(inState('SCHEDULED').sort((a, b) => dueAt(a) - dueAt(b)).slice(0, TOP)),
    running: await campaignsOf(inState('SENDING', 'LIVE').slice(0, TOP)),
    attention: await campaignsOf(inState('PAUSED', 'FAILED').slice(0, TOP)),
    drafts: inState('DRAFT').length,
  };
}
