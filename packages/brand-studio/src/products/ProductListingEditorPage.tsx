import type { ComponentType, ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { ListProductsForm } from './list-products';
import ProductReviewsPanel from './ProductReviewsPanel';
import { MY_PRODUCT_LISTINGS } from './queries';
import {
  PRODUCT_ACCESS_MESSAGE_KEY,
  PRODUCT_LISTING_ACCESS,
  canManageProductListings,
} from './productAccess';
import { useTranslation } from '@duncit/app-settings';
import { primaryHeroBackground } from '@duncit/ui';

export default function ProductListingEditorPage({
  ActionsFrame,
}: Readonly<{
  /** Where an app draws the wizard's Back / Next (the member apps pin them). */
  ActionsFrame?: ComponentType<{ children: ReactNode }>;
}>) {
  const { t } = useTranslation();
  const { brandId = '', productId } = useParams<{ brandId: string; productId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const productsHome = `/ecomm-brand/${brandId}/products`;
  const stateProduct = (location.state as { product?: any } | null)?.product;
  const editing = Boolean(productId);
  const { data: accessData, loading: accessLoading, error: accessError } = useQuery<any>(PRODUCT_LISTING_ACCESS, { fetchPolicy: 'cache-and-network' });
  const { data, loading, error } = useQuery<any>(MY_PRODUCT_LISTINGS, { variables: { brand_id: brandId }, skip: !editing || Boolean(stateProduct), fetchPolicy: 'cache-and-network' });
  const canManageProducts = canManageProductListings(accessData?.me?.roles);
  const product = stateProduct || data?.myProductListings?.find((item: any) => item.id === productId) || null;

  if ((accessLoading && !accessData) || (editing && loading && !product)) {
    return (
      <Stack
        sx={{
          alignItems: "center",
          py: 5
        }}><CircularProgress size={24} aria-label={t('shell.a11y.loading')} /></Stack>
    );
  }

  const notFound = editing && !product && !loading;
  const managedContent = notFound
    ? <Alert severity="warning">{t('partners.listProductsPage.productListingWasNotFound')}</Alert>
    : <ListProductsForm brandId={brandId} product={product} onSaved={() => navigate(productsHome, { replace: true })} ActionsFrame={ActionsFrame} />;
  const content = canManageProducts ? managedContent : <Alert severity="warning">{t(PRODUCT_ACCESS_MESSAGE_KEY)}</Alert>;

  return (
    <Stack spacing={2.25} sx={{ width: '100%' }}>
      <Box sx={{ p: 2.5, borderRadius: 2, color: 'common.white', background: primaryHeroBackground }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{
          alignItems: { xs: 'flex-start', sm: 'center' }
        }}>
          <DuncitButton onClick={() => navigate(productsHome)} startIcon={<ArrowBackIcon />} variant="outlined" sx={{ color: 'inherit', borderColor: 'currentColor' }}>
            {t('partners.venueAvailabilityPage.back')}
          </DuncitButton>
          <Box>
            <Typography variant="overline" sx={{ fontWeight: 900 }}>{editing ? t('partners.listProductsPage.editProduct') : t('partners.listProductsPage.newProduct')}</Typography>
            <Typography variant="h4" component="h1" sx={{
              fontWeight: 950
            }}>{editing ? product?.product_name || t('partners.listProductsPage.productListing') : t('partners.listProductsPage.addProduct')}</Typography>
          </Box>
        </Stack>
      </Box>
      {accessError && <Alert severity="error">{accessError.message}</Alert>}
      {error && <Alert severity="error">{error.message}</Alert>}
      {content}
      {editing && product && canManageProducts && <ProductReviewsPanel productId={product.id} />}
    </Stack>
  );
}