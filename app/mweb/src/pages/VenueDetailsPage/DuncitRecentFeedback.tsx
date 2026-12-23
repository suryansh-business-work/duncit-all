import { Chip, Divider, Rating, Stack, Typography } from '@mui/material';
import { venueFeedbackTagKey } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import type { DuncitRating } from '../venue-feedback/queries';

/**
 * The newest Duncit feedback on the venue: stars, the guest's words and quick
 * notes. A note this build does not know is shown as it was stored.
 */
export default function DuncitRecentFeedback({ recent }: Readonly<{ recent: DuncitRating['recent'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return (
    <Stack spacing={1} data-testid="venue-duncit-rating-recent">
      <Typography component="h3" variant="body2" sx={{ fontWeight: 600 }}>
        {t('venueFeedback.rating.recent')}
      </Typography>
      <Stack component="ul" divider={<Divider />} spacing={1} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {recent.map((row) => (
          <Stack component="li" key={row.id} spacing={0.5} data-testid={`venue-duncit-rating-recent-${row.id}`}>
            <Rating
              readOnly
              size="small"
              value={row.overall}
              getLabelText={(stars: number) => t('venueFeedback.form.star', { vars: { count: String(stars) } })}
            />
            {row.comment && <Typography variant="body2">{row.comment}</Typography>}
            {row.tags.length > 0 && (
              <Stack direction="row" useFlexGap spacing={0.5} sx={{ flexWrap: 'wrap' }}>
                {row.tags.map((tag) => {
                  const key = venueFeedbackTagKey(tag);
                  return <Chip key={tag} size="small" variant="outlined" label={key ? t(key) : tag} />;
                })}
              </Stack>
            )}
            {row.created_at && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {formatDateTime(row.created_at)}
              </Typography>
            )}
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
