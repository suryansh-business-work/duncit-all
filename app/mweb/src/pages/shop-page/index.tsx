import { useEffect, useMemo, useState, type HTMLAttributes, type ReactNode } from 'react';
import { skipToken, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Box, CircularProgress, Stack } from '@mui/material';
import SearchOffRoundedIcon from '@mui/icons-material/SearchOffRounded';
import { DuncitButton } from '@duncit/buttons';
import { spacing } from '@duncit/auth-tokens';
import { logs } from '@duncit/logs';
import { canOrderProduct } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useSearchCategories } from '../search-page/useSearchDiscovery';
import { usePricing } from '../../hooks/usePricing';
import EmptyState from '../../components/EmptyState';
import PodShopSlider from './PodShopSlider';
import ShopProductCard from './ShopProductCard';
import ShopHeader from './ShopHeader';
import ShopSearch from './ShopSearch';
import ShopCategorySlider from './ShopCategorySlider';
import ShopToolsRow from './ShopToolsRow';
import ShopSortSheet from './ShopSortSheet';
import ShopFilterScreen from './ShopFilterScreen';
import AppliedFilterChips from './AppliedFilterChips';
import { withAll } from './shopFilterOptions';
import { useQuickAddToCart } from './useQuickAddToCart';
import { useDeliveryAddress } from '../../hooks/useDeliveryAddress';
import { useShopOrdering } from '../../hooks/useShopOrdering';
import { useShopFilters } from './useShopFilters';
import { SHOP_PRODUCTS, type ShopProduct } from './queries';
import { SHOP_STICKY_TOP_SX, SHOP_STICKY_TOOLS_SX } from './shopSx';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface Props {
  /** The Pod Shop | Pod Rent switch, shown while browsing. */
  tabs?: ReactNode;
  /** What makes the catalogue that switch's tab panel. */
  panelProps?: HTMLAttributes<HTMLElement>;
}

/** Pod Shop — the platform-wide browse catalogue of approved, pod-available
 * products: search, the promo hero, the category slider, then sort and filter
 * over the product grid. Typing a search drops the tabs, hero and slider so the
 * results start at the top. Native twin: screens/ShopScreen. */
export default function ShopPage({ tabs, panelProps }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { format: priceFormat } = usePricing();
  // The "Deliver to" pincode hides brands that do not deliver there; wait for
  // it so the list is not fetched twice on open.
  const delivery = useDeliveryAddress();
  const {
    data,
    loading: productsLoading,
    error,
    refetch,
  } = useQuery<{ availablePodProducts: ShopProduct[] }>(
    SHOP_PRODUCTS,
    delivery.loading
      ? skipToken
      : {
          variables: delivery.selected?.pincode ? { deliveryPincode: delivery.selected.pincode } : {},
          fetchPolicy: 'cache-and-network',
        },
  );
  const loading = productsLoading || delivery.loading;
  const { all, matchesCategory } = useSearchCategories();
  const { addingId, lineOf, setQuantity } = useQuickAddToCart();
  const ordering = useShopOrdering();
  const products = useMemo<ShopProduct[]>(() => data?.availablePodProducts ?? [], [data]);
  const filters = useShopFilters(all, products, matchesCategory);
  const [sheet, setSheet] = useState<'sort' | 'filter' | null>(null);
  const closeSheet = () => setSheet(null);
  const searching = filters.query.trim() !== '';
  // A super category alone is marked on the slider already; anything narrower gets its chip.
  // (`activeCount` counts the whole category cascade as one, so it cannot tell them apart.)
  const chipped = filters.categoryId !== '' || filters.activeCount > (filters.superId ? 1 : 0);
  useEffect(() => {
    if (error) logs.mWeb.error('ShopPage', 'loadProducts', { error });
  }, [error]);

  let body: ReactNode;
  if (loading && !data) {
    body = (
      <Stack data-testid="shop-loading" sx={{ alignItems: 'center', p: 6 }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} />
      </Stack>
    );
  } else if (error) {
    body = (
      <Alert
        data-testid="shop-error"
        severity="error"
        sx={{ m: `${spacing.screen}px` }}
        action={
          <DuncitButton data-testid="shop-error-retry" color="inherit" size="small" onClick={() => refetch()}>
            {t('mweb.shop.retry')}
          </DuncitButton>
        }
      >
        {t('mweb.shop.loadError')}
      </Alert>
    );
  } else if (filters.visible.length === 0) {
    body = <EmptyState testId="shop-empty" icon={<SearchOffRoundedIcon />} title={t('mweb.shop.emptyState')} />;
  } else {
    body = (
      <Box
        data-testid="shop-product-grid"
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' },
          columnGap: 1,
          rowGap: 2.5,
          px: 1.5,
          pb: 4,
          ...RISE_CHILDREN_SX,
        }}
      >
        {filters.visible.map((product) => {
          const line = lineOf(product.id);
          return (
            <ShopProductCard
              key={product.id}
              product={product}
              priceFormat={priceFormat}
              quantity={line?.quantity ?? 0}
              max={line?.max_quantity ?? product.pod_available_count}
              busy={addingId === product.id}
              comingSoon={!canOrderProduct(ordering, product.id)}
              onOpen={(id) => navigate(`/product/${id}`)}
              onQuantity={setQuantity}
            />
          );
        })}
      </Box>
    );
  }

  return (
    <Box data-testid="shop-page" sx={{ bgcolor: 'background.paper', minHeight: '100%' }}>
      <Box sx={SHOP_STICKY_TOP_SX}>
        <ShopHeader />
        <ShopSearch query={filters.query} onChange={filters.setQuery} />
      </Box>
      {!searching && tabs}
      <Box {...panelProps}>
        {!searching && <PodShopSlider />}
        <Box sx={SHOP_STICKY_TOOLS_SX}>
          {!searching && filters.superOptions.length > 0 && (
            <ShopCategorySlider
              label={t('mweb.common.category')}
              options={withAll(filters.superOptions, t('mweb.common.all'))}
              value={filters.superId}
              onSelect={filters.selectSuper}
            />
          )}
          <ShopToolsRow
            count={filters.visible.length}
            searching={searching}
            sort={filters.sort}
            filterCount={filters.activeCount}
            onSort={() => setSheet('sort')}
            onFilter={() => setSheet('filter')}
          />
          {(searching || chipped) && <AppliedFilterChips filters={filters} />}
        </Box>
        {!ordering.open && (
          <Alert data-testid="shop-soon-banner" severity="info" sx={{ mx: `${spacing.screen}px`, mb: 2 }}>
            <strong>{t('mweb.shop.comingSoon')}.</strong> {t('mweb.shop.comingSoonNote')}
          </Alert>
        )}
        {body}
      </Box>
      <ShopSortSheet open={sheet === 'sort'} sort={filters.sort} onPick={filters.setSort} onClose={closeSheet} />
      <ShopFilterScreen open={sheet === 'filter'} filters={filters} onClose={closeSheet} />
    </Box>
  );
}
