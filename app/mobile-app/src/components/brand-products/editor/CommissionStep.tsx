import { useWatch } from 'react-hook-form';
import { Text } from 'tamagui';
import { COMMISSION_RANGE } from '@duncit/forms/schemas';
import { commissionGstNote } from '@duncit/utils';

import { AppSlider } from '@/components/AppSlider';
import { WizardNote } from '@/components/brand-wizard/WizardNote';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useCommissionGstTerms } from '@/hooks/useCommissionGstTerms';
import { useTranslation } from '@/hooks/useTranslation';
import type { ListingFormApi } from './useListingForm';

/** What Duncit keeps of each sale: between 5% and 50%, the partner's own offer. */
export function CommissionStep({ form }: Readonly<{ form: ListingFormApi }>) {
  const { t } = useTranslation();
  const percent = useWatch({ control: form.control, name: 'commission_pct' });
  const label = t('partners.listProductsPage.commissionValue', { vars: { percent } });
  const gst = commissionGstNote(useCommissionGstTerms());
  return (
    <>
      <SurfaceCard gap={8} alignItems="stretch">
        <Text fontSize={32} fontWeight="700" color="$color" textAlign="center">
          {percent}%
        </Text>
        <Text
          fontSize={15}
          fontWeight="700"
          color="$color"
          textAlign="center"
          testID="listing-commission-label"
        >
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
      </SurfaceCard>
      <WizardNote
        tone="info"
        text={t('partners.listProductsPage.commissionHint')}
        testID="listing-commission-hint"
      />
      {gst ? (
        <WizardNote
          tone={gst.onTop ? 'warning' : 'info'}
          text={t(gst.key, { vars: { pct: gst.pct } })}
          testID="listing-commission-gst"
        />
      ) : null}
    </>
  );
}
