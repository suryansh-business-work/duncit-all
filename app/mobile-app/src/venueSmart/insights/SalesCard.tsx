import { Text, XStack, YStack } from 'tamagui';
import { venueAverageOrder, venueSalesTrend } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../devices/LoadStates';
import type { VenueSmartLoad } from '../devices/useVenueSmartLoad';
import { money } from '../pos/money';
import { Figure } from './Figure';
import type { SalesReport } from './useInsights';

interface Props {
  /** What came before: yesterday for today, else the same number of days before. */
  against: 'yesterday' | 'before';
}

function SalesFigures({ sales, against }: Readonly<Props & { sales: SalesReport }>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const inRupees = (paise: number) => money(paise, currency);
  return (
    <YStack gap={8}>
      <XStack gap={8} flexWrap="wrap">
        <Figure
          plain
          centered
          testID="venue-smart-sales-total"
          label={t('venueSmartCameras.insights.sales.total')}
          value={inRupees(sales.total_paise)}
        />
        <Figure
          plain
          centered
          testID="venue-smart-sales-orders"
          label={t('venueSmartCameras.insights.sales.paidOrders')}
          value={sales.paid_orders}
        />
        <Figure
          plain
          centered
          testID="venue-smart-sales-average"
          label={t('venueSmartCameras.insights.sales.average')}
          value={venueAverageOrder(t, sales, inRupees)}
        />
      </XStack>
      <Text testID="venue-smart-sales-trend" fontSize={14} color="$muted">
        {venueSalesTrend(t, sales.vs_previous_pct, against)}
      </Text>
    </YStack>
  );
}

/** What the venue sold over the period: sales, paid orders, the average order and how that moved. */
export function SalesCard({
  state,
  against,
}: Readonly<Props & { state: VenueSmartLoad<SalesReport> }>) {
  const { t } = useTranslation();
  return (
    <SurfaceCard testID="venue-smart-sales" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmartCameras.insights.sales.title')}
      </Text>
      <LoadStates state={state} testID="venue-smart-sales">
        {state.data ? <SalesFigures sales={state.data} against={against} /> : null}
      </LoadStates>
    </SurfaceCard>
  );
}
