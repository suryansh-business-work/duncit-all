import { LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamScrollBand } from '@duncit/gql-types';
import { asCount, asShare } from '../common/format';

/** How far down the page sessions got: one bar per band, the share that reached it. */
export default function ScrollDepth({ bands }: Readonly<{ bands: readonly ClickstreamScrollBand[] }>) {
  const { t } = useTranslation();
  if (bands.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" data-testid="clickstream-scroll-empty">
        {t('analytics.clickstream.heatmaps.noScroll')}
      </Typography>
    );
  }
  return (
    <Stack spacing={1} data-testid="clickstream-scroll" aria-label={t('analytics.clickstream.heatmaps.scrollDepth')} role="list">
      {bands.map((band) => (
        <Stack key={band.band} spacing={0.5} role="listitem">
          <Typography variant="caption">
            {t('analytics.clickstream.heatmaps.band', {
              vars: { band: band.band + 1, share: asShare(band.reached_share), sessions: asCount(band.sessions) },
            })}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={Math.round(band.reached_share * 100)}
            aria-label={t('analytics.clickstream.heatmaps.bandLabel', { vars: { band: band.band + 1 } })}
          />
        </Stack>
      ))}
    </Stack>
  );
}
