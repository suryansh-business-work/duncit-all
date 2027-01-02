import { useWatch } from 'react-hook-form';
import { gstRateOptions } from '@duncit/forms/schemas';

import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { FormTextField } from '@/components/FormTextField';
import { useProductGstRates } from '@/hooks/useProductGstRates';
import { useTranslation } from '@/hooks/useTranslation';
import { PackagingFields } from './PackagingFields';
import type { ListingFormApi } from './useListingForm';

/** The product's name, its packed parcel and its GST rate. */
export function ProductStep({ form }: Readonly<{ form: ListingFormApi }>) {
  const { t } = useTranslation();
  const { control, setValue } = form;
  const rate = useWatch({ control, name: 'tax_percent' });
  const financeRates = useProductGstRates();
  return (
    <>
      <FormTextField
        control={control}
        name="product_name"
        label={t('partners.listProductsPage.productTitle')}
        hint={t('partners.listProductsPage.titleHint')}
        required
      />
      <PackagingFields form={form} variant={null} note={t('packaging.intro')} />
      <ChipSelectField
        label={t('partners.listProductsPage.taxPercent')}
        hint={t('partners.listProductsPage.taxPercentHint')}
        options={gstRateOptions(financeRates, rate).map((value) => ({
          value: String(value),
          label: `${value}%`,
        }))}
        value={String(rate)}
        onChange={(next) => setValue('tax_percent', Number(next), { shouldDirty: true })}
        required
        testID="listing-gst"
      />
    </>
  );
}
