import { useMemo, type RefObject } from 'react';
import type { OpenWaEventFilter } from '@duncit/gql-types';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { DuncitTable, type DuncitColumn } from '@duncit/table';
import { usePagedFetch } from '../components/usePagedFetch';
import { OPENWA_EVENTS, type EventRow } from '../queries';

const pick = (data: { openwaEvents: { items: EventRow[]; total: number } }) => data.openwaEvents;
const searchOf = (row: EventRow) => [row.event, row.account_id, row.chat_id, row.message_id].filter(Boolean).join(' ');
const rowId = (row: EventRow) => row.id;

interface Props {
  filter: OpenWaEventFilter;
  onOpen: (row: EventRow) => void;
  refetchRef: RefObject<(() => void) | null>;
}

/** Gateway events, newest first, a page at a time; a row opens its data. */
export default function EventsTable({ filter, onOpen, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const fetchRows = usePagedFetch(OPENWA_EVENTS, pick, filter, searchOf);
  const columns = useMemo<DuncitColumn<EventRow>[]>(
    () => [
      { field: 'received_at', headerName: t('openwa.events.received'), type: 'text', width: 180, sortable: false, filterable: false, valueGetter: (row) => formatDateTime(row.received_at) },
      { field: 'occurred_at', headerName: t('openwa.events.occurred'), type: 'text', width: 180, sortable: false, filterable: false, valueGetter: (row) => formatDateTime(row.occurred_at) },
      { field: 'event', headerName: t('openwa.events.event'), type: 'text', width: 200, sortable: false, filterable: false, valueGetter: (row) => row.event },
      { field: 'account_id', headerName: t('openwa.filters.account'), type: 'text', width: 140, sortable: false, filterable: false, valueGetter: (row) => row.account_id ?? '' },
      { field: 'chat_id', headerName: t('openwa.filters.chat'), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, valueGetter: (row) => row.chat_id ?? '' },
      { field: 'message_id', headerName: t('openwa.events.messageId'), type: 'text', flex: 1, minWidth: 200, sortable: false, filterable: false, valueGetter: (row) => row.message_id ?? '' },
      { field: 'deliveries', headerName: t('openwa.events.deliveries'), type: 'number', width: 110, sortable: false, filterable: false, valueGetter: (row) => row.deliveries },
    ],
    [t, formatDateTime]
  );
  return (
    <DuncitTable<EventRow>
      ariaLabel={t('openwa.events.title')}
      tableId="tech-openwa-events"
      columns={columns}
      fetchRows={fetchRows}
      getRowId={rowId}
      onRowClick={onOpen}
      emptyText={t('openwa.events.empty')}
      searchPlaceholder={t('openwa.filters.searchPage')}
      refetchRef={refetchRef}
      defaultPageSize={50}
    />
  );
}
