import type { ComponentType } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { DuncitButton } from '@duncit/buttons';
import { BackButton } from '@duncit/ui';
import type { ProductListFrameProps, ProductListingsComponent } from './listings.types';
import {
  PRODUCT_ACCESS_MESSAGE_KEY,
  PRODUCT_LISTING_ACCESS,
  canManageProductListings,
} from './productAccess';
import { useTranslation } from '@duncit/app-settings';
import { primaryHeroBackground } from '@duncit/ui';

export default function ListProductsPage({
  embedded = false,
  Listings,
  Frame,
}: Readonly<{
  /** How this app shows the listings: the Partner app's grid, mWeb's cards. */
  Listings: ProductListingsComponent;
  /** Inside the brand page's Products tab: no hero and no "Back to brands" —
   * the brand page has both — just the Add Product action above the table. */
  embedded?: boolean;
  /** An app's own header and Add action (the member apps' phone layout). */
  Frame?: ComponentType<ProductListFrameProps>;
}>) {
  const { t } = useTranslation();
  const { brandId = '' } = useParams<{ brandId: string }>();
  const navigate = useNavigate();
  const { data, loading, error } = useQuery<any>(PRODUCT_LISTING_ACCESS, { fetchPolicy: 'cache-and-network' });
  const canManageProducts = canManageProductListings(data?.me?.roles);

  const addProduct = (
    <DuncitButton
      component={canManageProducts ? RouterLink : 'button'}
      to={canManageProducts ? `/ecomm-brand/${brandId}/products/new` : undefined}
      disabled={!canManageProducts}
      variant="contained"
      startIcon={<AddIcon />}
    >
      {t('partners.listProductsPage.addProduct')}
    </DuncitButton>
  );

  const body = (
    <>
      {error && <Alert severity="error">{error.message}</Alert>}
      {!loading && !canManageProducts && <Alert severity="warning">{t(PRODUCT_ACCESS_MESSAGE_KEY)}</Alert>}
      <Listings
        brandId={brandId}
        canManageProducts={canManageProducts}
        onEdit={(product) => navigate(`/ecomm-brand/${brandId}/products/${product.id}`, { state: { product } })}
        onView={(product) => navigate(`/ecomm-brand/${brandId}/products/${product.id}/view`, { state: { product } })}
        onSettings={(product) => navigate(`/ecomm-brand/${brandId}/products/${product.id}/settings`, { state: { product } })}
      />
    </>
  );

  if (Frame) {
    return (
      <Frame canManageProducts={canManageProducts} onAdd={() => navigate(`/ecomm-brand/${brandId}/products/new`)}>
        {body}
      </Frame>
    );
  }

  return (
    <Stack spacing={2.5} sx={{ width: '100%' }}>
      {embedded && <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>{addProduct}</Stack>}
      {!embedded && (
      <Box sx={{ p: 2.5, borderRadius: 2, color: 'common.white', background: primaryHeroBackground }}>
        <BackButton onClick={() => navigate('/ecomm-brand')} sx={{ color: 'inherit', mb: 1 }}>
          {t('partners.listProductsPage.backToBrands')}
        </BackButton>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{
            justifyContent: "space-between",
            alignItems: { xs: 'flex-start', sm: 'center' }
          }}>
          <Box>
            <Typography variant="overline" sx={{ fontWeight: 800 }}>{t('partners.common.productManagement')}</Typography>
            <Typography variant="h4" component="h1" sx={{
              fontWeight: 900
            }}>{t('partners.listProductsPage.brandProducts')}</Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              {t('partners.listProductsPage.productsIntro')}
            </Typography>
          </Box>
          <DuncitButton
            component={canManageProducts ? RouterLink : 'button'}
            to={canManageProducts ? `/ecomm-brand/${brandId}/products/new` : undefined}
            disabled={!canManageProducts}
            variant="contained"
            color="inherit"
            startIcon={<AddIcon />}
            sx={{ color: 'primary.dark', bgcolor: 'common.white', '&:hover': { bgcolor: 'grey.100' } }}
          >
            {t('partners.listProductsPage.addProduct')}
          </DuncitButton>
        </Stack>
      </Box>
      )}
      {body}
    </Stack>
  );
}
