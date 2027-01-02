import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import {
  DeletionStateChip,
  ListingProduct,
  ListingStatus,
  MY_PRODUCT_LISTINGS_TABLE,
  ProductRowActions,
  QuantityCell,
  useListingManager,
  type ProductListingsProps,
} from '@duncit/brand-studio';
import { isLowStock } from '@duncit/forms/schemas';
import { BRAND_ORDERS_PAGE_SIZE, formatINR, parseApiError } from '@duncit/utils';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import DeskBody from '../brand-studio-shared/DeskBody';
import DeskNotice from '../brand-studio-shared/DeskNotice';
import DeskPager from '../brand-studio-shared/DeskPager';
import DeskSearch from '../brand-studio-shared/DeskSearch';
import { useDeskTable } from '../brand-studio-shared/useDeskTable';

/**
 * A brand's products as cards, for a phone. Every action is the shared
 * useListingManager's, so it does what the Partner app's grid does. Native
 * twin: components/brand-products/ProductListingCards.
 */
export default function ProductListingCards({ brandId, canManageProducts, onEdit, onView, onSettings }: Readonly<ProductListingsProps>) {
  const { t } = useTranslation();
  const desk = useDeskTable({
    document: MY_PRODUCT_LISTINGS_TABLE,
    pageOf: (data) => ({ ...data.myProductListingsTable, page_size: BRAND_ORDERS_PAGE_SIZE }),
    sortBy: 'updated_at',
    extra: { brand_id: brandId },
  });
  const manager = useListingManager({ brandId, canManageProducts, onEdit, onSettings, refetch: desk.retry, foldAdOptional: true });

  return (
    <Stack spacing={2} component="section" aria-label={t('partners.listProductsPage.yourListedProducts')} data-testid="product-listing-cards">
      <DeskSearch value={desk.search} onChange={desk.setSearch} label={t('partners.listProductsPage.searchListings')} testId="product-listing-search" />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('partners.listProductsPage.productsIntro')}</Typography>
      <DeskNotice notice={manager.notice} testId="product-listing-notice" />
      <DeskBody
        loading={desk.loading}
        error={desk.error ? parseApiError(desk.error, t('mweb.brandOrders.loadFailed')) : null}
        empty={desk.rows.length === 0}
        emptyTitle={t('partners.listProductsPage.noProductListingsYet')}
        emptyIcon={<Inventory2RoundedIcon />}
        onRetry={desk.retry}
        testId="product-listing"
      >
        <Stack component="ul" data-testid="product-listing-cards-list" spacing={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {desk.rows.map((product) => {
            const request = manager.deletionFor(product);
            return (
              <Box component="li" key={product.id} sx={SURFACE_SX} data-testid={`product-listing-${product.id}`}>
                <Stack spacing={1.25} sx={{ px: 2, py: 1.5 }}>
                  <Stack direction="row" sx={{ gap: 1, alignItems: 'flex-start' }}>
                    <ButtonBase
                      onClick={() => onView?.(product)}
                      sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', textAlign: 'left', borderRadius: 1 }}
                    >
                      <ListingProduct product={product} />
                    </ButtonBase>
                    <ProductRowActions actions={manager.actionsFor(product)} onPick={(key) => manager.run(product, key)} />
                  </Stack>
                  <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                    <ListingStatus product={product} />
                    {request && <DeletionStateChip request={request} />}
                    <Typography variant="body2" sx={{ fontWeight: 700, ml: 'auto' }}>{formatINR(Number(product.unit_cost ?? 0))}</Typography>
                  </Stack>
                  {/* Keyed by the saved count: a fresh answer replaces what was typed. */}
                  <QuantityCell key={product.inventory_count ?? 0} product={product} disabled={manager.quantityLocked} onSave={manager.saveQuantity} />
                  {isLowStock(product) && (
                    <Typography variant="caption" sx={{ color: 'warning.dark', fontWeight: 700 }}>{t('partners.listProductsPage.lowStock')}</Typography>
                  )}
                </Stack>
              </Box>
            );
          })}
        </Stack>
        <DeskPager page={desk.page} pages={desk.pages} onPage={desk.setPage} testId="product-listing-pager" />
      </DeskBody>
      {manager.dialogs}
    </Stack>
  );
}
