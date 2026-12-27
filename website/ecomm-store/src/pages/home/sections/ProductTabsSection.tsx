import { useState } from 'react';
import { ToggleButton, ToggleButtonGroup } from '@mui/material';

import { ProductSlider } from '../../../components/ProductSlider';
import { paths } from '../../../lib/paths';
import { useStoreT } from '../../../i18n';
import { STORE_TOKENS as T } from '../../../theme/tokens';
import type { SectionProps } from './types';

type Tab = SectionProps['section']['tabs'][number];

const LABELS: Record<Tab['source'], string> = {
  NEWEST: 'ecommStore.home.newArrivals',
  BESTSELLING: 'ecommStore.home.bestSellers',
};

const TAB_SX = {
  border: 0,
  borderRadius: `${T.radius.pill}px !important`,
  minHeight: 44,
  px: { xs: '18px', md: '24px' },
  color: T.ink,
  fontSize: '1rem',
  fontWeight: 500,
  textTransform: 'none',
  '&.Mui-selected, &.Mui-selected:hover': { bgcolor: T.navBar, color: T.onBrand },
} as const;

/** PRODUCT_TABS, "Trending products": new arrivals and bestsellers in one place, a tab each. */
export function ProductTabsSection({ section }: Readonly<SectionProps>) {
  const { t } = useStoreT();
  const [picked, setPicked] = useState<Tab['source'] | null>(null);
  const tab = section.tabs.find((candidate) => candidate.source === picked) ?? section.tabs[0];
  if (!tab) return null;
  const title = section.title || t('ecommStore.home.trending');
  const tabs = (
    <ToggleButtonGroup
      exclusive
      value={tab.source}
      aria-label={title}
      onChange={(_event, next: Tab['source'] | null) => {
        if (next) setPicked(next);
      }}
      sx={{ bgcolor: T.brandTint, borderRadius: T.radius.pill, p: '4px', gap: '4px', mb: { xs: '20px', md: '28px' } }}
    >
      {section.tabs.map(({ source }) => (
        <ToggleButton key={source} value={source} sx={TAB_SX}>
          {t(LABELS[source])}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
  return <ProductSlider key={tab.source} title={title} subtitle={section.subtitle} viewAll={`${paths.shop}?sort=${tab.source}`} tabs={tabs} products={tab.products} />;
}
