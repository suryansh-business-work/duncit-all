import { XStack } from 'tamagui';

import { StatTile } from '@/components/studio/StatTile';
import { useEcommDashboard } from '@/hooks/useStudioDashboards';
import { useProductVisibility } from '@/hooks/useProductVisibility';
import { useStudioCopy } from '@studio/i18n/useStudioCopy';

import { HighlightsSection } from './HighlightsSection';

/**
 * The brand's catalogue at a glance: products listed and how many are in
 * stock. Nothing is asked while products are switched off in Admin, as in the
 * Duncit app's Brand Studio.
 */
export function BrandHighlights() {
  const { t } = useStudioCopy();
  const { visible } = useProductVisibility();
  const { products } = useEcommDashboard(visible);
  if (!visible) return null;
  const inStock = products.filter((product) => product.available_count > 0).length;
  return (
    <HighlightsSection>
      <XStack gap={10}>
        <StatTile label={t('studioApp.dashboard.products')} value={products.length} size="lg" />
        <StatTile label={t('studioApp.dashboard.inStock')} value={inStock} size="lg" />
      </XStack>
    </HighlightsSection>
  );
}
