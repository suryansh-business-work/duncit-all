import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import type { VenueReplyStyle } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { useReread } from '../../common/host';
import LoadState from '../../common/LoadState';
import { useReputationCopy } from '../copy';
import { GOOGLE_REVIEWS } from '../reputation.documents';
import ReviewCard from './ReviewCard';
import type { ReviewFilter } from './ReviewFilters';

interface Props {
  venueId: string;
  /** Google's page token; null for the first page. */
  token: string | null;
  filter: ReviewFilter;
  ai: boolean;
  style: VenueReplyStyle;
  /** The last page read: it offers Show more while Google has another. */
  last: boolean;
  onMore: (nextToken: string) => void;
}

/** One page of Google reviews. */
export default function ReviewPage({ venueId, token, filter, ai, style, last, onMore }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const reread = useReread();
  const variables = { venue_id: venueId, page_token: token, unanswered_only: filter.unanswered, rating: filter.rating ? Number(filter.rating) : null };
  const { data, error, refetch } = useQuery(GOOGLE_REVIEWS, { variables });
  const page = data?.venueGoogleReviews;
  const next = last ? page?.next_page_token : null;
  return (
    <LoadState loading={!page} error={page ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'reputation.reviews')} testId="reputation-reviews-page">
      <Stack spacing={1.5}>
        {page?.reviews.length === 0 && token === null ? <Typography variant="body2">{t('venueReputation.reviews.empty')}</Typography> : null}
        {page?.reviews.map((review) => (
          <ReviewCard key={review.name} venueId={venueId} review={review} ai={ai} style={style} />
        ))}
        {next ? (
          <DuncitButton variant="outlined" onClick={() => onMore(next)} sx={{ alignSelf: 'center' }} data-testid="reputation-reviews-more">
            {t('venueReputation.reviews.loadMore')}
          </DuncitButton>
        ) : null}
      </Stack>
    </LoadState>
  );
}
