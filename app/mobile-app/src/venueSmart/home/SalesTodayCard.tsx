import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { venueAverageOrder, venueSalesTrend } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { usePublicFinance } from '@/hooks/usePublicFinance';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { Figure } from '../insights/Figure';
import { money } from '../pos/money';
import type { TodaySales } from './useVenueSmartHome';

/** Sales today: the amount against yesterday, and how many orders were paid. */
export function SalesTodayCard({ sales }: Readonly<{ sales: TodaySales }>) {
  const { t } = useTranslation();
  const { currency } = usePublicFinance();
  const { success } = useThemeColors();
  const inRupees = (paise: number) => money(paise, currency);
  // A good day against yesterday reads in green.
  const up = (sales.vs_previous_pct ?? 0) > 0;
  return (
    <SurfaceCard testID="venue-smart-home-sales" gap={12}>
      <Text role="heading" fontSize={16} fontWeight="700" color="$color">
        {t('venueSmart.home.salesTitle')}
      </Text>
      <YStack>
        <Figure
          testID="venue-smart-home-sales-total"
          label={t('venueSmartCameras.insights.sales.total')}
          value={inRupees(sales.total_paise)}
          plain
        />
      </YStack>
      <XStack gap={16} flexWrap="wrap">
        <Figure
          testID="venue-smart-home-sales-orders"
          label={t('venueSmart.home.orders')}
          value={sales.paid_orders}
          plain
          labelFirst
        />
        <Figure
          testID="venue-smart-home-sales-average"
          label={t('venueSmartCameras.insights.sales.average')}
          value={venueAverageOrder(t, sales, inRupees)}
          plain
          labelFirst
        />
      </XStack>
      <XStack alignItems="center" gap={spacing.sm}>
        {up ? <MaterialIcons name="trending-up" size={20} color={success} /> : null}
        <Text
          testID="venue-smart-home-sales-trend"
          flex={1}
          fontSize={14}
          fontWeight={up ? '700' : '400'}
          color={up ? '$success' : '$muted'}
        >
          {venueSalesTrend(t, sales.vs_previous_pct, 'yesterday')}
        </Text>
      </XStack>
    </SurfaceCard>
  );
}
