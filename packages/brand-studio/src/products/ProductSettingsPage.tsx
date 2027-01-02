import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  CircularProgress,
  FormControlLabel,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import {
  RETURN_WINDOW_MAX_DAYS,
  makeProductSettingsSchema as makeSettingsSchema,
  type ProductSettingsValues as SettingsValues,
} from '@duncit/forms/schemas';
import { parseApiError } from '@duncit/utils';
import { MY_PRODUCT_LISTINGS, UPDATE_PRODUCT_SETTINGS } from './queries';
import ProductOriginFields from './ProductOriginFields';
import {
  PRODUCT_ACCESS_MESSAGE_KEY,
  PRODUCT_LISTING_ACCESS,
  canManageProductListings,
} from './productAccess';
import { useTranslation } from '@duncit/app-settings';
import { primaryHeroBackground } from '@duncit/ui';


export default function ProductSettingsPage() {
  const { t } = useTranslation();
  const { brandId = '', productId = '' } = useParams<{ brandId: string; productId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const productsHome = `/ecomm-brand/${brandId}/products`;
  const stateProduct = (location.state as { product?: any } | null)?.product;
  const [apiError, setApiError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const { data: accessData, loading: accessLoading } = useQuery<any>(PRODUCT_LISTING_ACCESS, { fetchPolicy: 'cache-and-network' });
  const { data, loading } = useQuery<any>(MY_PRODUCT_LISTINGS, {
    variables: { brand_id: brandId },
    skip: Boolean(stateProduct),
    fetchPolicy: 'cache-and-network',
  });
  const canManageProducts = canManageProductListings(accessData?.me?.roles);
  const product = stateProduct || data?.myProductListings?.find((item: any) => item.id === productId) || null;

  const [updateSettings, { loading: saving }] = useMutation<any>(UPDATE_PRODUCT_SETTINGS);
  const settingsSchema = useMemo(() => makeSettingsSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<SettingsValues, any, SettingsValues>({
    resolver: zodResolver(settingsSchema) as unknown as Resolver<SettingsValues, any, SettingsValues>,
    defaultValues: { low_stock_alert: 5, notify_low_stock: false, return_window_days: 0, country_of_origin: '', importer_details: '' },
  });

  useEffect(() => {
    if (product) {
      reset({
        low_stock_alert: Number(product.low_stock_alert ?? 5),
        notify_low_stock: Boolean(product.notify_low_stock),
        return_window_days: Number(product.return_window_days ?? 0),
        country_of_origin: product.country_of_origin ?? '',
        importer_details: product.importer_details ?? '',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  const onSubmit = handleSubmit(async (values) => {
    setApiError(null);
    setSaved(false);
    try {
      await updateSettings({ variables: { product_doc_id: productId, ...values } });
      setSaved(true);
    } catch (error) {
      setApiError(parseApiError(error));
    }
  });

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

  const available = Number(product?.available_count ?? product?.inventory_count ?? 0);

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
        <DuncitButton onClick={() => navigate(productsHome)} startIcon={<ArrowBackIcon />} variant="outlined" sx={{ color: 'inherit', borderColor: 'currentColor' }}>
          {t('partners.venueAvailabilityPage.back')}
        </DuncitButton>
        <Typography
          variant="h4"
          component="h1"
          sx={{
            fontWeight: 950,
            mt: 1
          }}>
          {t('partners.listProductsPage.settingsTitle', {
            vars: { name: product?.product_name || t('partners.listProductsPage.product') },
          })}
        </Typography>
      </Box>
      {!canManageProducts && <Alert severity="warning">{t(PRODUCT_ACCESS_MESSAGE_KEY)}</Alert>}
      {canManageProducts && !product && <Alert severity="warning" data-testid="product-settings-not-found">{t('partners.listProductsPage.productListingWasNotFound')}</Alert>}
      {canManageProducts && product && (
        <Card variant="outlined" sx={{ borderRadius: 2 }}>
          <CardContent>
            <Stack spacing={2.25} component="form" onSubmit={onSubmit} data-testid="product-settings-form">
              {saved && <Alert severity="success">{t('partners.listProductsPage.settingsSaved')}</Alert>}
              {apiError && <Alert severity="error">{apiError}</Alert>}
              <Typography variant="body2" sx={{
                color: "text.secondary"
              }}>
                {t('partners.listProductsPage.unitsAvailable', { count: available })}
              </Typography>
              <RhfTextField
                control={control}
                name="low_stock_alert"
                label={t('partners.listProductsPage.lowStockThreshold')}
                type="number"
                slotProps={{ htmlInput: { min: 0, step: 1, inputMode: 'numeric' } }}
                hint={t('partners.listProductsPage.lowStockHint')}
                sx={{ maxWidth: 260 }}
              />
              <Controller
                control={control}
                name="notify_low_stock"
                render={({ field }) => (
                  <FormControlLabel
                    control={<Switch checked={field.value} onChange={(_, checked) => field.onChange(checked)} />}
                    label={t('partners.listProductsPage.notifyMeWhenThisProductHits')}
                  />
                )}
              />
              <RhfTextField
                control={control}
                name="return_window_days"
                label={t('partners.productSettings.returnWindowLabel')}
                type="number"
                slotProps={{ htmlInput: { min: 0, max: RETURN_WINDOW_MAX_DAYS, step: 1, inputMode: 'numeric' } }}
                hint={t('partners.productSettings.returnWindowHint')}
                sx={{ maxWidth: 420 }}
                data-testid="product-settings-return-window"
              />
              <ProductOriginFields control={control} />
              <DuncitButton type="submit" variant="contained" loading={saving} sx={{ alignSelf: 'flex-start' }}>
                {saving ? t('partners.listProductsPage.saving') : t('partners.listProductsPage.saveSettings')}
              </DuncitButton>
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
