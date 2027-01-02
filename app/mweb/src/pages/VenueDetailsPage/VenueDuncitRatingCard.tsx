import { useEffect } from 'react';
import { Link as RouterLink } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Rating, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import { formatFoodRating } from '@duncit/utils';
import ErrorBoundary from '../../components/ErrorBoundary';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { venueFeedbackPath } from '../venue-feedback/paths';
import { VENUE_DUNCIT_RATING, type VenueDuncitRatingData, type VenueDuncitRatingVars } from '../venue-feedback/queries';
import DuncitRatingBars from './DuncitRatingBars';
import DuncitRecentFeedback from './DuncitRecentFeedback';

const TITLE_ID = 'venue-duncit-rating-title';

/**
 * The venue's Duncit rating: Duncit guests' feedback and food-order ratings,
 * never Google's (the card says so). While it cannot be read the card stays
 * away, like the food rating badge — it is never in the way of the page.
 * The food rating badge on the menu keeps its own number.
 */
function Card({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const { data, error } = useQuery<VenueDuncitRatingData, VenueDuncitRatingVars>(VENUE_DUNCIT_RATING, {
    variables: { venue_id: venueId },
  });

  useEffect(() => {
    if (error) logs.mWeb.warn('venueFeedback', 'duncitRating', { error, venueId });
  }, [error, venueId]);

  const rating = data?.venueDuncitRating;
  if (!rating) return null;
  // One decimal, the way every Duncit rating reads.
  const average = formatFoodRating(rating.average);

  return (
    <Stack component="section" aria-labelledby={TITLE_ID} spacing={1.5} sx={{ ...SURFACE_SX, p: 2 }} data-testid="venue-duncit-rating">
      <Typography id={TITLE_ID} component="h2" sx={{ fontSize: '1.1875rem', fontWeight: 700 }}>
        {t('venueFeedback.rating.title')}
      </Typography>
      {rating.count > 0 ? (
        <>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Typography aria-hidden sx={{ fontSize: '2rem', fontWeight: 700 }} data-testid="venue-duncit-rating-average">
              {average}
            </Typography>
            <Stack spacing={0.25}>
              <Rating readOnly precision={0.1} value={rating.average} getLabelText={() => t('venueFeedback.form.star', { vars: { count: average } })} />
              <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="venue-duncit-rating-count">
                {t('venueFeedback.rating.count', { vars: { count: String(rating.count) } })}
              </Typography>
            </Stack>
          </Stack>
          <DuncitRatingBars distribution={rating.distribution} total={rating.count} />
        </>
      ) : (
        <Typography variant="body2" data-testid="venue-duncit-rating-none">
          {t('venueFeedback.rating.none')}
        </Typography>
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="venue-duncit-rating-about">
        {t('venueFeedback.rating.about')}
      </Typography>
      {rating.recent.length > 0 && <DuncitRecentFeedback recent={rating.recent} />}
      <DuncitButton component={RouterLink} to={venueFeedbackPath(venueId)} variant="outlined" fullWidth data-testid="venue-duncit-rating-rate">
        {t('venueFeedback.rating.rate')}
      </DuncitButton>
    </Stack>
  );
}

/** Its own error boundary: a failure here never takes the venue page down. */
export default function VenueDuncitRatingCard({ venueId }: Readonly<{ venueId: string }>) {
  return (
    <ErrorBoundary>
      <Card venueId={venueId} />
    </ErrorBoundary>
  );
}
