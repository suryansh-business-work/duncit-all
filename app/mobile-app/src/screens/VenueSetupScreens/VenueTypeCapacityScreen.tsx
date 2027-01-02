import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { SpacesCard } from '@/components/venue-setup/spaces/SpacesCard';
import { VenueTypeCard } from '@/components/venue-setup/type-capacity/VenueTypeCard';
import { VenueSetupBody } from '@/components/venue-setup/VenueSetupBody';
import { VenueSetupFrame } from '@/components/venue-setup/VenueSetupFrame';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Venue Options > Type & Capacity — the Tamagui twin of the web's
 * VenueTypeSpaces: what kind of place the picked venue is, then its spaces,
 * at any status. Each part saves on its own.
 */
export function VenueTypeCapacityScreen() {
  const { t } = useTranslation();
  return (
    <VenueSetupFrame
      title={t('mweb.studioOptions.typeCapacity')}
      hint={t('mweb.studioOptions.typeCapacityHint')}
      testID="venue-type-capacity-screen"
    >
      {(venue) => (
        <VenueSetupBody venueId={venue.id} testID="venue-type-capacity">
          {(setup) => (
            <YStack gap={spacing.cardGap}>
              <VenueTypeCard {...setup} />
              <SpacesCard {...setup} />
            </YStack>
          )}
        </VenueSetupBody>
      )}
    </VenueSetupFrame>
  );
}
