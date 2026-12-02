import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { CLUB_WHATSAPP_COMMUNICATIONS, type CommunicationRow } from './queries';

const STATUSES = ['SENT', 'DELIVERED', 'READ', 'FAILED', 'SUPPRESSED', 'SKIPPED', 'SENDING', 'QUEUED', 'BATCHED'];

const columns = (t: Translate): DuncitColumn<CommunicationRow>[] => [
  { field: 'created_at', headerName: t('directory.clubs.whatsapp.col.when'), width: 180, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
  { field: 'destination_name', headerName: t('directory.clubs.whatsapp.col.group'), width: 180, type: 'text', sortable: false },
  { field: 'text', headerName: t('directory.clubs.whatsapp.col.what'), flex: 1, minWidth: 240, type: 'text', sortable: false, valueGetter: (row) => row.text.split('\n').find(Boolean) ?? row.trigger },
  { field: 'status', headerName: t('directory.clubs.whatsapp.col.status'), width: 140, type: 'enum', options: STATUSES.map((value) => ({ value, label: value })), valueGetter: (row) => (row.error ? `${row.status} · ${row.error}` : row.status) },
  { field: 'initiated_by_name', headerName: t('directory.clubs.whatsapp.col.by'), width: 160, type: 'text', sortable: false },
  { field: 'event_count', headerName: t('directory.clubs.whatsapp.col.events'), width: 100, type: 'number', sortable: false },
];

const getRowId = (row: CommunicationRow) => row.id;

/** Every WhatsApp message of this club, from the one communication log: sent, failed, held back as a repeat. */
export default function CommunicationsTable({ clubId }: Readonly<{ clubId: string }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<CommunicationRow>(client, CLUB_WHATSAPP_COMMUNICATIONS, 'clubWhatsappCommunications', { extraVariables: { clubId } }, [clubId]);
  const cols = useMemo(() => columns(t), [t]);
  return (
    <DuncitTable<CommunicationRow>
      ariaLabel={t('directory.clubs.whatsapp.logTitle')}
      tableId="club-whatsapp-communications"
      columns={cols}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('directory.clubs.whatsapp.logEmpty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
    />
  );
}
