import { useMemo } from 'react';
import { Grid } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { MEDIA_KIND, MEDIA_SOURCE, MEDIA_STORE, MEDIA_SURFACE, vocabularyLabel, type Translate, type Vocabulary } from '../../lib/labels';
import BucketBars from './BucketBars';
import BucketDoughnut, { type Slice } from './BucketDoughnut';
import TopUploaders from './TopUploaders';
import type { DashboardBucket, DashboardScan, UploadsDashboardView } from './queries';

const toSlices = (buckets: readonly DashboardBucket[], vocabulary: Readonly<Record<string, Vocabulary>>, t: Translate): Slice[] =>
  buckets.map((bucket) => ({ key: bucket.key, label: vocabularyLabel(vocabulary, bucket.key, t), value: bucket.files }));

/** The AI audit counts as slices, each in the reader's language. Keys written out in full. */
export function scanSlices(scan: DashboardScan, t: Translate): Slice[] {
  return [
    { key: 'high', label: t('uploads.risk.high'), value: scan.high },
    { key: 'medium', label: t('uploads.risk.medium'), value: scan.medium },
    { key: 'low', label: t('uploads.risk.low'), value: scan.low },
    { key: 'pending', label: t('uploads.risk.pending'), value: scan.pending },
    { key: 'not_scanned', label: t('uploads.risk.notScanned'), value: scan.not_scanned },
  ];
}

/** The window split every way the server counts it: kind, store, surface, source, AI audit and uploader. */
export default function Breakdowns({ dashboard }: Readonly<{ dashboard: UploadsDashboardView }>) {
  const { t } = useTranslation();
  const slices = useMemo(
    () => ({
      kind: toSlices(dashboard.by_kind, MEDIA_KIND, t),
      store: toSlices(dashboard.by_store, MEDIA_STORE, t),
      surface: toSlices(dashboard.by_surface, MEDIA_SURFACE, t),
      source: toSlices(dashboard.by_source, MEDIA_SOURCE, t),
      scan: scanSlices(dashboard.scan, t),
    }),
    [dashboard, t],
  );

  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 6, lg: 4 }}>
        <BucketDoughnut title={t('uploads.dashboard.byKind')} slices={slices.kind} testId="uploads-by-kind" />
      </Grid>
      <Grid size={{ xs: 12, md: 6, lg: 4 }}>
        <BucketDoughnut title={t('uploads.dashboard.byStore')} slices={slices.store} testId="uploads-by-store" />
      </Grid>
      <Grid size={{ xs: 12, md: 6, lg: 4 }}>
        <BucketDoughnut title={t('uploads.dashboard.byRisk')} slices={slices.scan} testId="uploads-by-risk" />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <BucketBars title={t('uploads.dashboard.bySurface')} slices={slices.surface} testId="uploads-by-surface" colorIndex={3} />
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <BucketBars title={t('uploads.dashboard.bySource')} slices={slices.source} testId="uploads-by-source" colorIndex={4} />
      </Grid>
      <Grid size={{ xs: 12 }}>
        <TopUploaders uploaders={dashboard.top_uploaders} />
      </Grid>
    </Grid>
  );
}
