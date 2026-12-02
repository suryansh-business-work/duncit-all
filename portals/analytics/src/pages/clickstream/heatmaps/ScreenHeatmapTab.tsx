import { useMemo, useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ClickstreamFilterInput, ClickstreamHeatmapSummary } from '@duncit/gql-types';
import type { DuncitColumn } from '@duncit/table';
import { SectionCard } from '@duncit/ui';
import { asCount, platformLabel, type Translate } from '../common/format';
import type { HeatmapKind } from '../common/labels';
import QueryState from '../common/QueryState';
import RowsTable from '../common/RowsTable';
import HeatmapCanvas from './HeatmapCanvas';
import HeatmapControls from './HeatmapControls';
import ScrollDepth from './ScrollDepth';
import { CLICKSTREAM_HEATMAP, CLICKSTREAM_HEATMAP_LIST } from './queries';
import { run } from '../common/run';

const searchOf = (row: ClickstreamHeatmapSummary) => `${row.screen} ${row.layout_key}`;
const keyOf = (row: Pick<ClickstreamHeatmapSummary, 'screen' | 'layout_key'>) => `${row.screen}|${row.layout_key}`;

const columns = (t: Translate): Array<DuncitColumn<ClickstreamHeatmapSummary>> => [
  { field: 'screen', headerName: t('analytics.clickstream.col.screen'), type: 'text', flex: 1, minWidth: 160 },
  { field: 'layout_key', headerName: t('analytics.clickstream.heatmaps.layout'), type: 'text', flex: 1, minWidth: 160 },
  { field: 'touches', headerName: t('analytics.clickstream.heatmaps.touches'), type: 'number', width: 120, cellRenderer: (row) => asCount(row.touches) },
  { field: 'platforms', headerName: t('analytics.clickstream.col.platform'), type: 'text', width: 180, sortable: false, filterable: false, cellRenderer: (row) => row.platforms.map((one) => platformLabel(one, t)).join(', ') },
];

function HeatmapDetail({ pick, filter }: Readonly<{ pick: ClickstreamHeatmapSummary; filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [kind, setKind] = useState<HeatmapKind | ''>('');
  const [intensity, setIntensity] = useState(1);
  const { data, loading, error } = useQuery(CLICKSTREAM_HEATMAP, {
    variables: { screen: pick.screen, layout_key: pick.layout_key, kind: kind || null, filter },
  });
  const heatmap = data?.getClickstreamHeatmap;
  return (
    <SectionCard title={pick.screen} subtitle={pick.layout_key}>
      <Stack spacing={2}>
        <HeatmapControls kind={kind} onKind={setKind} intensity={intensity} onIntensity={setIntensity} canvasRef={canvasRef} fileName={`heatmap-${pick.screen}`} />
        <QueryState loading={loading && !heatmap} error={error} empty={heatmap?.total === 0} emptyText={t('analytics.clickstream.heatmaps.noTouches')} testId="clickstream-heatmap">
          {heatmap && (
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} data-testid="clickstream-heatmap">
              <Stack spacing={1}>
                <Stack direction="row" spacing={1}>
                  <Chip size="small" label={t('analytics.clickstream.heatmaps.total', { vars: { count: asCount(heatmap.total) } })} />
                  <Chip size="small" variant="outlined" label={t(heatmap.source === 'ROLLUP' ? 'analytics.clickstream.heatmaps.sourceRollup' : 'analytics.clickstream.heatmaps.sourceRaw')} />
                  {!heatmap.background && <Chip size="small" variant="outlined" label={t('analytics.clickstream.heatmaps.noBackground')} />}
                </Stack>
                <HeatmapCanvas
                  grid={heatmap}
                  cells={heatmap.cells}
                  intensity={intensity}
                  background={heatmap.background}
                  ariaLabel={t('analytics.clickstream.heatmaps.canvasLabel', { vars: { screen: heatmap.screen } })}
                  canvasRef={canvasRef}
                  testId="clickstream-heatmap-canvas"
                />
              </Stack>
              <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
                <ScrollDepth bands={heatmap.scroll} />
              </Stack>
            </Stack>
          )}
        </QueryState>
      </Stack>
    </SectionCard>
  );
}

/** Screens with heatmaps in the period; a row opens its grid. Layouts are never merged. */
export default function ScreenHeatmapTab({ filter }: Readonly<{ filter: ClickstreamFilterInput }>) {
  const { t } = useTranslation();
  const [pick, setPick] = useState<ClickstreamHeatmapSummary | null>(null);
  const { data, loading, error, refetch } = useQuery(CLICKSTREAM_HEATMAP_LIST, { variables: { filter, limit: 100 } });
  const list = data?.listClickstreamHeatmaps.heatmaps;
  const cols = useMemo(() => columns(t), [t]);
  return (
    <Stack spacing={2}>
      <QueryState loading={loading && !list} error={error} onRetry={() => run(refetch(), 'ScreenHeatmapTab')} testId="clickstream-heatmap-list">
        <RowsTable
          tableId="clickstream-heatmaps"
          rows={list ?? []}
          columns={cols}
          getRowId={keyOf}
          searchOf={searchOf}
          onRowClick={setPick}
          ariaLabel={t('analytics.clickstream.heatmaps.tabScreens')}
          emptyText={t('analytics.clickstream.heatmaps.none')}
        />
      </QueryState>
      {pick && <HeatmapDetail key={keyOf(pick)} pick={pick} filter={filter} />}
    </Stack>
  );
}
