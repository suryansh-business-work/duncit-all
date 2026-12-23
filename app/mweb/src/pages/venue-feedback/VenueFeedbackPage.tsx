import { useEffect, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Skeleton, Stack } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineRounded';
import EventAvailableIcon from '@mui/icons-material/EventAvailableOutlined';
import { logs } from '@duncit/logs';
import { VENUE_FEEDBACK_WINDOW_DAYS } from '@duncit/utils';
import { useEntityPageMeta } from '../../app/pageMeta';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/PageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import FeedbackVisitForm from './FeedbackVisitForm';
import { VENUE_FEEDBACK_HISTORY_PATH } from './paths';
import { MY_VENUE_FEEDBACK, type MyVenueFeedbackData, type MyVenueFeedbackVars } from './queries';

/**
 * Duncit feedback on a venue (/venue/:venueId/feedback), signed in. Only a
 * visit Duncit saw happen can be rated — a pod here the person checked in to,
 * within the feedback window — so someone without one is told how to get one.
 */
export default function VenueFeedbackPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { venueId = '' } = useParams();
  const { data, loading, error, refetch } = useQuery<MyVenueFeedbackData, MyVenueFeedbackVars>(MY_VENUE_FEEDBACK, {
    variables: { venue_id: venueId },
    skip: !venueId,
    fetchPolicy: 'cache-and-network',
  });
  const mine = data?.myVenueFeedback;
  useEntityPageMeta(t('venueFeedback.form.title'));

  useEffect(() => {
    if (error) logs.mWeb.warn('venueFeedback', 'load', { error, venueId });
  }, [error, venueId]);

  const reload = () => {
    // A failed re-read comes back through `error`; the form keeps what was sent.
    refetch().catch((reloadError: unknown) => logs.mWeb.warn('venueFeedback', 'reload', { error: reloadError, venueId }));
  };

  let body: ReactNode;
  if (mine && mine.eligible.length > 0) {
    body = <FeedbackVisitForm venueId={venueId} mine={mine} onSent={reload} />;
  } else if (mine) {
    const hasGiven = mine.given.length > 0;
    body = (
      <EmptyState
        testId="venue-feedback-not-eligible"
        icon={<EventAvailableIcon />}
        title={t('venueFeedback.form.notEligible')}
        hint={t('venueFeedback.form.window', { vars: { days: String(VENUE_FEEDBACK_WINDOW_DAYS) } })}
        actionLabel={hasGiven ? t('venueFeedback.history.title') : undefined}
        onAction={hasGiven ? () => navigate(VENUE_FEEDBACK_HISTORY_PATH) : undefined}
      />
    );
  } else if (loading) {
    body = <Skeleton variant="rounded" height={420} role="progressbar" aria-label={t('mweb.a11y.loading')} data-testid="venue-feedback-loading" />;
  } else {
    body = (
      <EmptyState
        testId="venue-feedback-load-failed"
        icon={<ErrorOutlineIcon />}
        title={t('venueFeedback.errors.boundary')}
        actionLabel={t('mweb.ordersHistory.retry')}
        onAction={reload}
      />
    );
  }

  return (
    <Stack spacing={2} sx={{ py: 0.5, pb: 4 }} data-testid="venue-feedback-screen">
      <PageHeader testId="venue-feedback-header" title={t('venueFeedback.form.title')} onBack={() => navigate(-1)} />
      {body}
    </Stack>
  );
}
