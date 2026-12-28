import { useWatch } from 'react-hook-form';
import { Text } from 'tamagui';
import { COMMISSION_RANGE } from '@duncit/forms/schemas';

import { AppSlider } from '@/components/AppSlider';
import { WizardNote } from '@/components/brand-wizard/WizardNote';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListingFormApi } from './useListingForm';

/** What Duncit keeps of each sale: between 5% and 50%, the partner's own offer. */
export function CommissionStep({ form }: Readonly<{ form: ListingFormApi }>) {
  const { t } = useTranslation();
  const percent = useWatch({ control: form.control, name: 'commission_pct' });
  const label = t('partners.listProductsPage.commissionValue', { vars: { percent } });
  return (
    <>
      <Text fontSize={15} fontWeight="700" color="$color" testID="listing-commission-label">
        {label}
      </Text>
      <AppSlider
        testID="listing-commission"
        aria-label={label}
        min={COMMISSION_RANGE.min}
        max={COMMISSION_RANGE.max}
        step={1}
        value={[percent]}
        onValueChange={([next = percent]) =>
          form.setValue('commission_pct', next, { shouldDirty: true })
        }
      />
      <WizardNote
        tone="info"
        text={t('partners.listProductsPage.commissionHint')}
        testID="listing-commission-hint"
      />
    </>
  );
}
