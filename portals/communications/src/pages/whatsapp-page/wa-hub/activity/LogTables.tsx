import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { ACTION_LABEL, PROVIDER_LABEL, RECIPIENT_LABEL, labelOf } from '../labels';
import { WHATSAPP_COMMUNICATIONS_TABLE, WHATSAPP_GROUP_ACTIONS_TABLE, type CommunicationRow, type GroupActionRow } from '../queries';

const SOURCES = ['MANUAL', 'AUTOMATION', 'BOT', 'MCP'].map((value) => ({ value, label: value }));
const STATUSES = ['SENT', 'DELIVERED', 'READ', 'FAILED', 'SUPPRESSED', 'SKIPPED', 'SENDING'].map((value) => ({ value, label: value }));

const messageColumns = (t: Translate): DuncitColumn<CommunicationRow>[] => [
  { field: 'created_at', headerName: t('marketing.waHub.col.when'), width: 170, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
  { field: 'provider', headerName: t('marketing.waHub.col.provider'), width: 190, type: 'enum', sortable: false, options: Object.keys(PROVIDER_LABEL).map((value) => ({ value, label: labelOf(PROVIDER_LABEL, value, t) })), valueGetter: (row) => labelOf(PROVIDER_LABEL, row.provider, t) },
  { field: 'recipient_kind', headerName: t('marketing.waHub.col.recipient'), width: 110, type: 'enum', sortable: false, options: Object.keys(RECIPIENT_LABEL).map((value) => ({ value, label: labelOf(RECIPIENT_LABEL, value, t) })), valueGetter: (row) => `${labelOf(RECIPIENT_LABEL, row.recipient_kind, t)} · ${row.destination_name || row.destination}` },
  { field: 'text', headerName: t('marketing.waHub.col.what'), flex: 1, minWidth: 240, type: 'text', sortable: false, valueGetter: (row) => row.text.split('\n').find(Boolean) ?? row.trigger },
  { field: 'source', headerName: t('marketing.waHub.col.source'), width: 120, type: 'enum', sortable: false, options: SOURCES },
  { field: 'status', headerName: t('marketing.waHub.col.status'), width: 160, type: 'enum', options: STATUSES, valueGetter: (row) => (row.error ? `${row.status} · ${row.error}` : row.status) },
  { field: 'initiated_by_name', headerName: t('marketing.waHub.col.by'), width: 160, type: 'text', sortable: false },
];

const actionColumns = (t: Translate): DuncitColumn<GroupActionRow>[] => [
  { field: 'created_at', headerName: t('marketing.waHub.col.when'), width: 170, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
  { field: 'action', headerName: t('marketing.waHub.col.action'), width: 190, type: 'enum', options: Object.keys(ACTION_LABEL).map((value) => ({ value, label: labelOf(ACTION_LABEL, value, t) })), valueGetter: (row) => labelOf(ACTION_LABEL, row.action, t) },
  { field: 'group_name', headerName: t('marketing.waHub.col.group'), flex: 1, minWidth: 200, type: 'text', sortable: false, valueGetter: (row) => row.group_name || row.group_jid },
  { field: 'people_count', headerName: t('marketing.waHub.col.people'), width: 100, type: 'number', sortable: false },
  { field: 'source', headerName: t('marketing.waHub.col.source'), width: 120, type: 'enum', options: SOURCES },
  { field: 'ok', headerName: t('marketing.waHub.col.status'), width: 220, type: 'boolean', valueGetter: (row) => (row.ok ? t('marketing.waHub.worked') : t('marketing.waHub.refused', { vars: { reason: row.error } })) },
  { field: 'initiated_by_name', headerName: t('marketing.waHub.col.by'), width: 160, type: 'text', sortable: false },
];

const messageId = (row: CommunicationRow) => row.id;
const actionId = (row: GroupActionRow) => row.id;

/** Every message in the communication log, and every change made to a group, newest first. */
export default function LogTables() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchMessages = useApolloTableFetch<CommunicationRow>(client, WHATSAPP_COMMUNICATIONS_TABLE, 'whatsappCommunicationsTable');
  const fetchActions = useApolloTableFetch<GroupActionRow>(client, WHATSAPP_GROUP_ACTIONS_TABLE, 'whatsappGroupActionsTable');
  const messages = useMemo(() => messageColumns(t), [t]);
  const actions = useMemo(() => actionColumns(t), [t]);
  return (
    <>
      <SectionCard title={t('marketing.waHub.messagesLog')}>
        <DuncitTable<CommunicationRow> ariaLabel={t('marketing.waHub.messagesLog')} tableId="wa-hub-messages" columns={messages} fetchRows={fetchMessages} getRowId={messageId} emptyText={t('marketing.waHub.none')} defaultSort={{ field: 'created_at', dir: 'desc' }} />
      </SectionCard>
      <SectionCard title={t('marketing.waHub.groupActionsLog')}>
        <DuncitTable<GroupActionRow> ariaLabel={t('marketing.waHub.groupActionsLog')} tableId="wa-hub-group-actions-log" columns={actions} fetchRows={fetchActions} getRowId={actionId} emptyText={t('marketing.waHub.none')} defaultSort={{ field: 'created_at', dir: 'desc' }} />
      </SectionCard>
    </>
  );
}
