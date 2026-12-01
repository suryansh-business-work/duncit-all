import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link } from '@mui/material';
import { DuncitTable, clientTableFetch, type DuncitColumn } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { ScoreChip } from '../bits';
import { useCompetitorFormat, type CompetitorFormat } from '../format';
import { COMPETITORS_ANALYSIS_PATH, withBusiness } from '../paths';
import type { BusinessRow } from '../types';

const getRowId = (row: BusinessRow) => row.id;
const searchOf = (row: BusinessRow) => `${row.name} ${row.best_name}`;

/** A business, our score in it, and the competitors’. */
function columnsOf(t: Translate, { number, rank }: Pick<CompetitorFormat, 'number' | 'rank'>): DuncitColumn<BusinessRow>[] {
  return [
    {
      field: 'name',
      headerName: t('marketing.competitors.business'),
      type: 'text',
      flex: 1,
      minWidth: 180,
      valueGetter: (row) => row.name,
      cellRenderer: (row) => (
        <Link component={RouterLink} to={withBusiness(COMPETITORS_ANALYSIS_PATH, row.id)}>
          {row.name}
        </Link>
      ),
    },
    { field: 'own_score', headerName: t('marketing.competitors.yourScore'), type: 'number', width: 140, valueGetter: (row) => row.own_score, cellRenderer: (row) => <ScoreChip score={row.own_score} /> },
    { field: 'own_rank', headerName: t('marketing.competitors.rank'), type: 'text', width: 120, sortable: false, filterable: false, valueGetter: (row) => rank(row.own_rank, row.ranked) },
    { field: 'average_score', headerName: t('marketing.competitors.averageScore'), type: 'number', width: 210, valueGetter: (row) => row.average_score, cellRenderer: (row) => <ScoreChip score={row.average_score} /> },
    { field: 'best_score', headerName: t('marketing.competitors.bestScore'), type: 'number', width: 160, valueGetter: (row) => row.best_score, cellRenderer: (row) => <ScoreChip score={row.best_score} /> },
    { field: 'best_name', headerName: t('marketing.competitors.bestName'), type: 'text', width: 180, valueGetter: (row) => row.best_name },
    { field: 'competitors', headerName: t('marketing.competitors.competitors'), type: 'number', width: 170, valueGetter: (row) => row.competitors, cellRenderer: (row) => number(row.competitors) },
    { field: 'open_suggestions', headerName: t('marketing.competitors.openSuggestions'), type: 'number', width: 200, valueGetter: (row) => row.open_suggestions, cellRenderer: (row) => number(row.open_suggestions) },
  ];
}

/** Every business with Duncit's score beside its competitors': each one is scored on its own. */
export default function BusinessScoresTable({ rows }: Readonly<{ rows: readonly BusinessRow[] }>) {
  const { t } = useTranslation();
  const { number, rank } = useCompetitorFormat();
  const columns = useMemo(() => columnsOf(t, { number, rank }), [t, number, rank]);
  const fetchRows = useMemo(() => clientTableFetch<BusinessRow>(rows, searchOf, columns), [rows, columns]);
  return (
    <DuncitTable<BusinessRow>
      ariaLabel={t('marketing.competitors.dashboard.businessesTitle')}
      tableId="marketing-competitor-businesses"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.competitors.noBusinessTitle')}
      defaultSort={{ field: 'name', dir: 'asc' }}
    />
  );
}
