import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { dateColumn, type DuncitColumn } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import BuyerCell from '../../components/BuyerCell';
import { TicketStatusChip } from '../../components/chips';
import CodeWithDate from '../../components/CodeWithDate';
import StoreTable from '../../components/StoreTable';
import ViewOnStoreButton from '../../components/ViewOnStoreButton';
import { codeLabel, codeOptions, TICKET_CATEGORY_KEYS, TICKET_STATUS_KEYS } from '../../lib/status';
import { storeLinks } from '../../lib/store-links';
import { STORE_TICKETS_TABLE, type StoreTicketRow } from './queries';

const renderTicket = (row: StoreTicketRow) => <CodeWithDate code={row.ticket_no} at={row.created_at} />;
const renderShopper = (row: StoreTicketRow) => <BuyerCell name={row.name} email={row.email} guest={row.is_guest} />;
const renderStatus = (row: StoreTicketRow) => <TicketStatusChip status={row.status} />;

/** Every ticket shoppers raised on the store, latest activity first — open one to answer it. */
export default function TicketsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const columns = useMemo<DuncitColumn<StoreTicketRow>[]>(
    () => [
      { field: 'ticket_no', headerName: t('ecommPortal.support.ticket'), type: 'text', width: 180, filterable: false, cellRenderer: renderTicket, valueGetter: (row) => row.ticket_no },
      { field: 'name', headerName: t('ecommPortal.support.shopper'), type: 'text', minWidth: 220, flex: 1, filterable: false, cellRenderer: renderShopper, valueGetter: (row) => row.name },
      { field: 'subject', headerName: t('ecommPortal.support.subject'), type: 'text', minWidth: 220, flex: 1 },
      { field: 'order_no', headerName: t('shell.common.order'), type: 'text', width: 180 },
      {
        field: 'category',
        headerName: t('ecommPortal.support.category'),
        type: 'enum',
        options: codeOptions(TICKET_CATEGORY_KEYS, t),
        width: 170,
        valueGetter: (row) => codeLabel(TICKET_CATEGORY_KEYS, row.category, t),
      },
      {
        field: 'status',
        headerName: t('shell.common.status'),
        type: 'enum',
        options: codeOptions(TICKET_STATUS_KEYS, t),
        width: 170,
        cellRenderer: renderStatus,
        valueGetter: (row) => codeLabel(TICKET_STATUS_KEYS, row.status, t),
      },
      dateColumn<StoreTicketRow>({ field: 'last_message_at', headerName: t('ecommPortal.support.lastActivity'), width: 170 }),
    ],
    [t],
  );
  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('ecommPortal.nav.storeTickets')}
        subtitle={t('ecommPortal.support.subtitle')}
        actions={<ViewOnStoreButton href={storeLinks.contact()} label={t('ecommPortal.support.openContact')} />}
      />
      <StoreTable<StoreTicketRow>
        tableId="ecomm-support-tickets"
        query={STORE_TICKETS_TABLE}
        resultKey="storeSupportTicketsTable"
        columns={columns}
        ariaLabel={t('ecommPortal.nav.storeTickets')}
        emptyText={t('ecommPortal.support.empty')}
        searchPlaceholder={t('ecommPortal.support.search')}
        defaultSort={{ field: 'last_message_at', dir: 'desc' }}
        onRowClick={(row) => navigate(`/support/${row.id}`)}
      />
    </Stack>
  );
}
