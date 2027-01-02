import { XStack } from 'tamagui';
import { STUDIO_PENDING_VALUE, formatMoney } from '@duncit/utils';
import { spacing } from '@duncit/auth-tokens';

import { useEcommDashboard } from '@/hooks/useStudioDashboards';
import { useProductVisibility } from '@/hooks/useProductVisibility';
import { useStudioCopy } from '@/studio/i18n/useStudioCopy';

import { HighlightsSection, type HighlightsProps } from './HighlightsSection';
import { InsightTile } from './InsightTile';

/**
 * The brand's sales over the period (orders, items, what shoppers paid) and
 * its catalogue now. Nothing is shown while products are switched off in
 * Admin, as in the Duncit app's Brand Studio.
 */
export function BrandHighlights({ earnings }: Readonly<HighlightsProps>) {
  const { t } = useStudioCopy();
  const { visible } = useProductVisibility();
  const { products } = useEcommDashboard(visible);
  if (!visible) return null;
  const inStock = products.filter((product) => product.available_count > 0).length;
  const gross = earnings
    ? formatMoney(earnings.gross ?? 0, { symbol: earnings.currency, compact: true })
    : STUDIO_PENDING_VALUE;
  return (
    <HighlightsSection>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="brand-orders"
          label={t('studioApp.dashboard.brand.orders')}
          value={earnings?.orders ?? STUDIO_PENDING_VALUE}
          hint={t('studioApp.dashboard.brand.ordersHint')}
        />
        <InsightTile
          testID="brand-items"
          label={t('studioApp.dashboard.brand.items')}
          value={earnings?.items ?? STUDIO_PENDING_VALUE}
          hint={t('studioApp.dashboard.brand.itemsHint')}
        />
      </XStack>
      <XStack gap={spacing.cardGap}>
        <InsightTile
          testID="brand-gross"
          label={t('studioApp.dashboard.brand.gross')}
          value={gross}
          hint={t('studioApp.dashboard.brand.grossHint')}
        />
        <InsightTile
          testID="brand-stock"
          label={t('studioApp.dashboard.brand.stock')}
          value={`${inStock}/${products.length}`}
          hint={t('studioApp.dashboard.brand.stockHint')}
        />
      </XStack>
    </HighlightsSection>
  );
}
