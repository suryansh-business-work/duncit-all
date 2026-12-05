import type { PipelineStage } from 'mongoose';
import { walletView } from '@modules/crm/marketing/campaigns/whatsapp/whatsapp.wallet';
import { getAppTimeZone } from '@utils/app-time';
import type { TableFilterInput, TableQueryInput } from '@utils/table-query';
import { WaMessageLogModel } from '../waMessageLog.model';
import { deliveryUnion } from './delivery.table';

/**
 * The dashboard's figures for a window, worked out from the same union the
 * log pages through — so a card and the rows behind it can never disagree.
 *
 * Rates are shares of the messages WhatsApp could have delivered (accepted by
 * the provider), not of every attempt, and each card says what it counts.
 * `actual_cost` is only what a provider reported; it is never the estimate.
 */

const WINDOW_DAYS_MAX = 92;
const TOP_FAILURES = 10;
const TOP_CAMPAIGNS = 15;

const REACHED = ['SENT', 'DELIVERED', 'READ', 'REPLIED'];
const DELIVERED = ['DELIVERED', 'READ', 'REPLIED'];
const READ = ['READ', 'REPLIED'];
const PENDING = ['CREATED', 'QUEUED', 'SUBMITTED'];
const NOT_SENT = ['REJECTED', 'SKIPPED'];
/** States in which the provider took the message, so it may have billed. */
const BILLABLE = ['SUBMITTED', 'SENT', 'DELIVERED', 'READ', 'REPLIED', 'FAILED', 'EXPIRED', 'UNKNOWN'];

const countIf = (states: string[]) => ({
  $sum: { $cond: [{ $in: ['$delivery_status', states] }, 1, 0] },
});
const countIs = (state: string) => ({
  $sum: { $cond: [{ $eq: ['$delivery_status', state] }, 1, 0] },
});

const COUNTS = {
  attempts: { $sum: 1 },
  accepted: countIf(BILLABLE),
  pending: countIf(PENDING),
  not_sent: countIf(NOT_SENT),
  sent: countIf(REACHED),
  delivered: countIf(DELIVERED),
  read: countIf(READ),
  replied: countIs('REPLIED'),
  failed: countIs('FAILED'),
  expired: countIs('EXPIRED'),
  unknown: countIs('UNKNOWN'),
  estimated_cost: {
    $sum: { $cond: [{ $in: ['$delivery_status', BILLABLE] }, '$cost', 0] },
  },
};

export interface StatsWindow {
  from: Date;
  to: Date;
}

/** A window of at most {@link WINDOW_DAYS_MAX} days ending at `to` (default: now), starting at `from` (default: 7 days before). */
export function statsWindow(from?: string | null, to?: string | null, now = new Date()): StatsWindow {
  const end = to && !Number.isNaN(Date.parse(to)) ? new Date(to) : now;
  const earliest = new Date(end.getTime() - WINDOW_DAYS_MAX * 86_400_000);
  const start = from && !Number.isNaN(Date.parse(from)) ? new Date(from) : new Date(end.getTime() - 7 * 86_400_000);
  return { from: start < earliest ? earliest : start, to: end };
}

const rate = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 10_000) / 100 : 0);

export interface ProviderCounts {
  provider: string;
  attempts: number;
  accepted: number;
  pending: number;
  not_sent: number;
  sent: number;
  delivered: number;
  read: number;
  replied: number;
  failed: number;
  expired: number;
  unknown: number;
  estimated_cost: number;
  delivery_rate: number;
  read_rate: number;
  reply_rate: number;
  failure_rate: number;
}

function withRates(row: Omit<ProviderCounts, 'delivery_rate' | 'read_rate' | 'reply_rate' | 'failure_rate'>): ProviderCounts {
  return {
    ...row,
    estimated_cost: Math.round(row.estimated_cost * 100) / 100,
    delivery_rate: rate(row.delivered, row.accepted),
    read_rate: rate(row.read, row.delivered),
    reply_rate: rate(row.replied, row.delivered),
    failure_rate: rate(row.failed + row.not_sent, row.attempts),
  };
}

type Raw = Record<string, unknown>;
const n = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

/** What each facet groups by. The union projects every text field to a string, so these are never missing. */
interface Facets {
  providers: (Raw & { _id: string })[];
  total: Raw[];
  daily: (Raw & { _id: { day: string; provider: string } })[];
  failures: (Raw & { _id: { reason: string; code: string } })[];
  campaigns: (Raw & { _id: { campaign: string; provider: string }; template: string })[];
}

