import { useQuery } from '@apollo/client/react';
import {
  Avatar, Box, Chip, Divider, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { formatINR } from '@duncit/utils';
import {
  MY_BRAND_WAREHOUSES,
  type BrandWarehouse,
} from '../../brand/brand-settings/warehouse.queries';
import { listingDeliveryLabel, variantParcelLine, variantValuesKey } from '@duncit/forms/schemas';
import type { ProductListingValues, ProductVariantValues } from './list-products.types';
import { useTranslation } from '@duncit/app-settings';

/** One row of the per-variant summary table. Hoisted to module scope (S6478). */
function VariantRow({ variant, product }: Readonly<{ variant: ProductVariantValues; product: ProductListingValues }>) {
  const { t } = useTranslation();
  return (
    <TableRow>
      <TableCell>
        <Stack direction="row" spacing={1} sx={{
          alignItems: "center"
        }}>
          <Avatar src={variant.image_urls[0]} alt="" variant="rounded" sx={{ width: 36, height: 36 }} />
          <Typography variant="body2" sx={{
            fontWeight: 700
          }}>
            {variant.option_label || t('partners.listProductsPage.defaultVariant')}
          </Typography>
        </Stack>
      </TableCell>
      <TableCell>{formatINR(Number(variant.unit_cost) || 0)}</TableCell>
      <TableCell>{Number(variant.inventory_count) || 0}</TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>{variantParcelLine(t, product, variant)}</TableCell>
    </TableRow>
  );
}

interface Props {
  values: ProductListingValues;
  brandId: string;
  /** The app layout: a card led by a large product image. */
  phone?: boolean;
}

/** Final review step: everything the listing will submit, at a glance. */
export default function ListProductsPreview({ values, brandId, phone }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data } = useQuery<any>(MY_BRAND_WAREHOUSES, {
    variables: { brand_doc_id: brandId },
    skip: !brandId,
  });
  const warehouse: BrandWarehouse | null =
    data?.myBrandPickupLocations?.find((item: BrandWarehouse) => item.id === values.pickup_location_id) ?? null;
  const totalStock = values.variants.reduce(
    (sum, variant) => sum + (Number(variant.inventory_count) || 0),
    0,
  );
  const method = listingDeliveryLabel(t, values.delivery_target);
  const freeDeliveryLabel =
    values.free_delivery_above === ''
      ? t('partners.listProductsPage.noFreeDelivery')
      : t('partners.listProductsPage.freeDeliveryFrom', { vars: { amount: formatINR(Number(values.free_delivery_above)) } });

  const hero = values.variants.find((variant) => variant.image_urls[0])?.image_urls[0];

  return (
    <Stack spacing={2} sx={phone ? { bgcolor: 'background.paper', borderRadius: 3, p: 2 } : undefined}>
      {phone && hero && (
        <Box component="img" src={hero} alt="" data-testid="preview-hero" sx={{ width: '100%', height: 200, objectFit: 'cover', borderRadius: `${radii.xs}px` }} />
      )}
      <Box>
        <Typography variant="h6" component="h2" sx={{
          fontWeight: 950
        }}>
          {values.product_name || t('partners.listProductsPage.productPreview')}
        </Typography>
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          sx={{
            flexWrap: "wrap",
            mt: 1
          }}>
          {values.categories.map((category) => (
            <Chip
              key={`${category.super_id}-${category.category_id}-${category.sub_id}`}
              size="small"
              variant="outlined"
              label={[category.super_name, category.category_name, category.sub_name].filter(Boolean).join(' › ') || t('partners.listProductsPage.category')}
            />
          ))}
        </Stack>
      </Box>
      <Divider />
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t('partners.listProductsPage.variant')}</TableCell>
              <TableCell>{t('partners.common.price')}</TableCell>
              <TableCell>{t('partners.listProductsPage.stock')}</TableCell>
              <TableCell>{t('partners.listProductsPage.sizeAndWeight')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {values.variants.map((variant) => (
              <VariantRow key={variantValuesKey(variant)} variant={variant} product={values} />
            ))}
          </TableBody>
        </Table>
      </Box>
      <Divider />
      <Stack spacing={0.5}>
        <Typography variant="body2">
          {t('partners.listProductsPage.commissionLine', { vars: { percent: values.commission_pct } })} ·{' '}
          {t('partners.listProductsPage.totalStockLine', { vars: { count: totalStock } })}
        </Typography>
        <Typography variant="body2" data-testid="preview-tax-percent">
          {t('partners.listProductsPage.taxPercentValue', { vars: { percent: values.tax_percent } })}
        </Typography>
        <Typography variant="body2">
          {warehouse
            ? t('partners.listProductsPage.deliveryFromLine', { vars: { method, address: warehouse.nickname, city: warehouse.city } })
            : t('partners.listProductsPage.deliveryLine', { vars: { method } })}
        </Typography>
        <Typography variant="body2" color={values.free_delivery_above === '' ? 'text.secondary' : 'success.main'}>
          {freeDeliveryLabel}
        </Typography>
      </Stack>
    </Stack>
  );
}
