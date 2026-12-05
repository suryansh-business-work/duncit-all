import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { clientTableFetch, DuncitTable, type DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { CapabilityRow } from '../queries';
import { accessLabel, ACCESS_COLORS, CAPABILITY_COLORS, capabilityStatusLabel, flagLabel, lastRunLabel, OPENWA_PATHS, verificationLabel } from '../shared';

const searchOf = (row: CapabilityRow) => [row.op, row.path, row.tool, row.area, row.reason, row.note].filter(Boolean).join(' ');
const rowId = (row: CapabilityRow) => row.op;
/** Duncit runs it, and it is switched on: the Run page can take it. */
export const isRunnable = (row: CapabilityRow): boolean => row.status === 'IMPLEMENTED' && row.enabled && !!row.input_schema_json;

/** The capability matrix: every gateway operation and what Duncit does with it. Doubles as the tool catalogue. */
export default function CoverageTable({ rows }: Readonly<{ rows: readonly CapabilityRow[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const columns = useMemo<DuncitColumn<CapabilityRow>[]>(
    () => [
      { field: 'op', headerName: t('openwa.coverage.op'), type: 'text', width: 280, valueGetter: (row) => row.op },
      { field: 'path', headerName: t('openwa.coverage.endpoint'), type: 'text', flex: 1, minWidth: 260, valueGetter: (row) => `${row.method} ${row.path}` },
      { field: 'tool', headerName: t('openwa.coverage.tool'), type: 'text', width: 240, valueGetter: (row) => row.tool ?? '' },
      {
        field: 'status', headerName: t('openwa.coverage.status'), type: 'text', width: 150, valueGetter: (row) => capabilityStatusLabel(row.status, t),
        cellRenderer: (row) => <StatusChip size="small" status={row.status} label={capabilityStatusLabel(row.status, t)} colorMap={CAPABILITY_COLORS} />,
      },
      {
        field: 'access', headerName: t('openwa.coverage.access'), type: 'text', width: 140, valueGetter: (row) => accessLabel(row.access, t),
        cellRenderer: (row) => <StatusChip size="small" status={row.access} label={accessLabel(row.access, t)} colorMap={ACCESS_COLORS} />,
      },
      { field: 'area', headerName: t('openwa.coverage.area'), type: 'text', width: 140, valueGetter: (row) => row.area },
      { field: 'reason', headerName: t('openwa.coverage.reason'), type: 'text', flex: 1, minWidth: 200, valueGetter: (row) => row.reason ?? row.note },
      { field: 'engines', headerName: t('openwa.coverage.engines'), type: 'text', width: 140, valueGetter: (row) => row.engines },
      { field: 'enabled', headerName: t('openwa.coverage.enabled'), type: 'text', width: 110, valueGetter: (row) => flagLabel(row.enabled, t) },
      { field: 'engine_supported', headerName: t('openwa.coverage.engineSupported'), type: 'text', width: 140, valueGetter: (row) => flagLabel(row.engine_supported, t) },
      { field: 'executable', headerName: t('openwa.coverage.executableCol'), type: 'text', width: 130, valueGetter: (row) => flagLabel(row.executable, t) },
      { field: 'verified', headerName: t('openwa.coverage.verifiedCol'), type: 'text', width: 110, valueGetter: (row) => flagLabel(row.verified, t) },
      { field: 'last_ok_at', headerName: t('openwa.coverage.lastRun'), type: 'text', width: 260, sortable: false, valueGetter: (row) => lastRunLabel(row, t, formatDateTime) },
      {
        field: 'test.checked_at', headerName: t('openwa.coverage.lastTest'), type: 'text', width: 260, sortable: false,
        valueGetter: (row) => (row.test ? t('openwa.coverage.testResult', { vars: { verification: verificationLabel(row.test.verification, t), time: formatDateTime(row.test.checked_at) } }) : t('openwa.coverage.neverTested')),
      },
      { field: 'gap', headerName: t('openwa.coverage.gap'), type: 'text', flex: 1, minWidth: 200, valueGetter: (row) => row.gap ?? '' },
      {
        field: 'run', headerName: t('openwa.coverage.actions'), type: 'actions', width: 110,
        cellRenderer: (row) =>
          isRunnable(row) ? (
            <DuncitButton size="small" variant="text" component={RouterLink} to={`${OPENWA_PATHS.run}?op=${encodeURIComponent(row.op)}`} aria-label={t('openwa.coverage.runOne', { vars: { op: row.op } })}>
              {t('openwa.coverage.run')}
            </DuncitButton>
          ) : null,
      },
    ],
    [t, formatDateTime]
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  return (
    <DuncitTable<CapabilityRow>
      ariaLabel={t('openwa.coverage.matrix')}
      tableId="tech-openwa-coverage"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      emptyText={t('openwa.coverage.empty')}
      searchPlaceholder={t('openwa.coverage.searchRows')}
      defaultPageSize={50}
    />
  );
}
