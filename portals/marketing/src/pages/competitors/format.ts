import { useMemo } from 'react';
import { EM_DASH } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import { isWebUrl } from '@duncit/forms/schemas';

/** "+2.4" or "-1": the sign says which way it went. */
const signed = (value: number, text: string): string => (value > 0 ? `+${text}` : text);

/** The number formats of the Competitors pages. Null is "not measured" wherever a score stands, and a dash in a table. */
export function useCompetitorFormat() {
  const { t, locale } = useTranslation();
  // Kept between renders: a table's columns are built from these, and new columns read the table again.
  return useMemo(() => {
    const decimal = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 1 });
    return {
      score: (value: number | null) => (value === null ? t('marketing.competitors.notMeasured') : decimal(value)),
      outOf: (value: number | null) => (value === null ? t('marketing.competitors.notMeasured') : t('marketing.competitors.outOf100', { vars: { score: decimal(value) } })),
      number: (value: number | null) => (value === null ? EM_DASH : decimal(value)),
      percent: (value: number | null) => (value === null ? EM_DASH : `${decimal(value)}%`),
      change: (value: number | null) => (value === null ? EM_DASH : `${signed(value, decimal(value))}%`),
      rank: (rank: number | null, of: number) => (rank === null ? EM_DASH : t('marketing.competitors.rankOf', { vars: { rank: String(rank), of: String(of) } })),
    };
  }, [t, locale]);
}

export type CompetitorFormat = ReturnType<typeof useCompetitorFormat>;

/** A link a page may open: only a web address, whatever was stored. */
export const webLink = (url: string): string | undefined => (isWebUrl(url) ? url : undefined);
