import { useState } from 'react';
import { Box, Stack, TextField, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { StatusChip, type StatusColorMap } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { listingState, listingStateLabel } from '@duncit/forms/schemas';
import type { ProductListingRow } from './queries';

const LISTING_STATE_COLORS: StatusColorMap = { APPROVED: 'success', DENIED: 'error', PENDING: 'warning', PAUSED: 'warning' };

/** The listing's picture, name, and how many images it carries. */
export function ListingProduct({ product }: Readonly<{ product: ProductListingRow }>) {
  const { t } = useTranslation();
  return (
  <Stack direction="row" spacing={1.25} sx={{
    alignItems: "center"
  }}>
    <Box
      component="img"
      src={product.image_url || product.images?.[0]}
      alt={product.product_name}
      sx={{ width: 32, height: 32, borderRadius: `${radii.xs}px`, objectFit: 'cover', bgcolor: 'action.hover' }}
    />
    <Box sx={{ minWidth: 0, lineHeight: 1.2 }}>
      <Typography variant="body2" noWrap component="div" sx={{
        fontWeight: 900
      }}>
        {product.product_name}
      </Typography>
      <Typography variant="caption" noWrap component="div" sx={{
        color: "text.secondary"
      }}>
        {t('partners.listProductsPage.imagesAndSize', {
          vars: { count: product.images?.length || 0, size: product.size_label || t('partners.listProductsPage.noSize') },
        })}
      </Typography>
    </Box>
  </Stack>
  );
}

/** Where the listing stands. A paused one never reads as approved: it is off the shop. */
export function ListingStatus({ product }: Readonly<{ product: ProductListingRow }>) {
  const { t } = useTranslation();
  const state = listingState(product);
  return <StatusChip status={state} colorMap={LISTING_STATE_COLORS} label={listingStateLabel(t, state)} />;
}

interface QuantityCellProps {
  product: ProductListingRow;
  disabled: boolean;
  onSave: (product: ProductListingRow, quantity: number) => void;
}

/** Inline quantity editor — each cell owns its draft, seeded from the row. */
export function QuantityCell({ product, disabled, onSave }: Readonly<QuantityCellProps>) {
  const { t } = useTranslation();
  const [value, setValue] = useState(String(product.inventory_count ?? 0));
  return (
    <Stack
      direction="row"
      spacing={1}
      component="span"
      data-row-click="ignore"
      sx={{ alignItems: 'center' }}
    >
      <TextField
        size="small"
        type="number"
        value={value}
        disabled={disabled}
        onChange={(event) => setValue(event.target.value)}
        sx={{ width: 92 }}
        // The column header is not the input's label inside a grid cell (1.3.1).
        slotProps={{
          htmlInput: { min: 0, 'aria-label': t('partners.listProductsPage.quantity') }
        }}
      />
      <DuncitButton size="small" disabled={disabled} onClick={() => onSave(product, Number(value || 0))}>
        {t('partners.listProductsPage.updateQuantity')}
      </DuncitButton>
    </Stack>
  );
}
