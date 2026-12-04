import { PriceRulesCard } from '@/components/venue-setup/price-rules/PriceRulesCard';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/** Venue Options → Price Rules (/venues/price-rules): weekday surcharges, date ranges and date overrides. */
export function VenuePriceRulesScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.priceRules')}
      hint={t('mweb.studioOptions.priceRulesHint')}
      info={t('studioMenu.info.priceRules')}
      testID="venue-price-rules-screen"
    >
      {(venue) => <PriceRulesCard venueId={venue.id} regular={venue.settings.operating_hours} />}
    </VenueSetupFrame>
  );
}
