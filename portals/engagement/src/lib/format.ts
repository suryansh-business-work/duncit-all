import { useMemo } from 'react';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { formatCount, formatMoney } from '@duncit/utils';

/**
 * How the console writes its numbers and dates: counts and rupees the Duncit
 * way, dates in the admin's format, and a missing date as "Never".
 */
export function useEngagementFormat() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useDateFormat();
  return useMemo(
    () => ({
      count: formatCount,
      money: (value: number) => formatMoney(value),
      date: (iso: string | null | undefined) => (iso ? formatDate(iso) : t('engagement.never')),
      dateTime: (iso: string | null | undefined) => (iso ? formatDateTime(iso) : t('engagement.never')),
    }),
    [t, formatDate, formatDateTime]
  );
}

export type EngagementFormat = ReturnType<typeof useEngagementFormat>;
