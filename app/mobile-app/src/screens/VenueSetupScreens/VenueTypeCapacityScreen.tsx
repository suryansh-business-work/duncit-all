import { YStack } from 'tamagui';

import { OpeningHoursCard } from '@/components/venue-setup/type-capacity/OpeningHoursCard';
import { TypeCapacityCard } from '@/components/venue-setup/type-capacity/TypeCapacityCard';
import { VenueSetupBody } from '@/components/venue-setup/VenueSetupBody';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Venue Options > Type, Capacity & Hours — the Tamagui twin of the Partner
 * app's TypeCapacityPage: the venue type and its spaces (`updateVenueSetup`),
 * then its daily hours and weekly off days (`updateVenueSettings`), for the
 * picked venue at any status. Each card saves on its own.
 */
export function VenueTypeCapacityScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.typeCapacity')}
      hint={t('mweb.studioOptions.typeCapacityHint')}
      testID="venue-type-capacity-screen"
    >
      {(venue, refetch) => (
        <YStack gap={20}>
          <VenueSetupBody venueId={venue.id} testID="venue-type-capacity">
            {(setup) => <TypeCapacityCard {...setup} />}
          </VenueSetupBody>
          <OpeningHoursCard venueId={venue.id} settings={venue.settings} onSaved={refetch} />
        </YStack>
      )}
    </VenueSetupFrame>
  );
}
