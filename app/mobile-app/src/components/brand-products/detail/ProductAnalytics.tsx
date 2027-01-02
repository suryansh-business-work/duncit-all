import { useCallback, useState } from 'react';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, XStack, YStack } from 'tamagui';
import { formatMoney } from '@duncit/utils';

import { DeskBody } from '@/components/brand-studio/DeskBody';
import { SurfaceCard } from '@/components/SurfaceCard';
import { BrandProductAnalyticsDocument } from '@/graphql/brand-products';
import { useReloadableQuery } from '@/hooks/useReloadableQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

type Analytics = ResultOf<typeof BrandProductAnalyticsDocument>['myProductAnalytics'];

function Metric({ label, value }: Readonly<{ label: string; value: string | number }>) {
  return (
    <YStack width="47%" gap={2} padding={12} borderRadius={14} backgroundColor="$soft">
      <Text fontSize={18} fontWeight="800" color="$color">
        {value}
      </Text>
      <Text fontSize={12} color="$muted">
        {label}
      </Text>
    </YStack>
  );
}

/** The numbers once they are in: totals, then by variant, then where it sold. */
function Numbers({ data }: Readonly<{ data: Analytics }>) {
  const { t } = useTranslation();
  const money = (amount: number) => formatMoney(amount, { symbol: data.currency_symbol });
  return (
    <YStack gap={12}>
      <XStack gap={8} flexWrap="wrap">
        <Metric label={t('partners.listProductsPage.productViews')} value={data.total_views} />
        <Metric label={t('partners.listProductsPage.totalClicks')} value={data.total_clicks} />
        <Metric label={t('shell.nav.orders')} value={data.orders} />
        <Metric label={t('partners.listProductsPage.unitsSold')} value={data.units_sold} />
        <Metric
          label={t('partners.listProductsPage.grossRevenue')}
          value={money(data.gross_revenue)}
        />
        <Metric
          label={t('partners.listProductsPage.totalEarning')}
          value={money(data.total_earning)}
        />
        <Metric label={t('partners.listProductsPage.podsListedIn')} value={data.linked_pods} />
      </XStack>
      {data.variants.length > 0 ? (
        <YStack gap={8}>
          <Text role="heading" fontSize={14} fontWeight="700" color="$color">
            {t('partners.listProductsPage.byVariant')}
          </Text>
          {data.variants.map((variant) => (
            <YStack key={variant.variant_id || variant.variant_label} gap={2}>
              <Text fontSize={13} fontWeight="600" color="$color">
                {variant.variant_label}
              </Text>
              <Text fontSize={12} color="$muted">
                {[
                  [t('partners.listProductsPage.sold'), variant.units_sold],
                  [t('shell.nav.orders'), variant.orders],
                  [t('partners.listProductsPage.clicks'), variant.clicks],
                  [t('partners.listProductsPage.views'), variant.views],
                ]
                  .map(([label, value]) => `${label}: ${value}`)
                  .join(' · ')}
              </Text>
            </YStack>
          ))}
        </YStack>
      ) : null}
      {data.locations.length > 0 ? (
        <YStack gap={4}>
          <Text role="heading" fontSize={14} fontWeight="700" color="$color">
            {t('partners.listProductsPage.purchaseLocations')}
          </Text>
          {data.locations.map(({ location, units_sold: count }) => (
            <Text key={location} fontSize={13} color="$color">
              {t('partners.listProductsPage.locationSold', { vars: { location, count } })}
            </Text>
          ))}
        </YStack>
      ) : null}
    </YStack>
  );
}

/** How one listing is doing: views, clicks, orders and earnings. Web twin: ProductAnalyticsPanel. */
export function ProductAnalytics({
  productId,
  inSheet,
}: Readonly<{ productId: string; inSheet?: boolean }>) {
  const { t } = useTranslation();
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const answer = await graphqlRequest(
      BrandProductAnalyticsDocument,
      { id: productId },
      { auth: true },
    );
    setData(answer.myProductAnalytics);
    setError(null);
  }, [productId]);
  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (err) => setError(toErrorMessage(err, t('mweb.brandOrders.loadFailed'))),
  });
  const title = t('partners.listProductsPage.analytics');
  return (
    <SurfaceCard gap={12} testID="product-analytics">
      {inSheet ? null : (
        <Text role="heading" fontSize={18} fontWeight="700" color="$color">
          {title}
        </Text>
      )}
      <DeskBody
        isLoading={isLoading}
        error={error}
        isEmpty={!data}
        emptyTitle={title}
        emptyIcon="bar-chart"
        onRetry={() => fireAndForget(refetch())}
        testID="product-analytics-body"
      >
        {data ? <Numbers data={data} /> : null}
      </DeskBody>
    </SurfaceCard>
  );
}
