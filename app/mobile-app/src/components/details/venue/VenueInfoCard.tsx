import { useState } from 'react';
import { Linking } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { comingUpCount, mapDirectionsUrl } from '@duncit/utils';

import { MapEmbed } from '@/components/MapEmbed';
import { SurfaceCard } from '@/components/SurfaceCard';
import { PodMetaRow } from '@/components/details/PodMetaRow';
import type { ClubPod } from '@/hooks/useDetails';
import type { PublicVenueDetails } from '@/hooks/useHostsVenues';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { venueAddress, venueMapQuery } from './venue-address';
import { hitSlopFor } from '@/utils/hit-slop';

type ActionProps = Readonly<{
  label: string;
  onPress: () => void;
  testID: string;
  role: 'button' | 'link';
  expanded?: boolean;
}>;

function CardAction({ label, onPress, testID, role, expanded }: ActionProps) {
  return (
    <XStack
      hitSlop={hitSlopFor(32)}
      testID={testID}
      role={role}
      tabIndex={0}
      aria-expanded={expanded}
      onPress={onPress}
      minHeight={32}
      alignItems="center"
      pressStyle={PRESS_STYLE.row}
    >
      <Text fontSize={14} fontWeight="700" color="$accent">
        {label}
      </Text>
    </XStack>
  );
}

/** Where the venue is, how many it holds and what is coming up, on one card.
 * The map opens on request. mWeb twin: VenueDetailsPage/VenueInfoCard. */
export function VenueInfoCard({
  venue,
  pods,
}: Readonly<{ venue: PublicVenueDetails; pods: ClubPod[] }>) {
  const { t } = useTranslation();
  const [mapOpen, setMapOpen] = useState(false);
  const address = venueAddress(venue);
  const query = venueMapQuery(venue);
  const capacity = venue.capacity ?? 0;
  const coming = comingUpCount(pods);
  const showPeople = capacity > 0 || coming > 0;
  if (!query && !showPeople) return null;

  return (
    <SurfaceCard testID="venue-info-card" gap={16}>
      {query ? (
        <PodMetaRow icon="place" testID="venue-info-place">
          {address ? (
            <Text testID="venue-info-address" fontSize={15} fontWeight="700" color="$color">
              {address}
            </Text>
          ) : null}
          <XStack gap={24}>
            <CardAction
              testID="venue-info-map"
              role="button"
              expanded={mapOpen}
              label={t('mweb.venueDetailsPage.map')}
              onPress={() => setMapOpen((open) => !open)}
            />
            <CardAction
              testID="venue-info-directions"
              role="link"
              label={t('mweb.venueDetailsPage.directions')}
              onPress={() => fireAndForget(Linking.openURL(mapDirectionsUrl(query)))}
            />
          </XStack>
          {mapOpen ? <MapEmbed query={query} /> : null}
        </PodMetaRow>
      ) : null}
      {showPeople ? (
        <PodMetaRow icon="groups" testID="venue-info-people">
          <YStack gap={2}>
            {capacity > 0 ? (
              <Text fontSize={15} fontWeight="700" color="$color">
                {t('mweb.venueDetailsPage.upTo', { vars: { capacity: String(capacity) } })}
              </Text>
            ) : null}
            {coming > 0 ? (
              <Text fontSize={13} color="$muted">
                {t('mweb.venueDetailsPage.podsComing', { count: coming })}
              </Text>
            ) : null}
          </YStack>
        </PodMetaRow>
      ) : null}
    </SurfaceCard>
  );
}
