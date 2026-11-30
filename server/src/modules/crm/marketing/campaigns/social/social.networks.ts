import { PUBLISHERS } from '../../social/providers';
import { providerReadiness } from '../../social/social.credentials';
import { SocialAccountModel } from '../../social/social.model';
import type { SocialAccountStatus } from '../../social/social.types';
import type { SocialChannel } from '../campaign.types';
import { INSIGHTS } from './insights';
import { ACCOUNT_METRICS, SOCIAL_METRICS, type MetricGap, type Needs, type SocialMetric } from './insights/insight.types';
import { allowed } from './insights/reading';
import { foremost, whyMissing } from './social.figures';
import { SocialPostInsightModel, type SocialPostInsightDoc } from './socialPostInsight.model';

/**
 * Each network as the campaign pages need to know it: whether posts can go out,
 * which figures its insights API gives with the accounts that are connected, and
 * what is missing, with how to put it right.
 */

interface Account {
  _id: unknown;
  platform: SocialChannel;
  name: string;
  status: SocialAccountStatus;
  scopes?: string[];
}

type Days = ReadonlyMap<string, SocialPostInsightDoc>;

/** What each account's network last said of the account itself: only it knows that an API is switched off or a plan too small. */
async function lastDays(accountIds: readonly string[]): Promise<Days> {
  const rows = await SocialPostInsightModel.aggregate<SocialPostInsightDoc>([
    { $match: { account_id: { $in: [...accountIds] }, external_id: '' } },
    { $sort: { day: -1 } },
    { $group: { _id: '$account_id', last: { $first: '$$ROOT' } } },
    { $replaceRoot: { newRoot: '$last' } },
  ]);
  return new Map(rows.map((row) => [row.account_id, row]));
}

/** Refusals the whole network's, whichever account is asked. */
const APP_WIDE: ReadonlySet<MetricGap> = new Set(['API_NOT_ENABLED', 'API_VERSION', 'ACCESS_LEVEL']);

const refusalOf = (account: Account, days: Days): MetricGap | undefined => Object.values(days.get(String(account._id))?.gaps ?? {}).find((gap) => APP_WIDE.has(gap));

/** Why one account does not give a figure now, or null when it does. */
function gapOf(account: Account, scopes: readonly string[], days: Days): MetricGap | null {
  if (account.status === 'EXPIRED') return 'RECONNECT';
  if (!allowed(account.scopes ?? [], scopes)) return 'MISSING_PERMISSION';
  // A public figure is not held up by an API that only the private ones come from.
  return scopes.length > 0 ? (refusalOf(account, days) ?? null) : null;
}

interface Network {
  channel: SocialChannel;
  configured: boolean;
  accounts: readonly Account[];
  days: Days;
}

/** Why no account of a network gives a figure, or null when one does. */
function networkGap({ configured, accounts, days }: Network, scopes: readonly string[] | undefined): MetricGap | null {
  if (!scopes) return 'NOT_SUPPORTED';
  if (accounts.length === 0) return configured ? 'NO_ACCOUNT' : 'NOT_CONFIGURED';
  const gaps = accounts.map((account) => gapOf(account, scopes, days));
  return gaps.includes(null) ? null : foremost(gaps);
}

const availability = (network: Network, needs: Needs, metrics: readonly SocialMetric[]) =>
  metrics.map((metric) => {
    const gap = networkGap(network, needs[metric]);
    return { metric: metric.toUpperCase(), available: gap === null, gap, why: gap ? whyMissing(network.channel, gap) : '' };
  });

type Availability = ReturnType<typeof availability>;

/** What to put right, each thing once: what the figures lack, and the accounts that have to be connected again. */
function missingFrom({ channel, accounts }: Network, figures: Availability) {
  const gaps = new Set(figures.flatMap(({ gap }) => (gap && gap !== 'NOT_SUPPORTED' ? [gap] : [])));
  const expired = accounts.filter((account) => account.status === 'EXPIRED');
  if (expired.length > 0) gaps.add('RECONNECT');
  return [...gaps].map((gap) => ({ gap, why: whyMissing(channel, gap), accounts: gap === 'RECONNECT' ? expired.map((account) => account.name) : [] }));
}

export async function socialCampaignNetworks() {
  const [readiness, accounts] = await Promise.all([
    providerReadiness(),
    SocialAccountModel.find().select('platform name status scopes').sort({ name: 1 }).lean<Account[]>(),
  ]);
  const days = await lastDays(accounts.map((account) => String(account._id)));
  return readiness.map(({ provider: channel, configured, category }) => {
    const own = accounts.filter((account) => account.platform === channel);
    const network: Network = { channel, configured, accounts: own, days };
    const figures = availability(network, INSIGHTS[channel].post, SOCIAL_METRICS);
    return {
      channel,
      can_publish: Boolean(PUBLISHERS[channel]),
      configured,
      category,
      accounts: own.filter((account) => account.status !== 'EXPIRED').length,
      expired: own.filter((account) => account.status === 'EXPIRED').length,
      figures,
      account_figures: availability(network, INSIGHTS[channel].account, ACCOUNT_METRICS),
      missing: missingFrom(network, figures),
    };
  });
}
