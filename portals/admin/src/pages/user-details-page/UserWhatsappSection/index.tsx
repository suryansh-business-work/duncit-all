import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { USER_WHATSAPP_MESSAGE_LOGS, type UserWhatsappRow } from './queries';

const STATUSES = ['SENDING', 'SENT', 'SKIPPED', 'FAILED'].map((value) => ({ value, label: value }));

const columns = (t: Translate): DuncitColumn<UserWhatsappRow>[] => [
  { field: 'created_at', headerName: t('admin.whatsappLog.when'), width: 180, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
  { field: 'event_key', headerName: t('admin.whatsappLog.message'), flex: 1, minWidth: 220, type: 'text' },
  { field: 'campaign', headerName: t('admin.whatsappLog.campaign'), width: 200, type: 'text', sortable: false },
  { field: 'destination', headerName: t('admin.whatsappLog.number'), width: 160, type: 'text', sortable: false },
  { field: 'status', headerName: t('admin.whatsappLog.status'), width: 120, type: 'enum', options: STATUSES },
  { field: 'reason', headerName: t('admin.whatsappLog.reason'), width: 240, type: 'text', sortable: false },
];

const getRowId = (row: UserWhatsappRow) => row.id;

/** Every WhatsApp template message sent, skipped or failed for this person, newest first, with why. */
export default function UserWhatsappSection({ userId }: Readonly<{ userId: string }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<UserWhatsappRow>(client, USER_WHATSAPP_MESSAGE_LOGS, 'userWhatsappMessageLogs', { extraVariables: { user_id: userId } }, [userId]);
  const cols = useMemo(() => columns(t), [t]);
  return (
    <DuncitTable<UserWhatsappRow>
      ariaLabel={t('admin.tabs.whatsapp')}
      tableId="admin-user-whatsapp"
      columns={cols}
      fetchRows={fetchRows}
      getRowId={getRowId}
      emptyText={t('admin.whatsappLog.empty')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
    />
  );
}
