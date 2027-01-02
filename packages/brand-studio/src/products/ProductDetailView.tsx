import { Box, Card, CardContent, Chip, Divider, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { listingDeliveryLabel, variantParcelLine } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import { ListingStatus } from './ProductListingCells';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

const categoryLabel = (category: any): string =>
  [category.super_category_name, category.category_name, category.sub_category_name]
    .filter(Boolean)
    .join(' › ') ||
  [category.super_category_id, category.category_id, category.sub_category_id].filter(Boolean).join(' › ');

function CategoryChips({ categories }: Readonly<{ categories: any[] }>) {
  const { t } = useTranslation();
  if (!categories?.length) return null;
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{
      flexWrap: "wrap"
    }}>
      {categories.map((category) => (
        <Chip
          key={`${category.super_category_id ?? ''}-${category.category_id ?? ''}-${category.sub_category_id ?? ''}`}
          label={categoryLabel(category) || t('partners.listProductsPage.category')}
          size="small"
        />
      ))}
    </Stack>
  );
}

function VariantImages({ images }: Readonly<{ images: string[] }>) {
  const { t } = useTranslation();
  if (!images?.length) return null;
  return (
    <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: 'repeat(3, 1fr)', sm: 'repeat(6, 1fr)' } }}>
      {images.map((url) => (
        <Box
          key={url}
          component="img"
          src={url}
          alt={t('partners.listProductsPage.variant')}
          sx={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: `${radii.xs}px`, border: 1, borderColor: 'divider' }}
        />
      ))}
    </Box>
  );
}

function VariantCard({ variant, product, index }: Readonly<{ variant: any; product: any; index: number }>) {
  const { t } = useTranslation();
  const line = [
    currency.format(Number(variant.unit_cost) || 0),
    t('partners.listProductsPage.inStock', { vars: { count: Number(variant.inventory_count) || 0 } }),
    variant.size_label && t('partners.listProductsPage.sizeValue', { vars: { size: variant.size_label } }),
  ].filter(Boolean);
  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent>
        <Stack spacing={1}>
          <Typography component="h4" sx={{
            fontWeight: 800
          }}>{variant.option_label || t('partners.listProductsPage.variantNumber', { vars: { number: index + 1 } })}</Typography>
          <VariantImages images={Array.isArray(variant.images) ? variant.images : []} />
          {variant.description && <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>{variant.description}</Typography>}
          <Typography variant="body2">{line.join(' · ')}</Typography>
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            {variantParcelLine(t, product, variant)}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

export default function ProductDetailView({ product }: Readonly<{ product: any }>) {
  const { t } = useTranslation();
  const variants: any[] = Array.isArray(product.variants) && product.variants.length > 0 ? product.variants : [];
  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent>
        <Stack spacing={2}>
          <Stack
            direction="row"
            spacing={1}
            sx={{
              justifyContent: "space-between",
              alignItems: "center"
            }}>
            <Typography variant="h6" component="h2" sx={{
              fontWeight: 950
            }}>{product.product_name}</Typography>
            <ListingStatus product={product} />
          </Stack>
          <CategoryChips categories={product.categories ?? []} />
          {product.description && <Typography sx={{
            color: "text.secondary"
          }}>{product.description}</Typography>}
          <Typography variant="body2">
            {t('partners.listProductsPage.deliveryAndCommission', {
              vars: {
                method: listingDeliveryLabel(t, product.delivery_target),
                percent: product.commission_pct ?? 0,
              },
            })}
          </Typography>
          {product.listing_review_notes && <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>{t('partners.listProductsPage.reviewNotes', { vars: { notes: product.listing_review_notes } })}</Typography>}
          <Divider />
          <Typography variant="subtitle2" component="h3" sx={{
            fontWeight: 800
          }}>{t('partners.listProductsPage.variantsCount', { vars: { count: variants.length } })}</Typography>
          <Stack spacing={1.5}>
            {variants.map((variant, index) => (
              <VariantCard product={product} key={variant.id ?? variant.sku ?? variant.option_label} variant={variant} index={index} />
            ))}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
