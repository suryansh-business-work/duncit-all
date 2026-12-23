import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import type { VenueReplyStyle } from '@duncit/gql-types';
import { useReputationCopy } from '../copy';
import GooglePanel from '../google/GooglePanel';
import { GOOGLE_STATUS } from '../reputation.documents';
import { showsGoogleNumbers } from '../reputation.rules';
import type { SectionProps } from '../section.types';
import ReviewFilters, { type ReviewFilter } from './ReviewFilters';
import ReviewPage from './ReviewPage';

/**
 * The venue's Google reviews, read live from Google: filters, one page at a
 * time with Show more, and on each review the owner's reply (written, or
 * drafted with AI) that waits for approval before it goes to Google.
 */
export default function ReviewsTab({ venueId, settings, ai }: Readonly<SectionProps>) {
  const { t } = useReputationCopy();
  const { data } = useQuery(GOOGLE_STATUS, { variables: { venue_id: venueId } });
  const status = data?.venueGoogleStatus;
  const [filter, setFilter] = useState<ReviewFilter>({ unanswered: false, rating: '' });
  const [style, setStyle] = useState<VenueReplyStyle>(settings.reply_style);
  // The page tokens read so far; a new filter starts again from the first page.
  const [tokens, setTokens] = useState<(string | null)[]>([null]);
  const ready = status ? showsGoogleNumbers(status.state) && status.location_chosen : false;
  const refilter = (next: ReviewFilter) => {
    setFilter(next);
    setTokens([null]);
  };
  return (
    <Stack spacing={2} data-testid="reputation-reviews">
      <GooglePanel venueId={venueId} />
      {status && !ready ? (
        <Alert severity="info" data-testid="reputation-reviews-not-connected">
          {t('venueReputation.reviews.notConnected')}
        </Alert>
      ) : null}
      {ready ? (
        <>
          <ReviewFilters filter={filter} onFilter={refilter} ai={ai} style={style} onStyle={setStyle} />
          {tokens.map((token, index) => (
            <ReviewPage
              key={token ?? 'first'}
              venueId={venueId}
              token={token}
              filter={filter}
              ai={ai}
              style={style}
              last={index === tokens.length - 1}
              onMore={(next) => setTokens((read) => [...read, next])}
            />
          ))}
        </>
      ) : null}
    </Stack>
  );
}
