import { Paper, Stack, Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { formatBytes } from '@duncit/utils';
import { SYNC_STOPPED_SECONDS, percentOf, type SearchEngineOverview } from './queries';

interface TileProps {
  label: string;
  value: string;
  note: string;
  testId: string;
  bad?: boolean;
}

function Tile({ label, value, note, testId, bad = false }: Readonly<TileProps>) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: 1, minWidth: 180 }} data-testid={testId}>
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>{label}</Typography>
      <Typography variant="h5" component="p" sx={{ color: bad ? 'error.main' : 'text.primary' }}>{value}</Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>{note}</Typography>
    </Paper>
  );
}

/** The four things read first: is it up, is it fast, does it fail, is it in step with the data. */
export default function StatusTiles({ overview }: Readonly<{ overview: SearchEngineOverview }>) {
  const { t } = useTranslation();
  const { cluster, metrics } = overview;
  const age = overview.sync_age_seconds;
  const synced = overview.synced_at ? formatDateTime(overview.synced_at) : t('tech.searchEngine.never');

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
      <Tile
        label={t('tech.searchEngine.tileNode')}
        testId="search-node"
        bad={!cluster.available || cluster.status === 'red'}
        value={cluster.available ? t('tech.searchEngine.nodeUp') : t('tech.searchEngine.nodeDown')}
        note={
          cluster.available
            ? t('tech.searchEngine.nodeNote', {
                vars: {
                  version: String(cluster.version),
                  health: String(cluster.status),
                  heap: String(cluster.heap_used_percent),
                  free: formatBytes(Number(cluster.disk_free_bytes)),
                },
              })
            : t('tech.searchEngine.nodeDownNote')
        }
      />
      <Tile
        label={t('tech.searchEngine.tileSpeed')}
        testId="search-speed"
        value={t('tech.searchEngine.ms', { vars: { ms: String(metrics.p95_ms) } })}
        note={t('tech.searchEngine.speedNote', { vars: { p50: String(metrics.p50_ms), p99: String(metrics.p99_ms), rate: String(metrics.per_minute) } })}
      />
      <Tile
        label={t('tech.searchEngine.tileErrors')}
        testId="search-errors"
        bad={metrics.errors > 0}
        value={percentOf(metrics.error_rate)}
        note={t('tech.searchEngine.errorsNote', {
          vars: { errors: String(metrics.errors), searches: String(metrics.searches), cached: percentOf(metrics.cache_hit_rate), since: formatDateTime(metrics.since) },
        })}
      />
      <Tile
        label={t('tech.searchEngine.tileSync')}
        testId="search-sync"
        bad={age === null || age > SYNC_STOPPED_SECONDS}
        value={age === null ? t('tech.searchEngine.never') : t('tech.searchEngine.secondsAgo', { vars: { seconds: String(age) } })}
        note={t('tech.searchEngine.syncNote', { vars: { when: synced } })}
      />
    </Stack>
  );
}