function countsOf(row: Raw, provider: string) {
  return {
    provider,
    attempts: n(row.attempts),
    accepted: n(row.accepted),
    pending: n(row.pending),
    not_sent: n(row.not_sent),
    sent: n(row.sent),
    delivered: n(row.delivered),
    read: n(row.read),
    replied: n(row.replied),
    failed: n(row.failed),
    expired: n(row.expired),
    unknown: n(row.unknown),
    estimated_cost: n(row.estimated_cost),
  };
}

/** Everything the dashboard draws for one window, optionally one provider only. */
export async function deliveryStats(
  input: {
    from?: string | null;
    to?: string | null;
    provider?: string | null;
  } = {}
) {
  const window = statsWindow(input.from, input.to);
  const filters: TableFilterInput[] = [
    {
      field: 'created_at',
      op: 'between',
      values: [window.from.toISOString(), window.to.toISOString()],
    },
  ];
  if (input.provider) filters.push({ field: 'provider', op: 'eq', value: input.provider });
  const query: TableQueryInput = { filters };
  const zone = getAppTimeZone();
  const pipeline: PipelineStage[] = [
    ...(await deliveryUnion(query)),
    {
      $facet: {
        providers: [{ $group: { _id: '$provider', ...COUNTS } }, { $sort: { _id: 1 } }],
        total: [{ $group: { _id: null, ...COUNTS } }],
        daily: [
          {
            $group: {
              _id: {
                day: {
                  $dateToString: {
                    format: '%Y-%m-%d',
                    date: '$created_at',
                    timezone: zone,
                  },
                },
                provider: '$provider',
              },
              ...COUNTS,
            },
          },
          { $sort: { '_id.day': 1, '_id.provider': 1 } },
        ],
        failures: [
          {
            $match: {
              delivery_status: { $in: ['FAILED', 'REJECTED', 'EXPIRED'] },
            },
          },
          {
            $group: {
              _id: { reason: '$failure_reason', code: '$failure_code' },
              count: { $sum: 1 },
            },
          },
          { $sort: { count: -1 } },
          { $limit: TOP_FAILURES },
        ],
        campaigns: [
          { $match: { campaign: { $gt: '' } } },
          {
            $group: {
              _id: { campaign: '$campaign', provider: '$provider' },
              template: { $first: '$template' },
              ...COUNTS,
            },
          },
          { $sort: { attempts: -1 } },
          { $limit: TOP_CAMPAIGNS },
        ],
      },
    },
  ];
  const [[facets], wallet] = await Promise.all([
    WaMessageLogModel.aggregate<Facets>(pipeline).allowDiskUse(true),
    !input.provider || input.provider === 'AISENSY' ? walletView() : Promise.resolve(null),
  ]);
  const actualCost = await reportedCost(window);
  // $facet always answers one document with every facet as a list, empty or not.
  const total = facets.total[0];
  return {
    from: window.from.toISOString(),
    to: window.to.toISOString(),
    time_zone: zone,
    total: withRates(countsOf(total ?? {}, 'ALL')),
    providers: facets.providers.map((row) => withRates(countsOf(row, row._id))),
    daily: facets.daily.map((row) => ({ day: row._id.day, ...withRates(countsOf(row, row._id.provider)) })),
    failure_reasons: facets.failures.map((row) => ({ reason: row._id.reason, code: row._id.code, count: n(row.count) })),
    campaigns: facets.campaigns.map((row) => ({
      campaign: row._id.campaign,
      template: row.template,
      ...withRates(countsOf(row, row._id.provider)),
    })),
    actual_cost: actualCost,
    /** The AiSensy wallet as Campaigns reads it (cached a minute); null when only OpenWA was asked for. */
    wallet,
  };
}

/** What AiSensy reported billing for one-off sends in the window; null when it reported nothing. */
async function reportedCost(window: StatsWindow): Promise<number | null> {
  const [row] = await WaMessageLogModel.aggregate<{
    total: number;
    count: number;
  }>([
    {
      $match: {
        created_at: { $gte: window.from, $lte: window.to },
        actual_cost: { $ne: null },
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: '$actual_cost' },
        count: { $sum: 1 },
      },
    },
  ]);
  return row?.count ? Math.round(row.total * 100) / 100 : null;
}
