import { Text, XStack, YStack } from 'tamagui';
import { LIVE_DESK_REFRESH_MS, liveDeskPaidMethods, venueSalesTrend } from '@duncit/utils';

import { DEFAULT_PERIOD } from '@/components/dashboard-period/dashboardPeriod';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';

import { useInsightWindow, useSales, type SalesReport } from '../insights/useInsights';
import { useLiveRefresh } from '../orders/useOrdersBoard';
import { money } from '../pos/money';
import { DeskCard } from './DeskCard';
import { keepingLast } from './deskState';

/** How much came in by UPI, cash and card, each with a bar of its share. */
function Methods({ sales, currency }: Readonly<{ sales: SalesReport; currency: string }>) {
  const { t } = useTranslation();
  const paid = liveDeskPaidMethods(sales);
  if (paid.length === 0) {
    return (
      <Text testID="live-desk-sales-none" fontSize={14} color="$muted">
        {t('venueSmartWebFloor.liveDesk.sales.none')}
      </Text>
    );
  }
  return (
    <YStack gap={12}>
      {paid.map((row) => (
        <YStack key={row.method} testID={`live-desk-sales-${row.method}`} gap={6}>
          <XStack justifyContent="space-between" gap={12}>
            <Text flexShrink={1} fontSize={14} color="$color">
              {t(`venueSmartPos.method.${row.method}`)}
            </Text>
            <Text fontSize={14} fontWeight="700" color="$color">
              {money(row.paise, currency)}
            </Text>
          </XStack>
          <YStack aria-hidden height={8} borderRadius={999} backgroundColor="$soft">
            <YStack
              height={8}
              borderRadius={999}
              backgroundColor="$primary"
              width={`${row.percent}%`}
            />
          </YStack>
        </YStack>
      ))}
    </YStack>
  );
}

/** Today's sales, how they moved against yesterday, and how guests paid. */
export function SalesTodayPart({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const { window, timeZone } = useInsightWindow(DEFAULT_PERIOD);
  const sales = useSales(venueId, window, timeZone, true);
  useLiveRefresh(sales.retry, LIVE_DESK_REFRESH_MS);
  const report = sales.data;
  return (
    <DeskCard
      title={t('venueSmartWebFloor.liveDesk.sales.title')}
      testID="live-desk-sales"
      state={keepingLast(sales)}
      aside={
        report ? (
          <Text testID="live-desk-sales-total" fontSize={20} fontWeight="800" color="$color">
            {money(report.total_paise, currency)}
          </Text>
        ) : null
      }
    >
      {report ? (
        <YStack gap={12}>
          <Text testID="live-desk-sales-trend" fontSize={14} color="$muted">
            {venueSalesTrend(t, report.vs_previous_pct, 'yesterday')}
          </Text>
          <Methods sales={report} currency={currency} />
        </YStack>
      ) : null}
    </DeskCard>
  );
}
