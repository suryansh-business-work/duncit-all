import { useState } from 'react';
import * as Location from 'expo-location';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { MapEmbed } from '@/components/MapEmbed';
import { SectionHeader } from '@/components/SectionHeader';
import { useThemeColors } from '@/hooks/useThemeColors';
import { formatDistance, haversineKm } from '@/utils/distance';
import { ClubVenueRow, type ClubVenue } from './ClubVenueRow';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

type Origin = { lat: number; lng: number };

interface Props {
  venues: ClubVenue[];
  onOpenVenue: (venueId: string) => void;
}

function addressParts(venue: ClubVenue): string[] {
  return [
    venue.venue_name,
    venue.address_line1,
    venue.address_line2,
    venue.locality,
    venue.city,
    venue.state,
    venue.postal_code,
    venue.country,
  ].filter((part): part is string => !!part);
}

/** Best-effort device location — null when denied/unavailable, never throws. */
async function currentOrigin(): Promise<Origin | null> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const pos = await Location.getCurrentPositionAsync({});
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    return null;
  }
}

/** "Where we meet": a row per venue that opens it, then the picked venue's
 * address and map. mWeb twin: ClubMeetupVenuesSection. */
export function ClubMeetupVenuesSection({ venues, onOpenVenue }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [locating, setLocating] = useState(false);
  // No selection yet → the first venue leads. Also the empty-club guard.
  const selected = venues.find((venue) => venue.id === selectedId) ?? venues[0];
  if (!selected) return null;

  const venueDistance = (venue: ClubVenue): string | null => {
    if (!origin || typeof venue.lat !== 'number' || typeof venue.lng !== 'number') return null;
    return formatDistance(haversineKm(origin.lat, origin.lng, venue.lat, venue.lng));
  };

  const locateMe = async () => {
    setLocating(true);
    const next = await currentOrigin();
    if (next) setOrigin(next);
    setLocating(false);
  };

  const parts = addressParts(selected);
  const mapQuery =
    selected.lat != null && selected.lng != null
      ? `${selected.lat},${selected.lng}`
      : parts.join(', ');

  return (
    <YStack gap={12} testID="club-venues">
      <XStack alignItems="center" justifyContent="space-between" gap={8}>
        <SectionHeader title={t('mweb.clubDetails.whereWeMeet')} />
        {origin ? null : (
          <XStack
            testID="club-venues-locate"
            role="button"
            tabIndex={0}
            aria-label={t('mweb.details.showDistance')}
            onPress={locateMe}
            alignItems="center"
            gap={4}
            minHeight={44}
            pressStyle={PRESS_STYLE.row}
          >
            <MaterialIcons name="near-me" size={14} color={primary} />
            <Text fontSize={13} fontWeight="600" color="$accent">
              {locating ? t('mweb.clubDetails.locating') : t('mweb.details.showDistance')}
            </Text>
          </XStack>
        )}
      </XStack>
      {venues.map((venue) => (
        <ClubVenueRow
          key={venue.id}
          venue={venue}
          distance={venueDistance(venue)}
          selected={venue.id === selected.id}
          onOpen={() => onOpenVenue(venue.id)}
          onShowMap={venues.length > 1 ? () => setSelectedId(venue.id) : undefined}
        />
      ))}
      <Text fontSize={13} color="$muted" testID="club-venue-address">
        {parts.join(', ')}
      </Text>
      <MapEmbed query={mapQuery} />
    </YStack>
  );
}
