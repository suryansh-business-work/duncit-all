import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { MenuItem } from '@mui/material';
import { useWatch, type Control } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import { RhfTextField } from '@duncit/forms';
import { gstRateOptions } from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';
import { PRODUCT_GST_RATES } from '../queries';
import type { ProductListingValues } from './list-products.types';
import ChipChoiceField from './ChipChoiceField';

/** The product's GST rate, picked from the rates Finance has set. */
export default function GstRateField({ control, phone }: Readonly<{ control: Control<ProductListingValues>; phone?: boolean }>) {
  const { t } = useTranslation();
  // Not cached: other screens read other fields of the same unkeyed object.
  const { data, error } = useQuery(PRODUCT_GST_RATES, { fetchPolicy: 'no-cache' });
  const current = useWatch({ control, name: 'tax_percent' });

  useEffect(() => {
    if (error) logs.portal['partners-app'].warn('GstRateField', 'load', { error });
  }, [error]);

  const rates = gstRateOptions(data?.publicFinanceSettings.product_gst_rates, current);
  if (phone) {
    return (
      <ChipChoiceField
        control={control}
        name="tax_percent"
        label={t('partners.listProductsPage.taxPercent')}
        hint={t('partners.listProductsPage.taxPercentHint')}
        required
        options={rates.map((rate) => ({ value: rate, label: `${rate}%` }))}
      />
    );
  }

  return (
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
      {rates.map((rate) => (
        <MenuItem key={rate} value={rate}>
          {rate}%
        </MenuItem>
      ))}
    </RhfTextField>
  );
}
