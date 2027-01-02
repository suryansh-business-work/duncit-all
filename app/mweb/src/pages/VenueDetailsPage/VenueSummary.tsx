import { useQuery } from '@apollo/client/react';
import StarIcon from '@mui/icons-material/StarRounded';
import StorefrontIcon from '@mui/icons-material/StorefrontOutlined';
import { Chip, Stack, Typography } from '@mui/material';
import { formatFoodRating } from '@duncit/utils';
import TwoToneHeading from '../../components/TwoToneHeading';
import { useTranslation } from '../../i18n/useTranslation';
import { VENUE_CHIP_SX } from '../venues-page/VenueInfoSections';
import { VENUE_DUNCIT_RATING, type VenueDuncitRatingData, type VenueDuncitRatingVars } from '../venue-feedback/queries';
import type { PublicVenue } from './queries';

/** What the venue is: its type, Duncit rating and tags, then the name and the
 * description. Native twin: details/venue/VenueSummary. */
export default function VenueSummary({ venue }: Readonly<{ venue: PublicVenue }>) {
  const { t } = useTranslation();
  // The same query the rating card further down reads — answered once.
  const { data } = useQuery<VenueDuncitRatingData, VenueDuncitRatingVars>(VENUE_DUNCIT_RATING, {
    variables: { venue_id: venue.id },
  });
  const rating = data?.venueDuncitRating;

  return (
    <Stack spacing={1.25} data-testid="venue-summary">
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {venue.venue_type && <Chip icon={<StorefrontIcon />} label={venue.venue_type} sx={VENUE_CHIP_SX} />}
        {rating && rating.count > 0 && (
          <Chip
            data-testid="venue-summary-rating"
            icon={<StarIcon />}
            label={`${formatFoodRating(rating.average)} · ${t('mweb.clubDetails.ratings', { count: rating.count })}`}
            sx={VENUE_CHIP_SX}
          />
        )}
        {venue.tags?.map((tag) => <Chip key={tag} label={tag} sx={VENUE_CHIP_SX} />)}
      </Stack>
      {/* eslint-disable-next-line jsx-a11y/heading-has-content -- false positive: TwoToneHeading renders its lead prop as the heading text */}
      <TwoToneHeading lead={venue.venue_name} component="h2" />
      {venue.description && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {venue.description}
        </Typography>
      )}
    </Stack>
  );
}
