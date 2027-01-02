import { useQuery } from '@apollo/client/react';
import {
  Alert,
  Box,
  FormControl,
  FormControlLabel,
  FormLabel,
  Link,
  MenuItem,
  Radio,
  RadioGroup,
  Slider,
  Stack,
  Typography,
} from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { Controller, type Control, type UseFormSetValue, type UseFormWatch } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import { COMMISSION_RANGE, pickupUnusableReason } from '@duncit/forms/schemas';
import {
  MY_BRAND_WAREHOUSES,
  isWarehouseUsable,
  type BrandWarehouse,
} from '../../brand/brand-settings/warehouse.queries';
import type { ProductListingValues } from './list-products.types';
import { GST_RATE_OPTIONS } from './list-products.map';
import CategoryRows from './CategoryRows';
import OptionsEditor from './OptionsEditor';
import VariantTabs from './VariantTabs';
import ListProductsPreview from './ListProductsPreview';
import PackagingSection from './PackagingSection';
import CommissionGstNote from './CommissionGstNote';
import { useTranslation } from '@duncit/app-settings';

interface StepProps {
  step: number;
  brandId: string;
  control: Control<ProductListingValues>;
  watch: UseFormWatch<ProductListingValues>;
  setValue: UseFormSetValue<ProductListingValues>;
  onPickImage: (index: number) => void;
}

export function StepBody({ step, brandId, control, watch, setValue, onPickImage }: Readonly<StepProps>) {
  const { t } = useTranslation();
  if (step === 0) {
    return <CategoryRows control={control} />;
  }
  if (step === 1) {
    return (
      <Stack spacing={2}>
        <RhfTextField
          control={control}
          name="product_name"
          label={t('partners.listProductsPage.productTitle')}
          required
          hint={t('partners.listProductsPage.titleHint')}
        />
        <PackagingSection control={control} setValue={setValue} productFields note={t('packaging.intro')} />
        <RhfTextField
          control={control}
          name="tax_percent"
          label={t('partners.listProductsPage.taxPercent')}
          select
          required
          hint={t('partners.listProductsPage.taxPercentHint')}
          sx={{ maxWidth: 240 }}
          data-testid="product-tax-percent"
        >
          {GST_RATE_OPTIONS.map((rate) => (
            <MenuItem key={rate} value={rate}>
              {rate}%
            </MenuItem>
          ))}
        </RhfTextField>
      </Stack>
    );
  }
  if (step === 2) {
    return (
      <Stack spacing={2.5}>
        <OptionsEditor control={control} />
        <VariantTabs control={control} watch={watch} setValue={setValue} onPickImage={onPickImage} />
      </Stack>
    );
  }
  if (step === 3) {
    return <CommissionField control={control} />;
  }
  if (step === 4) {
    return <DeliveryField control={control} brandId={brandId} />;
  }
  return <ListProductsPreview values={watch()} brandId={brandId} />;
}

function CommissionField({ control }: Readonly<{ control: Control<ProductListingValues> }>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name="commission_pct"
      render={({ field }) => (
        <Box>
          <Typography id="product-commission-label" sx={{
            fontWeight: 900
          }}>{t('partners.listProductsPage.commissionValue', { vars: { percent: field.value } })}</Typography>
          <Slider min={COMMISSION_RANGE.min} max={COMMISSION_RANGE.max} value={field.value} onChange={(_, value) => field.onChange(value)} valueLabelDisplay="auto" aria-labelledby="product-commission-label" />
          <Alert severity="info">
            {t('partners.listProductsPage.commissionHint')}
          </Alert>
          <CommissionGstNote />
        </Box>
      )}
    />
  );
}

/** Why nothing can be picked yet, with the way to the page that fixes it. */
function PickupWarning({ brandId, message }: Readonly<{ brandId: string; message: string }>) {
  const { t } = useTranslation();
  return (
    <Alert severity="warning">
      {message}{' '}
      <Link component={RouterLink} to={`/ecomm-brand/${brandId}/settings`} sx={{ fontWeight: 800 }}>
        {t('partners.listProductsPage.openBrandSettings')}
      </Link>
    </Alert>
  );
}

function DeliveryField({ control, brandId }: Readonly<{ control: Control<ProductListingValues>; brandId: string }>) {
  const { t } = useTranslation();
  const { data, loading } = useQuery<any>(MY_BRAND_WAREHOUSES, {
    variables: { brand_doc_id: brandId },
    skip: !brandId,
  });
  const warehouses: BrandWarehouse[] = data?.myBrandPickupLocations ?? [];
  const approvedWarehouses = warehouses.filter((warehouse) => isWarehouseUsable(warehouse));
  return (
    <Stack spacing={2}>
      <Controller
        control={control}
        name="delivery_target"
        render={({ field }) => (
          <FormControl>
            <FormLabel>{t('partners.listProductsPage.deliveryOption')}</FormLabel>
            <RadioGroup value={field.value} onChange={(event) => field.onChange(event.target.value)}>
              <FormControlLabel value="SHIPROCKET" control={<Radio />} label={t('partners.listProductsPage.shiprocketDelivery')} />
            </RadioGroup>
          </FormControl>
        )}
      />
      {!loading && warehouses.length === 0 && <PickupWarning brandId={brandId} message={t('partners.listProductsPage.noPickupAddress')} />}
      {/* The server rejects a listing whose warehouse is not APPROVED. Saying so
       * here — rather than letting the save fail — is the difference between a
       * wait the partner understands and a form that just refuses. */}
      {!loading && warehouses.length > 0 && approvedWarehouses.length === 0 && (
        <PickupWarning brandId={brandId} message={t('partners.listProductsPage.noApprovedPickup')} />
      )}
      <RhfTextField
        control={control}
        name="pickup_location_id"
        label={t('partners.listProductsPage.shipFromWarehouse')}
        select
        required
        hint={t('partners.listProductsPage.pickupHint')}
      >
        {warehouses.map((warehouse) => (
          <MenuItem key={warehouse.id} value={warehouse.id} disabled={!isWarehouseUsable(warehouse)}>
            {warehouse.nickname} — {warehouse.city}
            {pickupUnusableReason(t, warehouse) && ` (${pickupUnusableReason(t, warehouse)})`}
          </MenuItem>
        ))}
      </RhfTextField>
      <RhfTextField
        control={control}
        name="free_delivery_above"
        label={t('partners.listProductsPage.freeDeliveryAbove')}
        type="number"
        slotProps={{ htmlInput: { min: 0, step: 1, inputMode: 'numeric' } }}
        hint={t('partners.listProductsPage.freeDeliveryHint')}
        sx={{ maxWidth: 320 }}
      />
      <Alert severity="info">
        {t('partners.listProductsPage.shiprocketNote')}
      </Alert>
    </Stack>
  );
}
