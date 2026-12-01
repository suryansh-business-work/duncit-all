import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, dateColumn, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { Translate } from '@duncit/shell';
import { OutLink } from '../bits';
import { ITEM_LABEL, KIND_LABEL, optionsOf } from '../copy';
import { useCompetitorFormat, type CompetitorFormat } from '../format';
import { COMPETITOR_ITEMS_TABLE } from '../queries';
import { ITEM_KINDS, SOURCE_KINDS, type Item } from '../types';

const getRowId = (row: Item) => row.id;

/** What was read, where, and what it drew. */
function columnsOf(t: Translate, number: CompetitorFormat['number'], formatDateTime: (date: Date) => string): DuncitColumn<Item>[] {
  return [
    {
      field: 'text',
      headerName: t('marketing.competitors.post'),
      type: 'text',
      flex: 1,
      minWidth: 280,
      sortable: false,
      filterable: false,
      valueGetter: (row) => [row.title, row.text].filter(Boolean).join(': '),
      cellRenderer: (row) => <OutLink url={row.url}>{row.title || row.text || t('marketing.competitors.untitled')}</OutLink>,
    },
    { field: 'source_kind', headerName: t('marketing.competitors.network'), type: 'enum', options: optionsOf(SOURCE_KINDS, KIND_LABEL, t), width: 150, valueGetter: (row) => t(KIND_LABEL[row.source_kind]) },
    { field: 'kind', headerName: t('marketing.competitors.itemKind'), type: 'enum', options: optionsOf(ITEM_KINDS, ITEM_LABEL, t), width: 120, sortable: false, valueGetter: (row) => t(ITEM_LABEL[row.kind]) },
    { field: 'likes', headerName: t('marketing.competitors.likes'), type: 'number', width: 110, valueGetter: (row) => row.likes, cellRenderer: (row) => number(row.likes) },
    { field: 'comments', headerName: t('marketing.competitors.comments'), type: 'number', width: 130, valueGetter: (row) => row.comments, cellRenderer: (row) => number(row.comments) },
    { field: 'views', headerName: t('marketing.competitors.views'), type: 'number', width: 110, valueGetter: (row) => row.views, cellRenderer: (row) => number(row.views) },
    dateColumn<Item>({ field: 'published_at', headerName: t('marketing.competitors.published'), hide: false, width: 180, formatDate: formatDateTime }),
  ];
}

/** Everything that was read from a competitor: posts, videos, pages and group messages, newest first. */
export default function ContentTab({ competitorId }: Readonly<{ competitorId: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { number } = useCompetitorFormat();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<Item>(client, COMPETITOR_ITEMS_TABLE, 'competitorItemsTable', { extraVariables: { competitor_id: competitorId } }, [competitorId]);
  const columns = useMemo(() => columnsOf(t, number, formatDateTime), [t, number, formatDateTime]);
  return (
    <DuncitTable<Item>
      ariaLabel={t('marketing.competitors.detail.tabContent')}
      tableId="marketing-competitor-items"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('marketing.competitors.detail.contentEmpty')}
      searchPlaceholder={t('marketing.competitors.detail.contentSearch')}
      defaultSort={{ field: 'published_at', dir: 'desc' }}
    />
  );
}
