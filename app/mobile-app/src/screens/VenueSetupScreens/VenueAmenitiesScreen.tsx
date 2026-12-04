import { AmenitiesCard } from '@/components/venue-setup/amenities/AmenitiesCard';
import { VenueSetupBody } from '@/components/venue-setup/VenueSetupBody';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Venue Options > Amenities & Security — the Tamagui twin of the Partner
 * app's AmenitiesPage: facilities, amenities and safety for the picked venue,
 * at any status.
 */
export function VenueAmenitiesScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.amenities')}
      hint={t('mweb.studioOptions.amenitiesHint')}
      testID="venue-amenities-screen"
    >
      {(venue) => (
        <VenueSetupBody venueId={venue.id} testID="venue-amenities">
          {(setup) => <AmenitiesCard {...setup} />}
        </VenueSetupBody>
      )}
    </VenueSetupFrame>
  );
}
