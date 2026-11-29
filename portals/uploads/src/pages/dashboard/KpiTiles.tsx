import { Grid } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import { formatCount, formatPercent } from '../../lib/format';
import type { DashboardBucket, UploadsDashboardView } from './queries';

interface KpiTilesProps {
  dashboard: UploadsDashboardView | undefined;
  loading: boolean;
}

const storeBucket = (buckets: readonly DashboardBucket[] | undefined, store: string) =>
  buckets?.find((bucket) => bucket.key === store);

/** The headline numbers: how many files, how much space, where they live, what was deleted and the VPS disk. */
export default function KpiTiles({ dashboard, loading }: Readonly<KpiTilesProps>) {
  const { t, locale } = useTranslation();
  const storeTile = (store: string) => {
    const bucket = storeBucket(dashboard?.by_store, store);
    return t('uploads.dashboard.kpiStoreValue', {
      vars: { files: formatCount(bucket?.files ?? 0, locale), size: formatBytes(bucket?.bytes ?? 0) },
    });
  };
  const disk = dashboard?.disk;
  const tiles = [
    { key: 'files', label: t('uploads.dashboard.kpiFiles'), value: formatCount(dashboard?.total_files ?? 0, locale) },
    { key: 'size', label: t('uploads.dashboard.kpiSize'), value: formatBytes(dashboard?.total_bytes ?? 0) },
    { key: 'imagekit', label: t('uploads.dashboard.kpiImagekit'), value: storeTile('IMAGEKIT') },
    { key: 'vps', label: t('uploads.dashboard.kpiVps'), value: storeTile('VPS') },
    { key: 'deleted', label: t('uploads.dashboard.kpiDeleted'), value: formatCount(dashboard?.deleted_files ?? 0, locale) },
    {
      key: 'disk',
      label: t('uploads.dashboard.kpiDiskFree'),
      value: formatBytes(disk?.free_bytes ?? 0),
      hint: t('uploads.dashboard.kpiDiskHint', {
        vars: {
          percent: formatPercent(disk?.free_bytes ?? 0, disk?.total_bytes ?? 0, locale),
          total: formatBytes(disk?.total_bytes ?? 0),
          media: formatBytes(disk?.used_by_media_bytes ?? 0),
        },
      }),
    },
  ];
  return (
    <Grid container spacing={2}>
      {tiles.map((tile) => (
        <Grid key={tile.key} size={{ xs: 6, md: 4, lg: 2 }}>
          <StatCard label={tile.label} value={tile.value} hint={tile.hint} loading={loading} testId={`uploads-kpi-${tile.key}`} />
        </Grid>
      ))}
    </Grid>
  );
}
