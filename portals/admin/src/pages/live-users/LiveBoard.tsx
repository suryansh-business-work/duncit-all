import type { ReactNode } from 'react';
import { Alert, Box, Skeleton, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import DownloadsPanel from './DownloadsPanel';
import GrowthChart from './GrowthChart';
import KpiTiles from './KpiTiles';
import LiveFilters from './LiveFilters';
import LiveStatusBar from './LiveStatusBar';
import LocationMap from './LocationMap';
import LocationTable from './LocationTable';
import Panel from './Panel';
import PlatformDonut from './PlatformDonut';
import { count } from './format';
import type { LiveFilterKey, LiveFilterState } from './liveFilter';
import type { LiveReading } from './useLiveDashboard';

interface Props {
  reading: LiveReading;
  filter: LiveFilterState;
  onFilterChange: (key: LiveFilterKey, value: string | null) => void;
  /** The TV layout: one screen, no scrolling, larger type. */
  tv?: boolean;
  /** Right of the status (TV: back, copy, full screen). */
  actions?: ReactNode;
}

/**
 * The Real-Time Users board, shared by the console page, the TV screen and a
 * share link. In the console it scrolls; on a TV every row is sized to the
 * screen so nothing scrolls at 720p, 1080p, 1440p or 4K.
 */
export default function LiveBoard({ reading, filter, onFilterChange, tv = false, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const { dashboard } = reading;

  const top = (
    <Stack spacing={1.5}>
      <LiveFilters filter={filter} options={dashboard?.options ?? []} onChange={onFilterChange} />
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <LiveStatusBar status={reading.status} syncedAt={reading.syncedAt} onRefresh={reading.refresh} tv={tv} />
        {actions}
      </Stack>
    </Stack>
  );

  if (!dashboard) {
    return (
      <Stack spacing={2} data-testid="live-board">
        {top}
        {reading.error ? (
          <Alert
            severity="error"
            action={<DuncitButton color="inherit" size="small" onClick={reading.refresh}>{t('admin.liveUsers.retry')}</DuncitButton>}
            data-testid="live-error"
          >
            {t('admin.liveUsers.loadFailed')}
          </Alert>
        ) : (
          <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(40) }} data-testid="live-loading" />
        )}
      </Stack>
    );
  }

  const unknown = dashboard.registrations.unknown_platform;
  const charts = (
    <>
      <Panel id="growth" tv={tv} title={t('admin.liveUsers.growth.title')}>
        <GrowthChart dashboard={dashboard} />
      </Panel>
      <Panel id="donut" tv={tv} title={t('admin.liveUsers.donut.title')}>
        <PlatformDonut platforms={dashboard.platforms} />
      </Panel>
      <Panel id="map" tv={tv} title={t('admin.liveUsers.map.title')}>
        <LocationMap rows={dashboard.locations} />
      </Panel>
    </>
  );

  if (tv) {
    return (
      <Box sx={{ height: '100%', display: 'grid', gridTemplateRows: 'auto auto minmax(0, 1fr)', gap: 2 }} data-testid="live-board" data-mode="tv">
        {top}
        <KpiTiles dashboard={dashboard} tv />
        <Box sx={{ minHeight: 0, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1.5fr' } }}>{charts}</Box>
      </Box>
    );
  }

  return (
    <Stack spacing={2} data-testid="live-board" data-mode="console">
      {top}
      {unknown > 0 && (
        <Alert severity="info" data-testid="live-unknown-note">
          {t('admin.liveUsers.unknownNote', { vars: { count: count(unknown) } })}
        </Alert>
      )}
      <KpiTiles dashboard={dashboard} />
      <Box sx={(theme) => ({ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, gridAutoRows: { md: `minmax(${theme.spacing(40)}, auto)` } })}>
        {charts}
        <Panel id="downloads" title={t('admin.liveUsers.downloads.title')}>
          <DownloadsPanel dashboard={dashboard} />
        </Panel>
      </Box>
      <Panel id="cities" title={t('admin.liveUsers.table.title')}>
        <LocationTable rows={dashboard.locations} />
      </Panel>
    </Stack>
  );
}
