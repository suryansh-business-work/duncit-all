import { Text, XStack, YStack } from 'tamagui';
import { formatFoodRating } from '@duncit/utils';

import { TwoToneHeading } from '@/components/TwoToneHeading';
import type { PublicVenueDetails } from '@/hooks/useHostsVenues';
import { useTranslation } from '@/hooks/useTranslation';
import type { VenueDuncitRating } from '@/hooks/useVenueFeedback';

import { VenueChip } from './VenueChip';

type Props = Readonly<{
  venue: PublicVenueDetails;
  /** Read once by the rating card further down. */
  rating: VenueDuncitRating | null;
}>;

/** What the venue is: its type, Duncit rating and tags, then the name and the
 * description. mWeb twin: VenueDetailsPage/VenueSummary. */
export function VenueSummary({ venue, rating }: Props) {
  const { t } = useTranslation();
  return (
    <YStack testID="venue-summary" gap={10}>
      <XStack flexWrap="wrap" gap={8}>
        {venue.venue_type ? <VenueChip icon="storefront" label={venue.venue_type} /> : null}
        {rating && rating.count > 0 ? (
          <VenueChip
            testID="venue-summary-rating"
            icon="star"
            label={`${formatFoodRating(rating.average)} · ${t('mweb.clubDetails.ratings', { count: rating.count })}`}
          />
        ) : null}
        {(venue.tags ?? []).map((tag) => (
          <VenueChip key={tag} label={tag} />
        ))}
      </XStack>
      <TwoToneHeading lead={venue.venue_name} />
      {venue.description ? (
        <Text fontSize={14} color="$muted" lineHeight={20}>
          {venue.description}
        </Text>
      ) : null}
    </YStack>
  );
}
