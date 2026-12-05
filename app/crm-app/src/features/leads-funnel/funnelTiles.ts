import { crmFunnelPercent } from '@duncit/utils';

import type { Translate } from '@/i18n/fallback';
import type { CrmAppLeadFunnelQuery } from '@/generated/graphql/graphql';

export type FunnelData = CrmAppLeadFunnelQuery['crmLeadFunnel'];
export type FunnelTotals = FunnelData['totals'];
export type FunnelStep = FunnelData['stages'][number];

export interface FunnelTile {
  key: string;
  label: string;
  value: string;
  hint?: string;
}

/** A 0..1 rate as "42%", or the "not enough data" words when nothing could be divided. */
export const percentText = (t: Translate, rate: number | null | undefined): string => {
  const value = crmFunnelPercent(rate);
  return value === null
    ? t('crmFunnel.common.noValue')
    : t('crmFunnel.common.percent', { vars: { value } });
};

/** A number of days, rounded to whole days, or "not enough data". */
export const daysText = (t: Translate, days: number | null | undefined): string => {
  if (days === null || days === undefined) return t('crmFunnel.common.noValue');
  const count = Math.round(days);
  return t('crmFunnel.common.days', { count, vars: { count } });
};

/** One decimal at most: expected wins are a sum of chances, not a head count. */
const oneDecimal = (value: number) => String(Math.round(value * 10) / 10);

/** The funnel's KPI tiles, in the portal's order, each rate and estimate with its explanation. */
export function funnelTiles(t: Translate, totals: FunnelTotals): FunnelTile[] {
  // Literal keys, so the localization gate sees every one.
  return [
    { key: 'leads', label: t('crmFunnel.funnel.tiles.leads'), value: String(totals.leads) },
    { key: 'open', label: t('crmFunnel.funnel.tiles.open'), value: String(totals.open) },
    { key: 'won', label: t('crmFunnel.funnel.tiles.won'), value: String(totals.won) },
    { key: 'lost', label: t('crmFunnel.funnel.tiles.lost'), value: String(totals.lost) },
    {
      key: 'winRate',
      label: t('crmFunnel.funnel.tiles.winRate'),
      value: percentText(t, totals.win_rate),
      hint: t('crmFunnel.funnel.tileHints.winRate'),
    },
    {
      key: 'conversion',
      label: t('crmFunnel.funnel.tiles.conversion'),
      value: percentText(t, totals.conversion_rate),
      hint: t('crmFunnel.funnel.tileHints.conversion'),
    },
    {
      key: 'expectedWins',
      label: t('crmFunnel.funnel.tiles.expectedWins'),
      value: oneDecimal(totals.expected_wins),
      hint: t('crmFunnel.funnel.tileHints.expectedWins'),
    },
    {
      key: 'avgDaysToWin',
      label: t('crmFunnel.funnel.tiles.avgDaysToWin'),
      value: daysText(t, totals.avg_days_to_win),
      hint: t('crmFunnel.funnel.tileHints.avgDaysToWin'),
    },
    {
      key: 'stale',
      label: t('crmFunnel.funnel.tiles.stale'),
      value: String(totals.stale),
      hint: t('crmFunnel.funnel.tileHints.stale'),
    },
  ];
}

/**
 * How many of each type's newest leads one funnel reads — what a truncated
 * type was cut to, so the banner can name it without the app knowing the cap.
 */
export const truncatedAt = (data: Pick<FunnelData, 'by_type'>): number =>
  Math.max(0, ...data.by_type.filter((type) => type.truncated).map((type) => type.leads));
