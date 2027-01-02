import { useEffect, useMemo, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Box, Skeleton, Stack, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineRounded';
import StorefrontIcon from '@mui/icons-material/StorefrontOutlined';
import { radii } from '@duncit/auth-tokens';
import type { VenueReviewTarget } from '@duncit/gql-types';
import { logs } from '@duncit/logs';
import { firstGraphQLError } from '@duncit/utils';
import { useEntityPageMeta } from '../../app/pageMeta';
import EmptyState from '../../components/EmptyState';
import { useTranslation } from '../../i18n/useTranslation';
import { venueFeedbackPath } from './paths';
import {
  RECORD_VENUE_REVIEW_CLICK,
  VENUE_REVIEW_LANDING,
  type RecordVenueReviewClickVars,
  type VenueReviewLandingData,
  type VenueReviewLandingVars,
} from './queries';
import ReviewChoices from './ReviewChoices';
import { hasSession } from './session';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** The answers that mean "this link does not open a venue" rather than "try again". */
const DEAD_LINK_CODES = new Set(['NOT_FOUND', 'BAD_USER_INPUT', 'FORBIDDEN']);

/**
 * What a review QR opens (/review/:venueId?src=…&ref=…), public. The server
 * counts the scan when it answers, so the page asks once. Every scanner gets
 * both choices: Google's own review page, and Duncit feedback (which asks to
 * sign in, then comes back to the form).
 */
export default function VenueReviewLandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { venueId = '' } = useParams();
  const [params] = useSearchParams();
  const src = params.get('src');
  const signedIn = useMemo(() => hasSession(), []);
  const { data, loading, error, refetch } = useQuery<VenueReviewLandingData, VenueReviewLandingVars>(VENUE_REVIEW_LANDING, {
    variables: { venue_id: venueId, src, ref: params.get('ref') },
    skip: !venueId,
  });
  const [record] = useMutation<{ recordVenueReviewClick: boolean }, RecordVenueReviewClickVars>(RECORD_VENUE_REVIEW_CLICK);
  const landing = data?.venueReviewLanding;
  useEntityPageMeta(landing?.venue_name);

  useEffect(() => {
    if (error) logs.mWeb.warn('venueFeedback', 'landing', { error, venueId });
  }, [error, venueId]);

  // Counted, never awaited: a lost count must not stand between the guest and the page they chose.
  const count = (target: VenueReviewTarget) => {
    record({ variables: { venue_id: venueId, target, src } }).catch((clickError: unknown) =>
      logs.mWeb.warn('venueFeedback', 'recordClick', { error: clickError, venueId, target }),
    );
  };

  const openGoogle = (url: string) => {
    count('GOOGLE');
    globalThis.window.open(url, '_blank', 'noopener');
  };

  // The form's route is signed in: a signed-out guest goes through sign-in and lands back on it.
  const giveFeedback = () => {
    count('FEEDBACK');
    navigate(venueFeedbackPath(venueId));
  };

  const retry = () => {
    // A failed retry comes back through `error`, drawn below.
    refetch().catch((retryError: unknown) => logs.mWeb.warn('venueFeedback', 'landingRetry', { error: retryError, venueId }));
  };

  let body: ReactNode;
  if (loading) {
    body = <Skeleton variant="rounded" height={320} role="progressbar" aria-label={t('mweb.a11y.loading')} data-testid="review-landing-loading" />;
  } else if (landing) {
    body = (
      <>
        {landing.cover_image_url && (
          <Box
            component="img"
            src={landing.cover_image_url}
            alt=""
            data-testid="review-landing-cover"
            sx={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', borderRadius: `${radii.xs}px`, display: 'block' }}
          />
        )}
        <Stack spacing={1}>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }} data-testid="review-landing-title">
            {t('venueFeedback.landing.title', { vars: { venue: landing.venue_name } })}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('venueFeedback.landing.intro')}
          </Typography>
        </Stack>
        <ReviewChoices googleReviewUrl={landing.google_review_url} signedIn={signedIn} onGoogle={openGoogle} onFeedback={giveFeedback} />
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="review-landing-not-endorsed">
          {t('venueFeedback.landing.notEndorsed')}
        </Typography>
      </>
    );
  } else if (error && !DEAD_LINK_CODES.has(String(firstGraphQLError(error)?.extensions?.code ?? ''))) {
    body = (
      <EmptyState
        testId="review-landing-failed"
        icon={<ErrorOutlineIcon />}
        title={t('venueFeedback.errors.boundary')}
        actionLabel={t('mweb.ordersHistory.retry')}
        onAction={retry}
      />
    );
  } else {
    body = <EmptyState testId="review-landing-not-found" icon={<StorefrontIcon />} title={t('venueFeedback.landing.notFound')} />;
  }

  return (
    <Stack spacing={2.5} sx={{ py: 0.5, pb: 4, ...RISE_CHILDREN_SX }} data-testid="review-landing-screen">
      {body}
    </Stack>
  );
}
