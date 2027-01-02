import { useMemo } from 'react';
import { Box } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '../../i18n/useTranslation';
import ShopPage from '.';
import ShopHeader from './ShopHeader';
import PodRentTab from './PodRentTab';
import { SHOP_STICKY_TOP_SX, SHOP_TABS_SX } from './shopSx';

type ShopTab = 'shop' | 'rent';

/** /shop: the Pod Shop catalogue and Pod Rent, one URL-selected switch over both. */
export default function ShopTabsPage() {
  const { t } = useTranslation();
  const items = useMemo<DuncitTabItem<ShopTab>[]>(
    () => [
      { value: 'shop', label: t('venueRentals.guest.shopTab'), testId: 'shop-tab-shop' },
      { value: 'rent', label: t('venueRentals.guest.rentTab'), testId: 'shop-tab-rent' },
    ],
    [t],
  );
  const tabs = useTabParam<ShopTab>({ items, fallback: 'shop' });
  const strip = <DuncitTabs {...tabs} idPrefix="shop" sx={SHOP_TABS_SX} />;
  if (tabs.value === 'shop') return <ShopPage tabs={strip} panelProps={tabPanelProps('shop', 'shop')} />;
  return (
    <Box data-testid="shop-rent-page" sx={{ bgcolor: 'background.paper', minHeight: '100%' }}>
      <Box sx={SHOP_STICKY_TOP_SX}>
        <ShopHeader />
      </Box>
      {strip}
      <Box {...tabPanelProps('shop', 'rent')} sx={{ px: `${spacing.screen}px`, py: 2 }}>
        <PodRentTab />
      </Box>
    </Box>
  );
}
