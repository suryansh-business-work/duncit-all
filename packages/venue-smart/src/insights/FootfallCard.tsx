import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { venueFootfallHourlyBars } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useReread } from '../common/host';
import LoadState from '../common/LoadState';
import { reportFiguresSx } from '../common/phone';
import Figure from './Figure';
import HourlyBars from './HourlyBars';
import { WEB_FOOTFALL, type Footfall } from './insights.documents';
import { footfallVars, type InsightWindow } from './insightWindow';

function FootfallFigures({ footfall }: Readonly<{ footfall: Footfall }>) {
  const { t } = useFloorCopy();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const bars = venueFootfallHourlyBars(footfall.hourly);
  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, reportFiguresSx]}>
        <Figure testId="footfall-in" label={t('venueSmartCameras.insights.footfall.in')} value={footfall.total_in} />
        <Figure testId="footfall-out" label={t('venueSmartCameras.insights.footfall.out')} value={footfall.total_out} />
        <Figure testId="footfall-inside" label={t('venueSmartCameras.insights.footfall.insideNow')} value={footfall.inside_now} strong />
      </Stack>
      <Typography data-testid="footfall-peak">
        {footfall.peak_hour
          ? t('venueSmartCameras.insights.footfall.peak', { vars: { time: formatDateTime(footfall.peak_hour.hour), count: footfall.peak_hour.in } })
          : t('venueSmartCameras.insights.footfall.noVisitors')}
      </Typography>
      {bars.length > 0 ? <HourlyBars bars={bars} /> : null}
      {footfall.gaps.length > 0 ? (
        <Alert severity="warning" role="alert" data-testid="footfall-gaps">
          {footfall.gaps.map((gap) => (
            <Typography key={`${gap.from}-${gap.to}`} variant="body2">
              {t('venueSmartCameras.insights.footfall.gap', { vars: { from: formatDateTime(gap.from), to: formatDateTime(gap.to) } })}
            </Typography>
          ))}
        </Alert>
      ) : null}
    </Stack>
  );
}

interface Props {
  venueId: string;
  window: InsightWindow;
  timeZone: string;
}

/** Visitors over the period: in, out, inside now, the busiest hour, people in by hour and any camera gaps. */
export default function FootfallCard({ venueId, window, timeZone }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(WEB_FOOTFALL, {
    variables: footfallVars(venueId, window, timeZone),
    fetchPolicy: 'cache-and-network',
  });
  const footfall = data?.venueFootfall;
  return (
    <Card variant="outlined" data-testid="footfall">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartCameras.insights.footfall.title')}
          </Typography>
          <LoadState loading={!footfall} error={footfall ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'footfall')} testId="footfall">
            {footfall ? <FootfallFigures footfall={footfall} /> : null}
          </LoadState>
        </Stack>
      </CardContent>
    </Card>
  );
}
