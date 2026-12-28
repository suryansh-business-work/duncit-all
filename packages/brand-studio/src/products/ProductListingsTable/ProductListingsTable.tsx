import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { isLowStock } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { DeletionStateChip } from '../../brand/deletion-request';
import { ListingStatus, QuantityCell } from '../ProductListingCells';
import ProductRowActions from '../ProductRowActions';
import type { ProductListingsProps } from '../listings.types';
import { MY_PRODUCT_LISTINGS_TABLE, type ProductListingRow } from '../queries';
import { useListingManager } from '../useListingManager';
import { buildListingColumns, getProductRowId } from './columns';

export default function ProductListingsTable({ brandId, canManageProducts, onEdit, onView, onSettings }: Readonly<ProductListingsProps>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const refetch = useCallback(() => refetchRef.current?.(), []);
  const { notice, quantityLocked, saveQuantity, deletionFor, actionsFor, run, dialogs } = useListingManager({
    brandId,
    canManageProducts,
    onEdit,
    onSettings,
    refetch,
  });

  const fetchRows = useApolloTableFetch<ProductListingRow>(
    client,
    MY_PRODUCT_LISTINGS_TABLE,
    'myProductListingsTable',
    { extraVariables: { brand_id: brandId } },
    [brandId],
  );

  const columns = useMemo<DuncitColumn<ProductListingRow>[]>(() => {
    const renderQuantity = (product: ProductListingRow) => (
      <QuantityCell product={product} disabled={quantityLocked} onSave={saveQuantity} />
    );
    const renderStatus = (product: ProductListingRow) => {
      const request = deletionFor(product);
      return (
        <Stack direction="row" spacing={0.5} component="span" sx={{ flexWrap: 'wrap' }}>
          <ListingStatus product={product} />
          {request && <DeletionStateChip request={request} />}
        </Stack>
      );
    };
    const renderActions = (product: ProductListingRow) => (
      <ProductRowActions actions={actionsFor(product)} onPick={(key) => run(product, key)} />
    );
    return buildListingColumns(t, renderQuantity, renderActions, renderStatus);
  }, [t, quantityLocked, saveQuantity, deletionFor, actionsFor, run]);

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 950 }}>
            {t('partners.listProductsPage.yourListedProducts')}
          </Typography>
          {notice && <Alert severity={notice.tone}>{notice.text}</Alert>}
          <DuncitTable<ProductListingRow>
            tableId="partners-app-product-listings"
            ariaLabel={t('partners.listProductsPage.yourListedProducts')}
            columns={columns}
            fetchRows={fetchRows}
            getRowId={getProductRowId}
            onRowClick={onView}
            getRowStyle={(product) => (isLowStock(product) ? { backgroundColor: alpha(theme.palette.warning.main, 0.1) } : undefined)}
            emptyText={t('partners.listProductsPage.noProductListingsYet')}
            defaultSort={{ field: 'updated_at', dir: 'desc' }}
            searchPlaceholder={t('partners.listProductsPage.searchListings')}
            refetchRef={refetchRef}
          />
        </Stack>
      </CardContent>
      {dialogs}
    </Card>
  );
}
