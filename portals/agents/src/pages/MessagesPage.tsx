import { useMemo } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Typography } from '@mui/material';
import { formatDateTime, useTranslation } from '@duncit/app-settings';
import { SectionCard } from '@duncit/ui';
import { DuncitTable, useApolloTableFetch, type DuncitColumn, type Translate } from '@duncit/table';
import { AGENTS_WHATSAPP_MESSAGES, type MessageRow } from '../queries';

const STATUSES = ['SENT', 'DELIVERED', 'READ', 'FAILED', 'SUPPRESSED', 'SKIPPED', 'SENDING'].map((value) => ({ value, label: value }));
const PROVIDERS = ['OPENWA', 'AISENSY'].map((value) => ({ value, label: value }));

const columns = (t: Translate): DuncitColumn<MessageRow>[] => [
  { field: 'created_at', headerName: t('agents.messages.col.when'), width: 170, type: 'date', valueGetter: (row) => formatDateTime(row.created_at) },
  { field: 'provider', headerName: t('agents.messages.col.provider'), width: 130, type: 'enum', options: PROVIDERS },
  { field: 'destination_name', headerName: t('agents.messages.col.to'), width: 200, type: 'text', sortable: false, valueGetter: (row) => row.destination_name || row.destination },
  { field: 'text', headerName: t('agents.messages.col.text'), flex: 1, minWidth: 240, type: 'text', sortable: false, valueGetter: (row) => row.text.split('\n').find(Boolean) ?? '' },
  { field: 'trigger', headerName: t('agents.messages.col.trigger'), width: 170, type: 'text', sortable: false },
  { field: 'initiated_by_name', headerName: t('agents.messages.col.by'), width: 160, type: 'text', sortable: false },
  { field: 'status', headerName: t('agents.messages.col.status'), width: 130, type: 'enum', options: STATUSES },
  { field: 'error', headerName: t('agents.messages.col.reason'), width: 220, type: 'text', sortable: false },
];

const getRowId = (row: MessageRow) => row.id;

/** Every WhatsApp message the automations and the people behind them sent, from the one communication log. */
export default function MessagesPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<MessageRow>(client, AGENTS_WHATSAPP_MESSAGES, 'whatsappCommunicationsTable');
  const cols = useMemo(() => columns(t), [t]);
  return (
    <SectionCard title={t('agents.messages.title')}>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {t('agents.messages.hint')}
      </Typography>
      <DuncitTable<MessageRow> ariaLabel={t('agents.messages.title')} tableId="agents-messages" columns={cols} fetchRows={fetchRows} getRowId={getRowId} emptyText={t('agents.messages.empty')} defaultSort={{ field: 'created_at', dir: 'desc' }} />
    </SectionCard>
  );
}
