import { Box, Button, Chip, LinearProgress, Stack, Typography } from '@mui/material';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useTranslation } from '@duncit/shell';
import SectionCard from '../../venues/detail/SectionCard';
import { fmtWhen } from '../monitoring/queries';
import type { HostVenueReview } from './queries';
import { GOOGLE_TONE, confidenceText, googleLabel } from './values';

interface Props {
  review: HostVenueReview;
  rechecking: boolean;
  onRecheck: () => void;
}

/** The two automated checks. Both are advice: the reviewer decides. */
export default function HostVenueChecksCard({ review, rechecking, onRecheck }: Readonly<Props>) {
  const { t } = useTranslation();
  const { ai_confidence: confidence, google_status: google } = review.row;

  return (
    <SectionCard icon={<FactCheckIcon color="primary" />} title={t('admin.hostVenueReviews.checks')}>
      <Stack spacing={2}>
        <Box>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">{t('admin.hostVenueReviews.aiConfidence')}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }} data-testid="ai-confidence">
              {confidenceText(confidence, t)}
            </Typography>
          </Stack>
          {confidence === null ? null : (
            <LinearProgress variant="determinate" value={confidence} aria-label={t('admin.hostVenueReviews.aiConfidence')} />
          )}
          <Typography variant="body2" sx={{ mt: 1 }}>
            {review.ai_summary}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
            {t('admin.hostVenueReviews.aiAdvisory')} {fmtWhen(review.ai_checked_at)}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="body2">{t('admin.hostVenueReviews.colGoogle')}</Typography>
          <Chip size="small" label={googleLabel(google, t)} color={google ? GOOGLE_TONE[google] : 'default'} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {fmtWhen(review.google_checked_at)}
          </Typography>
        </Stack>
        <Box>
          <Button size="small" startIcon={<RefreshIcon />} onClick={onRecheck} disabled={rechecking}>
            {rechecking ? t('admin.hostVenueReviews.rechecking') : t('admin.hostVenueReviews.recheck')}
          </Button>
        </Box>
      </Stack>
    </SectionCard>
  );
}
