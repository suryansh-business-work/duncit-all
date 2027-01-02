import { useEffect, type ReactNode } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Divider, Link, Rating, Skeleton, Stack, Typography } from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineRounded';
import RateReviewIcon from '@mui/icons-material/RateReviewOutlined';
import { logs } from '@duncit/logs';
import { useEntityPageMeta } from '../../app/pageMeta';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/PageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import { useDateFormat } from '../../utils/dateFormat';
import { venueUrl } from '../../utils/seoUrls';
import { MY_VENUE_FEEDBACK_HISTORY, type MyVenueFeedbackHistoryData } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Your venue feedback (/venue-feedback), signed in: every Duncit feedback the
 * person gave, newest first as the server sends it, each with a way back to
 * its venue (where it can be edited while the visit is still open).
 */
export default function VenueFeedbackHistoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { formatDateTime } = useDateFormat();
  const { data, loading, error, refetch } = useQuery<MyVenueFeedbackHistoryData>(MY_VENUE_FEEDBACK_HISTORY, {
    fetchPolicy: 'cache-and-network',
  });
  const rows = data?.myVenueFeedbackHistory;
  useEntityPageMeta(t('venueFeedback.history.title'));

  useEffect(() => {
    if (error) logs.mWeb.warn('venueFeedback', 'history', { error });
  }, [error]);

  let body: ReactNode;
  if (rows && rows.length > 0) {
    body = (
      <Stack component="ul" divider={<Divider />} sx={{ ...SURFACE_SX, listStyle: 'none', m: 0, p: 0, ...RISE_CHILDREN_SX }} data-testid="venue-feedback-history-list">
        {rows.map((row) => (
          <Stack component="li" key={row.id} spacing={0.75} sx={{ p: 2 }} data-testid={`venue-feedback-history-${row.id}`}>
            <Rating
              readOnly
              size="small"
              value={row.overall}
              getLabelText={(stars: number) => t('venueFeedback.form.star', { vars: { count: String(stars) } })}
            />
            {row.comment && <Typography variant="body2">{row.comment}</Typography>}
            {row.created_at && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {formatDateTime(row.created_at)}
              </Typography>
            )}
            <Link component={RouterLink} to={venueUrl(row.venue_id)} variant="body2" data-testid={`venue-feedback-history-open-${row.id}`}>
              {t('venueFeedback.history.open')}
            </Link>
          </Stack>
        ))}
      </Stack>
    );
  } else if (rows) {
    body = <EmptyState testId="venue-feedback-history-empty" icon={<RateReviewIcon />} title={t('venueFeedback.history.empty')} />;
  } else if (loading) {
    body = <Skeleton variant="rounded" height={240} role="progressbar" aria-label={t('mweb.a11y.loading')} data-testid="venue-feedback-history-loading" />;
  } else {
    body = (
      <EmptyState
        testId="venue-feedback-history-failed"
        icon={<ErrorOutlineIcon />}
        title={t('venueFeedback.errors.boundary')}
        actionLabel={t('mweb.ordersHistory.retry')}
        onAction={() => {
          // A failed retry comes back through `error`, drawn here again.
          refetch().catch((retryError: unknown) => logs.mWeb.warn('venueFeedback', 'historyRetry', { error: retryError }));
        }}
      />
    );
  }

  return (
    <Stack spacing={2} sx={{ py: 0.5, pb: 4 }} data-testid="venue-feedback-history-screen">
      <PageHeader testId="venue-feedback-history-header" title={t('venueFeedback.history.title')} onBack={() => navigate(-1)} />
      {body}
    </Stack>
  );
}
