import { Spinner } from 'tamagui';
import { logs } from '@duncit/logs';

import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import type { RegularHours } from '@/forms/venue-pricing';
import { useTranslation } from '@/hooks/useTranslation';
import { useVenuePricing } from '@/hooks/useVenuePricing';
import { fireAndForget } from '@/utils/fire-and-forget';
import { PriceRulesForm } from './PriceRulesForm';

/**
 * Venue Options → Price Rules for the picked venue — the RN twin of the
 * Partner app's `VenuePricingPartEditor part="rules"`: the venue's saved
 * pricing, and the rules form that replaces only its price rules.
 */
export function PriceRulesCard({
  venueId,
  regular,
}: Readonly<{ venueId: string; regular: RegularHours }>) {
  const { t } = useTranslation();
  const { pricing, isLoading, error, refetch, save } = useVenuePricing(venueId);

  if (isLoading && !pricing) {
    return (
      <Spinner
        role="progressbar"
        aria-label={t('mweb.a11y.loading')}
        testID="venue-price-rules-loading"
        color="$primary"
      />
    );
  }
  if (!pricing) {
    return (
      <LoadErrorNotice
        testID="venue-price-rules-load-error"
        message={error ?? t('venuePricing.part.loadFailed')}
        onRetry={() => fireAndForget(refetch())}
      />
    );
  }
  return (
    <PriceRulesForm
      saved={pricing}
      regular={regular}
      onSave={async (input) => {
        try {
          await save(input);
        } catch (e) {
          logs.mobileApp.warn('venuePriceRules', 'save', { error: e, venue_id: venueId });
          throw e;
        }
      }}
    />
  );
}
