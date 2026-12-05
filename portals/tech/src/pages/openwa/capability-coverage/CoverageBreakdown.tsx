import { useMemo } from 'react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { clientTableFetch, DuncitTable, type DuncitColumn } from '@duncit/table';
import type { CoverageView } from '../queries';
import { flagLabel, pctLabel } from '../shared';

type EngineRow = CoverageView['by_engine'][number];
type AreaRow = CoverageView['by_area_coverage'][number];

const engineSearch = (row: EngineRow) => row.engine;
const areaSearch = (row: AreaRow) => row.area;

/** Coverage by engine (what each can run, and only it) and by area (eligible, mapped, can run, verified). */
export default function CoverageBreakdown({ coverage }: Readonly<{ coverage: CoverageView }>) {
  const { t } = useTranslation();
  const engineColumns = useMemo<DuncitColumn<EngineRow>[]>(
    () => [
      { field: 'engine', headerName: t('openwa.coverage.engineName'), type: 'text', flex: 1, minWidth: 160, valueGetter: (row) => row.engine },
      { field: 'connected', headerName: t('openwa.coverage.engineConnected'), type: 'text', width: 170, valueGetter: (row) => flagLabel(row.connected, t) },
      { field: 'can_run', headerName: t('openwa.coverage.canRun'), type: 'number', width: 120, valueGetter: (row) => row.can_run },
      { field: 'only_here', headerName: t('openwa.coverage.onlyHere'), type: 'number', width: 150, valueGetter: (row) => row.only_here },
      { field: 'coverage_pct', headerName: t('openwa.coverage.coveragePct'), type: 'text', width: 120, valueGetter: (row) => pctLabel(row.coverage_pct, t) },
    ],
    [t]
  );
  const areaColumns = useMemo<DuncitColumn<AreaRow>[]>(
    () => [
      { field: 'area', headerName: t('openwa.coverage.area'), type: 'text', flex: 1, minWidth: 140, valueGetter: (row) => row.area },
      { field: 'eligible', headerName: t('openwa.coverage.eligible'), type: 'number', width: 110, valueGetter: (row) => row.eligible },
      { field: 'mapped', headerName: t('openwa.coverage.mapped'), type: 'number', width: 150, valueGetter: (row) => row.mapped },
      { field: 'executable', headerName: t('openwa.coverage.executableCol'), type: 'number', width: 140, valueGetter: (row) => row.executable },
      { field: 'verified', headerName: t('openwa.coverage.verifiedCol'), type: 'number', width: 110, valueGetter: (row) => row.verified },
      { field: 'coverage_pct', headerName: t('openwa.coverage.coveragePct'), type: 'text', width: 120, valueGetter: (row) => pctLabel(row.coverage_pct, t) },
    ],
    [t]
  );
  const engineRows = useMemo(() => clientTableFetch(coverage.by_engine, engineSearch, engineColumns), [coverage.by_engine, engineColumns]);
  const areaRows = useMemo(() => clientTableFetch(coverage.by_area_coverage, areaSearch, areaColumns), [coverage.by_area_coverage, areaColumns]);
  return (
    <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
      <Card variant="outlined" sx={{ flex: 1 }}>
        <CardContent>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
            {t('openwa.coverage.byEngine')}
          </Typography>
          <DuncitTable<EngineRow>
            ariaLabel={t('openwa.coverage.byEngineTable')}
            tableId="tech-openwa-coverage-engines"
            columns={engineColumns}
            fetchRows={engineRows}
            getRowId={engineSearch}
            emptyText={t('openwa.coverage.none')}
            searchPlaceholder={t('openwa.coverage.searchRows')}
            defaultPageSize={10}
          />
        </CardContent>
      </Card>
      <Card variant="outlined" sx={{ flex: 1.4 }}>
        <CardContent>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
            {t('openwa.coverage.byAreaCoverage')}
          </Typography>
          <DuncitTable<AreaRow>
            ariaLabel={t('openwa.coverage.byAreaCoverage')}
            tableId="tech-openwa-coverage-areas"
            columns={areaColumns}
            fetchRows={areaRows}
            getRowId={areaSearch}
            emptyText={t('openwa.coverage.none')}
            searchPlaceholder={t('openwa.coverage.searchRows')}
            defaultPageSize={25}
          />
        </CardContent>
      </Card>
    </Stack>
  );
}
