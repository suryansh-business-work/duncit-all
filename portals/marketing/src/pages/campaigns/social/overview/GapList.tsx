import { Box, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { metricLabel } from '../social-copy';
import type { Gap } from './figures';

/** The figures that are not there, with why: a figure nobody gave is never a zero. */
export default function GapList({ gaps }: Readonly<{ gaps: readonly Gap[] }>) {
  const { t } = useTranslation();
  if (gaps.length === 0) return null;
  return (
    <Box data-testid="social-gaps">
      <Typography variant="subtitle2" component="h3">
        {t('marketing.campaigns.social.figure.none')}
      </Typography>
      <Box component="ul" sx={{ m: 0, pl: 2, typography: 'body2', color: 'text.secondary' }}>
        {gaps.map(({ why, metrics }) => (
          <li key={why}>{`${metrics.map((metric) => metricLabel(t, metric)).join(', ')}: ${why}`}</li>
        ))}
      </Box>
    </Box>
  );
}
