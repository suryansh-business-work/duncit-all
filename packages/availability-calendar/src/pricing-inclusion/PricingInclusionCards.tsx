import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { Loader } from '@duncit/ui';
import { PRICING_INCLUSION_COPY, type VenuePricingInclusion } from '@duncit/utils';
import PricingInclusionForm from './pricing-inclusion.form';
import { useMyPricingInclusion, usePricingInclusionDefaults, useSaveVenuePricingInclusion } from './usePricingInclusion';

/**
 * A venue's own venue-offer pricing switches, for its owner (Fees & Minimum
 * Spend in the Partners console and mWeb). `own` comes from the page's own
 * venue read; the save answers with the venue, so that read updates in place.
 */
export function VenuePricingInclusionCard({
  venueId,
  own,
}: Readonly<{ venueId: string; own: Partial<VenuePricingInclusion> | null | undefined }>) {
  const { t } = useTranslation();
  const { defaults, loading } = usePricingInclusionDefaults();
  const { save, saving } = useSaveVenuePricingInclusion(venueId);
  if (loading) return <Loader size={24} sx={{ py: 2 }} />;
  if (!defaults) return <Alert severity="error">{t(PRICING_INCLUSION_COPY.loadFailed)}</Alert>;
  return (
    <PricingInclusionForm
      level="VENUE"
      own={own}
      inherited={defaults}
      onSave={save}
      saving={saving}
      idPrefix="venue-pricing-inclusion"
    />
  );
}

/** The signed-in host's own switches (Host Options › Venue Offer Pricing in the Partners console and mWeb). */
export function MyPricingInclusionCard() {
  const { t } = useTranslation();
  const { own, defaults, loading, save, saving } = useMyPricingInclusion();
  if (loading) return <Loader size={24} sx={{ py: 2 }} />;
  if (!defaults) return <Alert severity="error">{t(PRICING_INCLUSION_COPY.loadFailed)}</Alert>;
  return (
    <PricingInclusionForm
      level="HOST"
      own={own}
      inherited={defaults}
      onSave={save}
      saving={saving}
      idPrefix="host-pricing-inclusion"
    />
  );
}
