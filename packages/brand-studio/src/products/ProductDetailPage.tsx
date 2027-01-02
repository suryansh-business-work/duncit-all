import type { ComponentType } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, CircularProgress, Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import { DuncitButton } from '@duncit/buttons';
import ProductDetailView from './ProductDetailView';
import ProductAnalyticsPanel from './ProductAnalyticsPanel';
import ProductReviewsPanel from './ProductReviewsPanel';
import ProductInsightRows from './ProductInsightRows';
import { MY_PRODUCT_LISTINGS } from './queries';
import type { ProductDetailFrameProps } from './listings.types';
import {
  PRODUCT_ACCESS_MESSAGE_KEY,
  PRODUCT_LISTING_ACCESS,
  canManageProductListings,
} from './productAccess';
import { useTranslation } from '@duncit/app-settings';
import { primaryHeroBackground } from '@duncit/ui';

export default function ProductDetailPage({
  Frame,
}: Readonly<{
  /** An app's own header and Edit action (the member apps' phone layout). */
  Frame?: ComponentType<ProductDetailFrameProps>;
}>) {
  const { t } = useTranslation();
  const { brandId = '', productId = '' } = useParams<{ brandId: string; productId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const productsHome = `/ecomm-brand/${brandId}/products`;
  const stateProduct = (location.state as { product?: any } | null)?.product;
  const { data: accessData, loading: accessLoading, error: accessError } = useQuery<any>(PRODUCT_LISTING_ACCESS, {
    fetchPolicy: 'cache-and-network',
  });
  const { data, loading, error } = useQuery<any>(MY_PRODUCT_LISTINGS, {
    variables: { brand_id: brandId },
    skip: Boolean(stateProduct),
    fetchPolicy: 'cache-and-network',
  });
  const canManageProducts = canManageProductListings(accessData?.me?.roles);
  const product = stateProduct || data?.myProductListings?.find((item: any) => item.id === productId) || null;

  if ((accessLoading && !accessData) || (loading && !product)) {
    return (
      <Stack
        sx={{
          alignItems: "center",
          py: 5
        }}>
        <CircularProgress size={24} aria-label={t('shell.a11y.loading')} />
      </Stack>
    );
  }

  const notFound = !product && !loading;
  const editProduct = () => navigate(`${productsHome}/${productId}`, { state: { product } });

  const body = (
    <>
      {accessError && <Alert severity="error">{accessError.message}</Alert>}
      {error && <Alert severity="error">{error.message}</Alert>}
      {!canManageProducts && <Alert severity="warning">{t(PRODUCT_ACCESS_MESSAGE_KEY)}</Alert>}
      {canManageProducts && notFound && <Alert severity="warning" data-testid="product-detail-not-found">{t('partners.listProductsPage.productListingWasNotFound')}</Alert>}
      {canManageProducts && product && (
        <>
          <ProductDetailView product={product} />
          {Frame ? (
            <ProductInsightRows productId={product.id} />
          ) : (
            <>
              <ProductAnalyticsPanel productId={product.id} />
              <ProductReviewsPanel productId={product.id} />
            </>
          )}
        </>
      )}
    </>
  );

  if (Frame) {
    return <Frame onEdit={canManageProducts && product ? editProduct : undefined}>{body}</Frame>;
  }

  return (
    <Stack spacing={2.25} sx={{ width: '100%' }}>
      <Box
        sx={{
          p: 2.5,
          borderRadius: 2,
          color: 'common.white',
          background: primaryHeroBackground,
        }}
      >
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.25}
          sx={{
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: "space-between"
          }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{
            alignItems: { xs: 'flex-start', sm: 'center' }
          }}>
            <DuncitButton
              onClick={() => navigate(productsHome)}
              startIcon={<ArrowBackIcon />}
              variant="outlined"
              sx={{ color: 'inherit', borderColor: 'currentColor' }}
            >
              {t('partners.venueAvailabilityPage.back')}
            </DuncitButton>
            <Box>
              <Typography variant="overline" sx={{ fontWeight: 900 }}>
                {t('partners.listProductsPage.productDetails')}
              </Typography>
              <Typography variant="h4" component="h1" sx={{
                fontWeight: 950
              }}>
                {product?.product_name || t('partners.listProductsPage.productListing')}
              </Typography>
            </Box>
          </Stack>
          {canManageProducts && product && (
            <DuncitButton
              onClick={editProduct}
              data-testid="product-detail-edit"
              startIcon={<EditIcon />}
              variant="contained"
              color="inherit"
              sx={{ color: 'primary.dark', bgcolor: 'common.white', '&:hover': { bgcolor: 'grey.100' } }}
            >
              {t('shell.common.edit')}
            </DuncitButton>
          )}
        </Stack>
      </Box>
      {body}
    </Stack>
  );
}
