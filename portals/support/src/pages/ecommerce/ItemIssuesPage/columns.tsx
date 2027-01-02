import { StatusChip } from '@duncit/ui';
import type { DuncitColumn } from '@duncit/table';
import type { useTranslation } from '@duncit/shell';
import { ITEM_ISSUE_TYPE_KEYS, type ItemTicketRow } from '../../../graphql/ecommerce';
import { relativeTime } from '../../../lib/supportTable';
import { TICKET_STATUS_COLORS } from '../../../lib/statusMaps';

const STATUS_OPTIONS = ['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'].map((value) => ({ value, label: value }));

type Translate = ReturnType<typeof useTranslation>['t'];

export const getItemTicketRowId = (row: ItemTicketRow) => row.id;

const renderStatus = (row: ItemTicketRow) => <StatusChip status={row.status} colorMap={TICKET_STATUS_COLORS} />;

const itemName = ({ order_item: item }: ItemTicketRow) =>
  item.variant_label ? `${item.name} (${item.variant_label})` : item.name;

// Filter keys are allowlisted on the server (TICKET_FILTERABLE). The order, item
// and brand live inside the ticket, so those columns filter but do not sort.
export const buildColumns = (t: Translate): DuncitColumn<ItemTicketRow>[] => {
  const brand = (row: ItemTicketRow) => row.order_item.brand_name || t('support.ecommerce.duncitBrand');
  const issue = (row: ItemTicketRow) => t(ITEM_ISSUE_TYPE_KEYS[row.order_item.issue_type]);
  return [
    {
      field: 'ticket_no',
      headerName: t('support.tickets.colId'),
      type: 'text',
      sortable: false,
      filterable: false,
      width: 140,
      valueGetter: (row) => row.ticket_no,
    },
    {
      field: 'order_no',
      headerName: t('support.ecommerce.colOrder'),
      type: 'text',
      sortable: false,
      minWidth: 170,
      valueGetter: (row) => row.order_item.order_no,
    },
    {
      field: 'item_name',
      headerName: t('support.ecommerce.colItem'),
      type: 'text',
      sortable: false,
      flex: 1,
      minWidth: 180,
      valueGetter: itemName,
    },
    { field: 'brand_name', headerName: t('support.ecommerce.colBrand'), type: 'text', sortable: false, minWidth: 150, valueGetter: brand },
    {
      field: 'issue_type',
      headerName: t('support.ecommerce.colIssue'),
      type: 'enum',
      options: Object.entries(ITEM_ISSUE_TYPE_KEYS).map(([value, key]) => ({ value, label: t(key) })),
      sortable: false,
      minWidth: 150,
      valueGetter: issue,
    },
    {
      field: 'user',
      headerName: t('support.ecommerce.colBuyer'),
      type: 'text',
      sortable: false,
      filterable: false,
      minWidth: 140,
      valueGetter: (row) => row.user.name,
    },
    {
      field: 'status',
      headerName: t('shell.common.status'),
      type: 'enum',
      options: STATUS_OPTIONS,
      width: 130,
      cellRenderer: renderStatus,
      valueGetter: (row) => row.status,
    },
    {
      field: 'last_message_at',
      headerName: t('support.tickets.colLastActivity'),
      type: 'date',
      minWidth: 160,
      valueGetter: (row) => relativeTime(row.last_message_at),
    },
    {
      field: 'created_at',
      headerName: t('shell.common.created'),
      type: 'date',
      hide: true,
      minWidth: 160,
      valueGetter: (row) => relativeTime(row.created_at),
    },
  ];
};
