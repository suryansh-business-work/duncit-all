import { useState } from 'react';
import { useFormState } from 'react-hook-form';

import { Accordion } from '@/components/details/Accordion';
import { useTranslation } from '@/hooks/useTranslation';
import { PackagingFields } from './PackagingFields';
import type { ListingFormApi } from './useListingForm';

const PARCEL_KEYS = ['weight_kg', 'length_cm', 'breadth_cm', 'height_cm'] as const;

/** A variant's own parcel, folded away: most variants pack like the product. */
export function VariantParcelFold({
  form,
  index,
}: Readonly<{ form: ListingFormApi; index: number }>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { errors } = useFormState({ control: form.control, name: `variants.${index}` });
  const invalid = PARCEL_KEYS.some((key) => Boolean(errors.variants?.[index]?.[key]));
  return (
    <Accordion
      testID={`listing-variant-${index}-parcel-fold`}
      plain
      icon="inventory-2"
      title={t('packaging.title')}
      hint={t('partners.listProductsPage.variantParcelHint')}
      error={invalid}
      open={open || invalid}
      onToggle={() => setOpen((value) => !value)}
    >
      <PackagingFields form={form} variant={index} />
    </Accordion>
  );
}
