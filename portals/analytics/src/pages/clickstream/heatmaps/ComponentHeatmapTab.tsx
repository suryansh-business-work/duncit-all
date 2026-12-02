import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, MenuItem, Stack, TextField } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamComponentBox, ClickstreamFilterInput } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { asCount, asDecimal, asDuration, type Translate } from '../common/format';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import { placeBoxes, type BoxMetric } from './component-boxes';
import { CLICKSTREAM_COMPONENT_HEATMAP } from './queries';
import ScreenPicker from './ScreenPicker';

const WIDTH = 360;
const METRICS: ReadonlyArray<{ value: BoxMetric; label: string }> = [
  { value: 'exposure', label: 'analytics.clickstream.heatmaps.metricExposure' },
  { value: 'attention', label: 'analytics.clickstream.heatmaps.metricAttention' },
  { value: 'ignored', label: 'analytics.clickstream.heatmaps.metricIgnored' },
];

const searchOf = (row: ClickstreamComponentBox) => row.component_id;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamComponentBox>> => [
  { field: 'component_id', headerName: t('analytics.clickstream.col.component'), type: 'text', flex: 1, minWidth: 180 },
  { field: 'impressions', headerName: t('analytics.clickstream.col.impressions'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.impressions) },
  { field: 'clicks', headerName: t('analytics.clickstream.col.clicks'), type: 'number', width: 100, cellRenderer: (row) => asCount(row.clicks) },
  { field: 'exposure_ms', headerName: t('analytics.clickstream.heatmaps.metricExposure'), type: 'number', width: 130, cellRenderer: (row) => asDuration(row.exposure_ms) },
  { field: 'attention', headerName: t('analytics.clickstream.heatmaps.metricAttention'), type: 'number', width: 150, cellRenderer: (row) => asDecimal(row.attention) },
  {
    field: 'ignored',
    headerName: t('analytics.clickstream.heatmaps.metricIgnored'),
    type: 'boolean',
    width: 110,
    cellRenderer: (row) => (row.ignored ? <Chip size="small" color="warning" label={t('analytics.clickstream.yes')} /> : t('analytics.clickstream.no')),
  },
];

/** The boxes of one screen, coloured by exposure, attention (a proxy, never eye tracking) or being ignored. */
function BoxesCanvas({ boxes, metric, label }: Readonly<{ boxes: readonly ClickstreamComponentBox[]; metric: BoxMetric; label: string }>) {
  const theme = useTheme();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const placed = useMemo(() => placeBoxes(boxes, metric, WIDTH), [boxes, metric]);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, WIDTH, placed.height);
    for (const box of placed.boxes) {
      ctx.fillStyle = alpha(theme.palette.warning.main, 0.1 + box.strength * 0.7);
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = theme.palette.divider;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    }
  }, [placed, theme]);
  if (placed.boxes.length === 0) return null;
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, width: 'fit-content', maxWidth: '100%' }}>
      <canvas ref={ref} width={WIDTH} height={placed.height} role="img" aria-label={label} data-testid="clickstream-component-canvas" style={{ display: 'block', maxWidth: '100%' }} />
    </Box>
  );
}

/** Which components on a screen are seen, dwelt on and ignored. */
export default function ComponentHeatmapTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const [screen, setScreen] = useState('');
  const [metric, setMetric] = useState<BoxMetric>('exposure');
  const { data, loading, error } = useQuery(CLICKSTREAM_COMPONENT_HEATMAP, { variables: { screen, filter }, skip: !screen });
  const heatmap = data?.getClickstreamComponentHeatmap;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <Stack spacing={2} data-testid="clickstream-components">
      <Alert severity="info">{t('analytics.clickstream.heatmaps.attentionNote')}</Alert>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        <ScreenPicker filter={filter} value={screen} onChange={setScreen} />
        <TextField select size="small" label={t('analytics.clickstream.heatmaps.metric')} value={metric} onChange={(event) => setMetric(event.target.value as BoxMetric)} sx={{ minWidth: 200 }}>
          {METRICS.map((one) => (
            <MenuItem key={one.value} value={one.value}>
              {t(one.label)}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {screen && (
        <QueryState loading={loading && !heatmap} error={error} empty={heatmap?.components.length === 0} testId="clickstream-component-heatmap">
          {heatmap && (
            <Stack spacing={2}>
              {heatmap.note && <Alert severity="info">{heatmap.note}</Alert>}
              <BoxesCanvas boxes={heatmap.components} metric={metric} label={t('analytics.clickstream.heatmaps.canvasLabel', { vars: { screen: heatmap.screen } })} />
              <RowsTable
                tableId="clickstream-component-boxes"
                rows={heatmap.components}
                columns={cols}
                getRowId={(row) => row.component_id}
                searchOf={searchOf}
                ariaLabel={t('analytics.clickstream.heatmaps.tabComponents')}
              />
            </Stack>
          )}
        </QueryState>
      )}
    </Stack>
  );
}
