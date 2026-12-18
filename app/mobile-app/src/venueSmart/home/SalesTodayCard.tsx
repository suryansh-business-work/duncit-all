import { Text, XStack } from 'tamagui';
import { venueAverageOrder, venueSalesTrend } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useTranslation } from '@/hooks/useTranslation';

import { Figure } from '../insights/Figure';
import { money } from '../pos/money';
import type { TodaySales } from './useVenueSmartHome';

/** Sales today: the amount against yesterday, and how many orders were paid. */
export function SalesTodayCard({ sales }: Readonly<{ sales: TodaySales }>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const inRupees = (paise: number) => money(paise, currency);
  return (
    <SurfaceCard testID="venue-smart-home-sales" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmart.home.salesTitle')}
      </Text>
      <XStack gap={10} flexWrap="wrap">
        <Figure
          testID="venue-smart-home-sales-total"
          label={t('venueSmartCameras.insights.sales.total')}
          value={inRupees(sales.total_paise)}
          strong
        />
        <Figure
          testID="venue-smart-home-sales-orders"
          label={t('venueSmart.home.orders')}
          value={sales.paid_orders}
        />
        <Figure
          testID="venue-smart-home-sales-average"
          label={t('venueSmartCameras.insights.sales.average')}
          value={venueAverageOrder(t, sales, inRupees)}
        />
      </XStack>
      <Text testID="venue-smart-home-sales-trend" fontSize={14} color="$muted">
        {venueSalesTrend(t, sales.vs_previous_pct, 'yesterday')}
      </Text>
    </SurfaceCard>
  );
}
