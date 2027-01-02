import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Button, CircularProgress, Grid, Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import HostVenueChecksCard from './HostVenueChecksCard';
import HostVenueDecision from './HostVenueDecision';
import HostVenueGoogleCard from './HostVenueGoogleCard';
import HostVenueRounds from './HostVenueRounds';
import HostVenueSubmissionCard from './HostVenueSubmissionCard';
import { DECIDE_HOST_VENUE_REVIEW, HOST_VENUE_REVIEW, RECHECK_HOST_VENUE_REVIEW, type HostVenueReview } from './queries';

/** One request: what the host sent, what the checks say, and the decision. */
export default function HostVenueReviewPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const { data, loading, error } = useQuery<{ hostVenueReview: HostVenueReview }>(HOST_VENUE_REVIEW, {
    variables: { pod_doc_id: id },
    fetchPolicy: 'network-only',
  });
  const [decide, deciding] = useMutation<{ decideHostVenueReview: HostVenueReview }>(DECIDE_HOST_VENUE_REVIEW);
  const [recheck, rechecking] = useMutation<{ recheckHostVenueReview: HostVenueReview }>(RECHECK_HOST_VENUE_REVIEW);
  // The record as the last write answered it. The review has no id to normalise
  // by, so a write does not move the query's cached copy.
  const [written, setWritten] = useState<HostVenueReview | null>(null);
  const review = written ?? data?.hostVenueReview;
  const failure = error ?? deciding.error ?? rechecking.error;

  // A refused write is shown by the alert above the cards, from the mutation's own error.
  const shown = () => undefined;
  const onDecide = (approve: boolean, reasons: string[], reason: string | null) => {
    decide({ variables: { pod_doc_id: id, approve, reasons, reason } })
      .then((result) => setWritten(result.data?.decideHostVenueReview ?? null))
      .catch(shown);
  };
  const onRecheck = () => {
    recheck({ variables: { pod_doc_id: id } })
      .then((result) => setWritten(result.data?.recheckHostVenueReview ?? null))
      .catch(shown);
  };

  return (
    <Stack spacing={2.5}>
      <Box>
        <Button component={RouterLink} to="/host-venue-reviews" startIcon={<ArrowBackIcon />} size="small">
          {t('admin.hostVenueReviews.back')}
        </Button>
      </Box>
      <PageHeader title={review?.row.venue_name ?? t('admin.hostVenueReviews.title')} subtitle={review?.row.pod_title} />
      {failure ? <Alert severity="error">{failure.message}</Alert> : null}
      {loading && !review ? <CircularProgress aria-label={t('admin.hostVenueReviews.loading')} /> : null}
      {review ? (
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Stack spacing={2}>
              <HostVenueSubmissionCard review={review} />
              <HostVenueGoogleCard place={review.google_place} />
              <HostVenueRounds rounds={review.rounds} />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, md: 5 }}>
            <Stack spacing={2}>
              <HostVenueChecksCard review={review} rechecking={rechecking.loading} onRecheck={onRecheck} />
              <HostVenueDecision review={review} busy={deciding.loading} onDecide={onDecide} />
            </Stack>
          </Grid>
        </Grid>
      ) : null}
    </Stack>
  );
}
