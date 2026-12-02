import { useCallback } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack, alpha, useTheme } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { levelTone } from '../labels';
import { CRM_CALL_EVENTS_TABLE, type CrmCallEvent } from '../queries';
import { useCallEventColumns } from './columns';

const getRowId = (row: CrmCallEvent) => row.id;

/**
 * Calls › Event Log: every event of every call, server-paged — webhooks,
 * statuses, AI turns with their latency, recordings, costs and errors.
 * Warnings and errors are tinted so they stand out of the stream.
 */
export default function CallEventsPage() {
  const { t } = useTranslation();
  const theme = useTheme();
  const client = useApolloClient();
  const fetchRows = useApolloTableFetch<CrmCallEvent>(client, CRM_CALL_EVENTS_TABLE, 'crmCallEventsTable');
  const columns = useCallEventColumns();
  const getRowStyle = useCallback(
    (row: CrmCallEvent) => {
      const tone = levelTone(row.level);
      return tone === 'default' ? undefined : { background: alpha(theme.palette[tone].main, 0.08) };
    },
    [theme]
  );

  return (
    <Stack spacing={2}>
      <PageHeader title={t('tech.calls.eventsTitle')} subtitle={t('tech.calls.eventsSubtitle')} />
      <DuncitTable<CrmCallEvent>
        tableId="communications-call-events"
        ariaLabel={t('tech.calls.eventsTitle')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        getRowStyle={getRowStyle}
        emptyText={t('tech.calls.noEventsYet')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('tech.calls.searchEvents')}
      />
    </Stack>
  );
}
