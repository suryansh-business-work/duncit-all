import { Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useReputationCopy } from '../copy';
import type { Dashboard } from '../reputation.documents';
import { ratingText, showsGoogleNumbers } from '../reputation.rules';
import Panel from '../Panel';

interface Props {
  feedback: Pick<Dashboard['feedback'], 'count' | 'average'>;
  google: Dashboard['google'];
}

/** Duncit's rating and Google's, each on its own card: they come from different people and are never added together. */
export default function RatingCards({ feedback, google }: Readonly<Props>) {
  const { t } = useReputationCopy();
  const { formatDate } = useDateFormat({ timeZoneAware: true });
  const googleRating = showsGoogleNumbers(google.state) ? google.google_rating : null;
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ '& > *': { flex: 1 } }}>
      <Panel title={t('venueReputation.overview.duncitRating')} testId="reputation-duncit-rating">
        {feedback.count > 0 ? (
          <Stack spacing={0.5}>
            <Typography variant="h4" component="p">
              {ratingText(t, feedback.average)}
            </Typography>
            <Typography variant="body2">{t('venueReputation.overview.duncitCount', { vars: { count: feedback.count } })}</Typography>
          </Stack>
        ) : (
          <Typography variant="body2">{t('venueReputation.overview.duncitNone')}</Typography>
        )}
      </Panel>
      <Panel title={t('venueReputation.overview.googleRating')} testId="reputation-google-rating">
        {googleRating == null ? (
          <Typography variant="body2">{t('venueReputation.overview.googleHidden')}</Typography>
        ) : (
          <Stack spacing={0.5}>
            <Typography variant="h4" component="p">
              {ratingText(t, googleRating)}
            </Typography>
            <Typography variant="body2">{t('venueReputation.overview.googleCount', { vars: { count: google.google_review_count ?? 0 } })}</Typography>
            {google.metrics_at ? (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('venueReputation.overview.metricsAt', { vars: { date: formatDate(google.metrics_at) } })}
              </Typography>
            ) : null}
          </Stack>
        )}
      </Panel>
    </Stack>
  );
}
