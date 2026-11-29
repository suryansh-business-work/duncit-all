import { Spinner, Text } from 'tamagui';
import { PRICING_INCLUSION_COPY, type VenuePricingInclusion } from '@duncit/utils';

import { PricingInclusionForm } from '@/forms/pricing-inclusion';
import {
  useMyPricingInclusion,
  usePricingInclusionDefaults,
  useSaveVenuePricingInclusion,
} from '@/hooks/usePricingInclusion';
import { useTranslation } from '@/hooks/useTranslation';

function Loading({ testID }: Readonly<{ testID: string }>) {
  const { t } = useTranslation();
  return (
    <Spinner
      role="progressbar"
      aria-label={t('mweb.a11y.loading')}
      testID={`${testID}-loading`}
      color="$primary"
    />
  );
}

function LoadFailed({ testID }: Readonly<{ testID: string }>) {
  const { t } = useTranslation();
  return (
    <Text testID={`${testID}-load-failed`} role="alert" fontSize={13} color="$danger">
      {t(PRICING_INCLUSION_COPY.loadFailed)}
    </Text>
  );
}

const VENUE_ID = 'venue-pricing-inclusion';
const HOST_ID = 'host-pricing-inclusion';

/**
 * A venue's own venue-offer pricing switches, for its owner (Fees & Minimum
 * Spend). `own` comes from the screen's own venue read, and a save re-reads it
 * (`onSaved`). mWeb / Partners console twin: VenuePricingInclusionCard.
 */
export function VenuePricingInclusionCard({
  venueId,
  own,
  onSaved,
}: Readonly<{
  venueId: string;
  own: Partial<VenuePricingInclusion> | null | undefined;
  onSaved: () => void;
}>) {
  const { defaults, loading } = usePricingInclusionDefaults();
  const save = useSaveVenuePricingInclusion(venueId, onSaved);
  if (loading) return <Loading testID={VENUE_ID} />;
  if (!defaults) return <LoadFailed testID={VENUE_ID} />;
  return (
    <PricingInclusionForm
      level="VENUE"
      own={own}
      inherited={defaults}
      onSave={save}
      testID={VENUE_ID}
    />
  );
}

/** The signed-in host's own switches (Host Options › Venue Offer Pricing). Twin: MyPricingInclusionCard. */
export function MyPricingInclusionCard() {
  const { own, defaults, loading, save } = useMyPricingInclusion();
  if (loading) return <Loading testID={HOST_ID} />;
  if (!defaults) return <LoadFailed testID={HOST_ID} />;
  return (
    <PricingInclusionForm
      level="HOST"
      own={own}
      inherited={defaults}
      onSave={save}
      testID={HOST_ID}
    />
  );
}
