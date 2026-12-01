import { useMemo } from 'react';
import { DuncitTable, clientTableFetch, dateColumn, type DuncitColumn } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { OutLink } from '../bits';
import { KIND_LABEL } from '../copy';
import { useCompetitorFormat, type CompetitorFormat } from '../format';
import type { Item } from '../types';

const getRowId = (row: Item) => row.id;
const searchOf = (row: Item) => `${row.owner_name} ${row.title} ${row.text}`;

/** A post, whose it is, and what it drew. */
function columnsOf(t: Translate, number: CompetitorFormat['number'], formatDateTime: (date: Date) => string): DuncitColumn<Item>[] {
  return [
    { field: 'owner_name', headerName: t('marketing.competitors.competitor'), type: 'text', width: 150, valueGetter: (row) => row.owner_name },
    {
      field: 'text',
      headerName: t('marketing.competitors.post'),
      type: 'text',
      flex: 1,
      minWidth: 220,
      valueGetter: (row) => row.title || row.text,
      cellRenderer: (row) => <OutLink url={row.url}>{row.title || row.text || t('marketing.competitors.untitled')}</OutLink>,
    },
    { field: 'source_kind', headerName: t('marketing.competitors.network'), type: 'text', width: 120, valueGetter: (row) => t(KIND_LABEL[row.source_kind]) },
    { field: 'likes', headerName: t('marketing.competitors.likes'), type: 'number', width: 100, valueGetter: (row) => row.likes, cellRenderer: (row) => number(row.likes) },
    { field: 'comments', headerName: t('marketing.competitors.comments'), type: 'number', width: 120, valueGetter: (row) => row.comments, cellRenderer: (row) => number(row.comments) },
    { field: 'views', headerName: t('marketing.competitors.views'), type: 'number', width: 100, valueGetter: (row) => row.views, cellRenderer: (row) => number(row.views) },
    dateColumn<Item>({ field: 'published_at', headerName: t('marketing.competitors.published'), hide: false, width: 170, formatDate: formatDateTime }),
  ];
}

/** The competitors' posts that drew the most in the window, each with a link out to it. */
export default function TopPostsTable({ rows }: Readonly<{ rows: readonly Item[] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { number } = useCompetitorFormat();
  const columns = useMemo(() => columnsOf(t, number, formatDateTime), [t, number, formatDateTime]);
  const fetchRows = useMemo(() => clientTableFetch<Item>(rows, searchOf, columns), [rows, columns]);
  return (
    <DuncitTable<Item>
      ariaLabel={t('marketing.competitors.dashboard.topPostsTitle')}
      tableId="marketing-competitor-top-posts"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.competitors.dashboard.nothingYet')}
    />
  );
}
