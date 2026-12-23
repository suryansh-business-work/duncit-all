import { LinearProgress, Stack, Typography } from '@mui/material';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import { VENUE_FEEDBACK_LIMITS } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { DuncitRating } from '../venue-feedback/queries';

interface Props {
  distribution: DuncitRating['distribution'];
  /** Every Duncit rating counted; above zero whenever the bars are drawn. */
  total: number;
}

const STARS = Array.from(
  { length: VENUE_FEEDBACK_LIMITS.starMax - VENUE_FEEDBACK_LIMITS.starMin + 1 },
  (_unused, index) => VENUE_FEEDBACK_LIMITS.starMax - index,
);

/** How the Duncit ratings spread over 5 to 1 stars; a star nobody gave reads as an empty bar. */
export default function DuncitRatingBars({ distribution, total }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.5} data-testid="venue-duncit-rating-bars">
      {STARS.map((stars) => {
        const count = distribution.find((row) => row.stars === stars)?.count ?? 0;
        return (
          <Stack key={stars} direction="row" spacing={1} sx={{ alignItems: 'center' }} data-testid={`venue-duncit-rating-bar-${stars}`}>
            <Typography variant="caption" aria-hidden sx={{ minWidth: 12, textAlign: 'end' }}>
              {stars}
            </Typography>
            <StarRoundedIcon fontSize="inherit" aria-hidden sx={{ color: 'warning.main' }} />
            <LinearProgress
              variant="determinate"
              value={Math.round((count * 100) / total)}
              aria-label={t('venueFeedback.form.star', { vars: { count: String(stars) } })}
              sx={{ flex: 1, height: 6, borderRadius: 1 }}
            />
            <Typography variant="caption" sx={{ minWidth: 24, color: 'text.secondary' }}>
              {count}
            </Typography>
          </Stack>
        );
      })}
    </Stack>
  );
}
