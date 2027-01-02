import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import {
  venueCardFacts,
  venueImages,
  type VenueCardFact,
  type VenueHostTerms,
} from '@duncit/utils';

import { ImagePill } from '@/components/home/PodCardParts';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { PublicVenue } from '@/hooks/useHostsVenues';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { VenueCardMedia } from './VenueCardMedia';
import { VenueCardTerms } from './VenueCardTerms';
import { VenueFitsBadge } from './VenueFits';

/** The Venues tab lists venues from a query that does not select the location id. */
type CardVenue = Omit<PublicVenue, 'location_id'>;

/** Compact venue label "City · State" from the optional location fields. */
export function venueLocation(venue: CardVenue): string {
  return [venue.locality, venue.city, venue.state].filter(Boolean).join(' · ');
}

const FACT_ICON: Record<
  VenueCardFact['key'],
  'people-outline' | 'check-circle-outline' | 'groups'
> = { capacity: 'people-outline', amenity: 'check-circle-outline', pods: 'groups' };

export interface VenueCardProps {
  venue: CardVenue;
  onOpen: () => void;
  /** A host's view: the venue's minimums under its name. */
  terms?: VenueHostTerms;
}

/** A venue on the Venues list: its photos edge to edge with the type on them,
 * the name and locality, its facts, and for a host the venue's minimums and a
 * green "Fits your category". RN twin of mWeb's VenueExploreCard. */
export function VenueCard({ venue, onOpen, terms }: Readonly<VenueCardProps>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const location = venueLocation(venue);
  const facts = venueCardFacts(venue, t);
  const label = [venue.venue_name, venue.venue_type, location, ...facts.map((fact) => fact.text)]
    .filter(Boolean)
    .join(', ');

  return (
    <SurfaceCard
      testID={`venue-card-${venue.id}`}
      padding={0}
      borderRadius={radii.xs}
      overflow="hidden"
    >
      {/* The slider owns its own taps (the arrows must not navigate), so the
          card is not one big pressable any more — the photo and the name block
          each open the venue themselves. mWeb twin does the same. */}
      <YStack>
        <VenueCardMedia images={venueImages(venue)} venueName={venue.venue_name} onOpen={onOpen} />
        {venue.venue_type ? <ImagePill label={venue.venue_type} maxWidth={240} /> : null}
      </YStack>
      <YStack
        role="button"
        tabIndex={0}
        aria-label={label}
        onPress={onOpen}
        pressStyle={PRESS_STYLE.surface}
        padding={16}
        gap={4}
      >
        <Text fontSize={18} lineHeight={26} fontWeight="700" color="$color" numberOfLines={1}>
          {venue.venue_name}
        </Text>
        {location ? (
          <Text fontSize={13} color="$muted" numberOfLines={1}>
            {location}
          </Text>
        ) : null}
        {facts.length > 0 ? (
          <XStack
            testID={`venue-card-facts-${venue.id}`}
            flexWrap="wrap"
            columnGap={16}
            rowGap={4}
            paddingTop={8}
          >
            {facts.map((fact) => (
              <XStack key={fact.key} alignItems="center" gap={6}>
                <MaterialIcons name={FACT_ICON[fact.key]} size={18} color={accent} aria-hidden />
                <Text fontSize={13} color="$color">
                  {fact.text}
                </Text>
              </XStack>
            ))}
          </XStack>
        ) : null}
        {terms?.suits_host ? <VenueFitsBadge venueId={venue.id} /> : null}
        <VenueCardTerms venueId={venue.id} terms={terms} />
      </YStack>
    </SurfaceCard>
  );
}
