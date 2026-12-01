import { useCallback, useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link } from '@mui/material';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { ScoreChip, useOwnTint } from './bits';
import { useCompetitorFormat, type CompetitorFormat } from './format';
import { competitorPath } from './paths';
import type { Dimension, Ranked } from './types';

/**
 * A subject as the grid sorts and filters it: those read the row's own fields, so
 * the position (last for a subject with no rank) and the dimensions are on it.
 */
export interface RankedRow extends Ranked {
  position: number;
  by: Partial<Record<Dimension, number | null>>;
}

export const toRankedRow = (subject: Ranked, size: number): RankedRow => ({
  ...subject,
  position: subject.rank ?? size + 1,
  by: Object.fromEntries(subject.dimensions.map(({ key, score }) => [key, score])),
});

const getRowId = (row: RankedRow) => `${row.owner}:${row.owner_id}`;

const nameOf = (row: Ranked, t: Translate): string => (row.owner === 'OWN' ? t('marketing.competitors.duncitIn', { vars: { business: row.name } }) : row.name);

/** Our own row is named for the business; a competitor's opens its page. */
function NameCell({ row }: Readonly<{ row: Ranked }>) {
  const { t } = useTranslation();
  const name = nameOf(row, t);
  if (row.owner === 'OWN') return <span>{name}</span>;
  return (
    <Link component={RouterLink} to={competitorPath(row.owner_id)}>
      {name}
    </Link>
  );
}

/** The rank, who it is and the score, then what the page adds, then how much was measured. */
function columnsOf(t: Translate, { number, percent }: Pick<CompetitorFormat, 'number' | 'percent'>, between: readonly DuncitColumn<RankedRow>[]): DuncitColumn<RankedRow>[] {
  return [
    { field: 'position', headerName: t('marketing.competitors.rank'), type: 'number', width: 130, valueGetter: (row) => row.position, cellRenderer: (row) => number(row.rank) },
    { field: 'name', headerName: t('marketing.competitors.name'), type: 'text', flex: 1, minWidth: 180, valueGetter: (row) => nameOf(row, t), cellRenderer: (row) => <NameCell row={row} /> },
    { field: 'overall', headerName: t('marketing.competitors.score'), type: 'number', width: 140, valueGetter: (row) => row.overall, cellRenderer: (row) => <ScoreChip score={row.overall} /> },
    ...between,
    { field: 'coverage_pct', headerName: t('marketing.competitors.measured'), type: 'number', width: 130, valueGetter: (row) => row.coverage_pct, cellRenderer: (row) => percent(row.coverage_pct) },
  ];
}

interface Props {
  tableId: string;
  label: string;
  rows: readonly Ranked[];
  /** The page's own columns, kept between renders. */
  between: readonly DuncitColumn<RankedRow>[];
}

/** Duncit and its competitors in order of rank; our own row is tinted so it is found at a glance. */
export default function RankedTable({ tableId, label, rows, between }: Readonly<Props>) {
  const { t } = useTranslation();
  const { number, percent } = useCompetitorFormat();
  const tint = useOwnTint();
  const columns = useMemo(() => columnsOf(t, { number, percent }, between), [t, number, percent, between]);
  const subjects = useMemo(() => rows.map((row) => toRankedRow(row, rows.length)), [rows]);
  const fetchRows = useMemo(() => clientTableFetch<RankedRow>(subjects, (row) => nameOf(row, t), columns), [subjects, columns, t]);
  const getRowStyle = useCallback((row: RankedRow) => (row.owner === 'OWN' ? { background: tint } : undefined), [tint]);
  return (
    <DuncitTable<RankedRow>
      ariaLabel={label}
      tableId={tableId}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      getRowStyle={getRowStyle}
      emptyText={t('marketing.competitors.dashboard.nothingYet')}
      defaultSort={{ field: 'position', dir: 'asc' }}
    />
  );
}
