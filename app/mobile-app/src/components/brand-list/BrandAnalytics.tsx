import { Text, XStack, YStack } from 'tamagui';
import {
  BRAND_ANALYTICS_WINDOWS,
  brandAnalyticsTiles,
  brandTrendSummary,
  formatCount,
  formatINR,
  trendBarPercents,
} from '@duncit/utils';

import { ChoiceChip } from '@/components/brand-orders/ChoiceChip';
import { DeskBody } from '@/components/brand-studio/DeskBody';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useBrandAnalytics, type BrandAnalytics as Analytics } from '@/hooks/useBrandAnalytics';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';

const STRIP_HEIGHT = 120;

function Heading({ text }: Readonly<{ text: string }>) {
  return (
    <Text role="heading" fontSize={15} fontWeight="700" color="$color">
      {text}
    </Text>
  );
}

/** Orders per day as plain bars, each scaled to the busiest; one image, described in a sentence. */
function TrendBars({ analytics }: Readonly<{ analytics: Analytics }>) {
  const { t } = useTranslation();
  const percents = trendBarPercents(analytics.trend);
  return (
    <YStack gap={8}>
      <Heading text={t('shell.brandConsole.trendTitle')} />
      <XStack
        role="img"
        aria-label={brandTrendSummary(t, analytics)}
        height={STRIP_HEIGHT}
        alignItems="flex-end"
        gap={1}
        borderBottomWidth={1}
        borderColor="$borderColor"
        testID="brand-analytics-trend"
      >
        {analytics.trend.map(({ date }, index) => (
          <YStack
            key={date}
            flex={1}
            height={`${percents[index]}%`}
            backgroundColor="$primary"
            borderTopLeftRadius={4}
            borderTopRightRadius={4}
          />
        ))}
      </XStack>
    </YStack>
  );
}

function TopProducts({ analytics }: Readonly<{ analytics: Analytics }>) {
  const { t } = useTranslation();
  return (
    <YStack gap={10} testID="brand-analytics-top">
      <Heading text={t('shell.brandConsole.topTitle')} />
      {analytics.top_products.length === 0 ? (
        <Text fontSize={13} color="$muted">
          {t('shell.brandConsole.topEmpty')}
        </Text>
      ) : null}
      {analytics.top_products.map((product) => (
        <YStack key={product.product_id} gap={2}>
          <Text fontSize={14} fontWeight="600" color="$color">
            {product.name}
          </Text>
          <Text fontSize={12} color="$muted">
            {[
              [t('shell.brandConsole.colUnits'), formatCount(product.units_sold)],
              [t('shell.brandConsole.colGross'), formatINR(product.gross_revenue)],
              [t('shell.brandConsole.colNet'), formatINR(product.net_earnings)],
            ]
              .map(([label, value]) => `${label}: ${value}`)
              .join(' · ')}
          </Text>
        </YStack>
      ))}
    </YStack>
  );
}

/** A brand's sales over 7, 30 or 90 days. The server does every sum. RN twin of BrandAnalyticsPanel. */
export function BrandAnalytics({ brandId }: Readonly<{ brandId: string }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { days, setDays, analytics, error, isLoading, retry } = useBrandAnalytics(brandId);
  const title = t('shell.brandConsole.analyticsTitle');
  return (
    <SurfaceCard gap={16} testID="brand-analytics">
      <Heading text={title} />
      <XStack gap={8} flexWrap="wrap" role="group" aria-label={t('shell.brandConsole.windowLabel')}>
        {BRAND_ANALYTICS_WINDOWS.map((window) => (
          <ChoiceChip
            key={window}
            label={t('shell.brandConsole.windowDays', { vars: { days: window } })}
            active={days === window}
            testID={`brand-analytics-window-${window}`}
            onPress={() => setDays(window)}
          />
        ))}
      </XStack>
      {error && analytics ? (
        <Text role="alert" fontSize={13} color="$danger" testID="brand-analytics-stale">
          {error}
        </Text>
      ) : null}
      <DeskBody
        isLoading={isLoading}
        error={error}
        isEmpty={!analytics}
        emptyTitle={title}
        emptyIcon="bar-chart"
        onRetry={retry}
        testID="brand-analytics"
      >
        {analytics ? (
          <YStack gap={18}>
            <Text fontSize={13} color="$muted" testID="brand-analytics-since">
              {t('shell.brandConsole.analyticsSince', {
                vars: { date: formatDate(analytics.since) },
              })}
            </Text>
            {analytics.orders === 0 ? (
              <Text fontSize={13} color="$color" testID="brand-analytics-none">
                {t('shell.brandConsole.analyticsEmpty', { vars: { days: analytics.days } })}
              </Text>
            ) : null}
            <XStack gap={10} flexWrap="wrap">
              {brandAnalyticsTiles(t, analytics).map((tile) => (
                <YStack
                  key={tile.id}
                  width="47%"
                  gap={2}
                  padding={12}
                  borderRadius={14}
                  backgroundColor="$soft"
                  testID={`brand-analytics-tile-${tile.id}`}
                >
                  <Text fontSize={18} fontWeight="800" color="$color">
                    {tile.value}
                  </Text>
                  <Text fontSize={12} color="$muted">
                    {tile.label}
                  </Text>
                </YStack>
              ))}
            </XStack>
            <TrendBars analytics={analytics} />
            <TopProducts analytics={analytics} />
          </YStack>
        ) : null}
      </DeskBody>
    </SurfaceCard>
  );
}
