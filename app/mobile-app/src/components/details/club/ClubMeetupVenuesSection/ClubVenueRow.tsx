import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import type { ClubDetail } from '@/hooks/useDetails';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

export type ClubVenue = ClubDetail['matched_venues'][number];

const PHOTO = { width: 72, height: 56, borderRadius: radii.xs } as const;

interface Props {
  venue: ClubVenue;
  distance: string | null;
  selected: boolean;
  onOpen: () => void;
  /** Absent when there is only one venue, whose map is already the one shown. */
  onShowMap?: () => void;
}

/** One place the club meets: photo, name, type and area. The row opens the venue.
 * mWeb twin: ClubVenueRow. */
export function ClubVenueRow({ venue, distance, selected, onOpen, onShowMap }: Readonly<Props>) {
  const { t } = useTranslation();
  const { accent, muted } = useThemeColors();
  const place = [venue.venue_type, venue.locality || venue.city, distance]
    .filter(Boolean)
    .join(' · ');

  return (
    <XStack testID={`club-venue-card-${venue.id}`} alignItems="center" gap={8}>
      <XStack
        testID={`club-venue-details-${venue.id}`}
        role="button"
        tabIndex={0}
        aria-label={`${venue.venue_name}, ${place}`}
        onPress={onOpen}
        flex={1}
        minWidth={0}
        alignItems="center"
        gap={12}
        pressStyle={PRESS_STYLE.row}
      >
        {venue.cover_image_url ? (
          <AppImage source={{ uri: venue.cover_image_url }} style={PHOTO} resizeMode="cover" />
        ) : (
          <YStack {...PHOTO} alignItems="center" justifyContent="center" backgroundColor="$soft">
            <MaterialIcons name="storefront" size={24} color={accent} />
          </YStack>
        )}
        <YStack flex={1} minWidth={0} gap={2}>
          <Text fontSize={15} fontWeight="700" color="$color" numberOfLines={1}>
            {venue.venue_name}
          </Text>
          <Text fontSize={13} color="$muted" numberOfLines={1}>
            {place}
          </Text>
        </YStack>
        {onShowMap ? null : <MaterialIcons name="chevron-right" size={22} color={muted} />}
      </XStack>
      {onShowMap ? (
        <XStack
          testID={`club-venue-map-${venue.id}`}
          role="button"
          tabIndex={0}
          aria-label={t('mweb.clubDetails.showOnMap', { vars: { name: venue.venue_name } })}
          aria-selected={selected}
          onPress={onShowMap}
          width={44}
          height={44}
          alignItems="center"
          justifyContent="center"
          pressStyle={PRESS_STYLE.ghost}
        >
          <MaterialIcons name="map" size={22} color={selected ? accent : muted} />
        </XStack>
      ) : null}
    </XStack>
  );
}
