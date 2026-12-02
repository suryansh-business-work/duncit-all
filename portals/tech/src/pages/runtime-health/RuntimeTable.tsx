import { useMemo } from 'react';
import { Typography } from '@mui/material';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { formatDateTime } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';

interface Props<T> {
  tableId: string;
  title: string;
  subtitle: string;
  emptyText: string;
  rows: T[];
  columns: DuncitColumn<T>[];
  getRowId: (row: T) => string;
  searchOf: (row: T) => string;
  /** Changes whenever the board reloads, so the table re-reads its rows. */
  version: string;
  onRowClick?: (row: T) => void;
}

/**
 * One section of the board: a titled DuncitTable over rows the overview query
 * already returned (search, filters, sort and paging run in memory).
 */
export default function RuntimeTable<T>({ tableId, title, subtitle, emptyText, rows, columns, getRowId, searchOf, version, onRowClick }: Readonly<Props<T>>) {
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, searchOf, columns]);
  return (
    <SectionCard title={title} subtitle={subtitle}>
      <DuncitTable<T>
        key={version}
        ariaLabel={title}
        tableId={tableId}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={emptyText}
        onRowClick={onRowClick}
      />
    </SectionCard>
  );
}

/** A timestamp cell, or a dash when there is none. */
export const renderTime = (value: string | null | undefined) => (
  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
    {value ? formatDateTime(value) : '—'}
  </Typography>
);
