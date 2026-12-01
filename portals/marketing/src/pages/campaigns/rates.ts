import { useMemo } from 'react';
import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { formatMoney } from '@duncit/utils';
import { isSocialChannel } from './channels';
import type { CampaignRow } from './queries';

/** A part of a whole, 0 to 1; null when there is nothing to be a part of. */
export const rateOf = (part: number, whole: number): number | null => (whole > 0 ? part / whole : null);

/** How much something moved against the window before, 0 to 1 and signed; null when there was nothing before. */
export const changeOf = (now: number, before: number): number | null => (before > 0 ? (now - before) / before : null);

type Measured = Pick<CampaignRow, 'channel' | 'stats'>;

/** The share of the people it got to who opened it. A post has none: whoever saw it is whoever it got to. */
export const openRate = ({ channel, stats }: Measured): number | null => (isSocialChannel(channel) ? null : rateOf(stats.opened, stats.delivered));

/** The share of the people it got to who followed a link. */
export const clickRate = ({ channel, stats }: Measured): number | null => rateOf(stats.clicked, isSocialChannel(channel) ? stats.opened : stats.delivered);

/** The number formats every campaign page shows its figures in. */
export function useCampaignNumbers() {
  const { locale } = useTranslation();
  return useMemo(
    () => ({
      count: (value: number) => value.toLocaleString(locale),
      percent: (rate: number | null) => (rate === null ? EM_DASH : `${(rate * 100).toLocaleString(locale, { maximumFractionDigits: 1 })}%`),
      money: (value: number, symbol: string) => formatMoney(value, { symbol, decimals: 2 }),
    }),
    [locale],
  );
}

export type CampaignNumbers = ReturnType<typeof useCampaignNumbers>;
