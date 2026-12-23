import { useState } from 'react';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { ToggleRow } from '@/components/ToggleRow';
import type { VenueReplyStyle } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError, LoadStates } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import { DoneLine, HelpLine, StarFilter } from '../parts';
import {
  fetchGoogleReviews,
  useGoogleReviews,
  type GoogleReview,
  type GoogleReviewPage,
  type ReviewFilters,
} from '../useReputation';
import { ReviewCard } from './ReviewCard';

/** Whether AI may draft replies here, why not when the venue switched it off, and the venue's tone. */
export interface ReplyAi {
  on: boolean;
  off: boolean;
  style: VenueReplyStyle;
}

interface PageProps {
  venueId: string;
  filters: ReviewFilters;
  page: GoogleReviewPage;
  ai: ReplyAi;
  onPage: (next: GoogleReviewPage) => void;
  onDone: (message: string) => void;
}

/** The reviews read so far, and Show more while Google has another page. */
function ReviewPageView({ venueId, filters, page, ai, onPage, onDone }: Readonly<PageProps>) {
  const { t } = useTranslation();
  const more = useVenueSmartAction('loadMoreGoogleReviews', t('venueReputation.common.failed'));
  const token = page.next_page_token;

  const loadMore = async (pageToken: string) => {
    const next = await more.run(() => fetchGoogleReviews(venueId, filters, pageToken));
    if (next) onPage({ ...next, reviews: [...page.reviews, ...next.reviews] });
  };
  /** One review changed (a reply saved or removed): redraw it in place and say what happened. */
  const changed = (review: GoogleReview, message: string) => {
    onPage({
      ...page,
      reviews: page.reviews.map((each) => (each.name === review.name ? review : each)),
    });
    onDone(message);
  };

  return (
    <YStack gap={12}>
      {page.reviews.length === 0 ? (
        <HelpLine testID="reputation-reviews-empty" text={t('venueReputation.reviews.empty')} />
      ) : null}
      {page.reviews.map((review) => (
        <ReviewCard
          key={review.name}
          venueId={venueId}
          review={review}
          ai={ai}
          onChanged={changed}
        />
      ))}
      {token ? (
        <DuncitButton
          testID="reputation-reviews-more"
          label={t('venueReputation.reviews.loadMore')}
          variant="outline"
          loading={more.busy}
          disabled={more.busy}
          onPress={() => fireAndForget(loadMore(token))}
        />
      ) : null}
      <ActionError message={more.error} testID="reputation-reviews-more-error" />
    </YStack>
  );
}

/** The mapped location's Google reviews, filtered, a page at a time. */
export function ReviewList({ venueId, ai }: Readonly<{ venueId: string; ai: ReplyAi }>) {
  const { t } = useTranslation();
  const [filters, setFilters] = useState<ReviewFilters>({ unansweredOnly: false, rating: null });
  const [done, setDone] = useState<string | null>(null);
  const reviews = useGoogleReviews(venueId, filters);

  return (
    <YStack gap={12} testID="reputation-reviews">
      <ToggleRow
        testID="reputation-reviews-unanswered"
        label={t('venueReputation.reviews.unansweredOnly')}
        value={filters.unansweredOnly}
        onChange={(unansweredOnly) => setFilters((now) => ({ ...now, unansweredOnly }))}
      />
      <StarFilter
        testID="reputation-reviews-rating"
        label={t('venueReputation.reviews.rating')}
        allLabel={t('venueReputation.reviews.allRatings')}
        value={filters.rating}
        onChange={(rating) => setFilters((now) => ({ ...now, rating }))}
      />
      {ai.off ? (
        <HelpLine testID="reputation-reviews-ai-off" text={t('venueReputation.reviews.aiOff')} />
      ) : null}
      <DoneLine message={done} testID="reputation-reviews-done" />
      <LoadStates state={reviews} testID="reputation-reviews">
        {reviews.data ? (
          <ReviewPageView
            venueId={venueId}
            filters={filters}
            page={reviews.data}
            ai={ai}
            onPage={reviews.setData}
            onDone={setDone}
          />
        ) : null}
      </LoadStates>
    </YStack>
  );
}
