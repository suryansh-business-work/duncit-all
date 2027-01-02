import { useQuery } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useFloorCopy } from '../common/copy';
import { useReread } from '../common/host';
import LoadState from '../common/LoadState';
import { reportFiguresSx } from '../common/phone';
import Figure from './Figure';
import { WEB_FLOOR_STATS, type FloorStats } from './insights.documents';
import { floorVars, type InsightWindow } from './insightWindow';

function FloorFigures({ stats }: Readonly<{ stats: FloorStats }>) {
  const { t } = useFloorCopy();
  const minutes = stats.average_stay_minutes;
  const stay =
    typeof minutes === 'number'
      ? t('venueSmartCameras.insights.floor.minutes', { vars: { count: minutes } })
      : t('venueSmartCameras.insights.floor.noStays');
  return (
    <Stack direction="row" sx={[{ flexWrap: 'wrap', gap: 1 }, reportFiguresSx]}>
      <Figure
        testId="floor-in-use"
        label={t('venueSmartCameras.insights.floor.inUse')}
        value={t('venueSmartCameras.insights.floor.ofTables', { vars: { used: stats.tables_in_use, total: stats.total_tables } })}
        strong
      />
      <Figure testId="floor-visits" label={t('venueSmartCameras.insights.floor.visits')} value={stats.visits} />
      <Figure testId="floor-stay" label={t('venueSmartCameras.insights.floor.averageStay')} value={stay} />
    </Stack>
  );
}

interface Props {
  venueId: string;
  window: InsightWindow;
}

/** How the tables were used over the period: in use now, stays that ended, and the average stay. */
export default function FloorCard({ venueId, window }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const reread = useReread();
  const { data, error, refetch } = useQuery(WEB_FLOOR_STATS, {
    variables: floorVars(venueId, window),
    fetchPolicy: 'cache-and-network',
  });
  const stats = data?.venueFloorStats;
  return (
    <Card variant="outlined" data-testid="floor">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartCameras.insights.floor.title')}
          </Typography>
          <LoadState loading={!stats} error={stats ? null : error} failedKey="venueSmartCameras.common.loadFailed" onRetry={reread(refetch, 'floorStats')} testId="floor">
            {stats ? <FloorFigures stats={stats} /> : null}
          </LoadState>
        </Stack>
      </CardContent>
    </Card>
  );
}
