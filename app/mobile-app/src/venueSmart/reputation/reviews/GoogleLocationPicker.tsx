import { useCallback } from 'react';
import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import type { VenueSmartReputationGoogleLocationsQuery } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError, LoadStates } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import { useVenueSmartLoad } from '../../devices/useVenueSmartLoad';
import { VenueSmartReputationChooseLocationDocument } from '../mutations';
import { HelpLine } from '../parts';
import { VenueSmartReputationGoogleLocationsDocument } from '../queries';
import type { GoogleStatus } from '../useReputation';

type GoogleLocation = VenueSmartReputationGoogleLocationsQuery['venueGoogleLocations'][number];

/** The locations the connected Google account manages, to map one to this venue. */
export function GoogleLocationPicker({
  venueId,
  onChosen,
}: Readonly<{ venueId: string; onChosen: (status: GoogleStatus) => void }>) {
  const { t } = useTranslation();
  const fetcher = useCallback(
    async () =>
      (
        await graphqlRequest(
          VenueSmartReputationGoogleLocationsDocument,
          { venue_id: venueId },
          { auth: true },
        )
      ).venueGoogleLocations,
    [venueId],
  );
  const locations = useVenueSmartLoad<GoogleLocation[]>(fetcher, 'loadGoogleLocations');
  const action = useVenueSmartAction('chooseGoogleLocation', t('venueReputation.common.failed'));

  const choose = async (locationName: string) => {
    const answer = await action.run(() =>
      graphqlRequest(
        VenueSmartReputationChooseLocationDocument,
        { venue_id: venueId, location_name: locationName },
        { auth: true },
      ),
    );
    if (answer) onChosen(answer.chooseVenueGoogleLocation);
  };

  const list = locations.data ?? [];
  return (
    <YStack gap={8} testID="reputation-google-locations">
      <Text role="heading" fontSize={15} fontWeight="600" color="$color">
        {t('venueReputation.google.chooseLocation')}
      </Text>
      <LoadStates state={locations} testID="reputation-google-locations">
        {list.length === 0 ? <HelpLine text={t('venueReputation.google.noLocations')} /> : null}
        {list.map((location) => (
          <XStack
            key={location.location_name}
            testID={`reputation-location-${location.location_name}`}
            alignItems="center"
            gap={8}
            padding={12}
            borderRadius={16}
            backgroundColor="$soft"
          >
            <YStack flex={1} gap={2}>
              <Text fontSize={14} fontWeight="600" color="$color">
                {location.title}
              </Text>
              {location.address ? <HelpLine text={location.address} /> : null}
              {location.verified ? null : (
                <Text fontSize={12} color="$danger">
                  {t('venueReputation.google.unverified')}
                </Text>
              )}
            </YStack>
            <DuncitButton
              testID={`reputation-location-use-${location.location_name}`}
              label={t('venueReputation.google.use')}
              size="sm"
              disabled={action.busy}
              accessibilityLabel={`${t('venueReputation.google.use')}: ${location.title}`}
              onPress={() => fireAndForget(choose(location.location_name))}
            />
          </XStack>
        ))}
      </LoadStates>
      <ActionError message={action.error} testID="reputation-google-locations-error" />
    </YStack>
  );
}
