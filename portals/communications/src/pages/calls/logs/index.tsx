import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { DuncitTabs, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { CRM_CALL_PROVIDERS, CRM_CALL_PROVIDER_LABEL_KEYS, type CrmCallProvider } from '@duncit/utils';
import CallDrawer from '../drawer';
import { CRM_CALL_LOGS_TABLE, type CallLogRow } from '../queries';
import { useCallLogColumns } from './columns';

type CarrierTab = 'ALL' | CrmCallProvider;

const getRowId = (row: CallLogRow) => row.id;

/**
 * Calls › All Calls: every CRM call, server-paged, narrowed to one carrier by
 * the tab strip (kept in the URL as `?carrier=`). A row opens the call drawer.
 */
export default function CallLogsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const items = useMemo<DuncitTabItem<CarrierTab>[]>(
    () => [
      { value: 'ALL', label: t('tech.calls.carrierAll') },
      ...CRM_CALL_PROVIDERS.map((provider) => ({ value: provider, label: t(CRM_CALL_PROVIDER_LABEL_KEYS[provider]) })),
    ],
    [t]
  );
  const tabs = useTabParam<CarrierTab>({ items, fallback: 'ALL', param: 'carrier' });
  const provider = tabs.value === 'ALL' ? null : tabs.value;
  const fetchRows = useApolloTableFetch<CallLogRow>(
    client,
    CRM_CALL_LOGS_TABLE,
    'crmCallLogsTable',
    { extraVariables: { provider } },
    [provider]
  );
  const columns = useCallLogColumns();
  const [open, setOpen] = useState<CallLogRow | null>(null);
  const updateRowRef = useRef<((row: CallLogRow) => void) | null>(null);
  const close = useCallback(() => setOpen(null), []);
  // A refreshed cost repaints the drawer and its row without reloading the page.
  const onUpdated = useCallback((row: CallLogRow) => {
    setOpen(row);
    updateRowRef.current?.(row);
  }, []);

  return (
    <Stack spacing={2}>
      <PageHeader title={t('tech.calls.logsTitle')} subtitle={t('tech.calls.logsSubtitle')} />
      <DuncitTabs {...tabs} aria-label={t('tech.calls.carriersLabel')} />
      <DuncitTable<CallLogRow>
        tableId="communications-call-logs"
        ariaLabel={t('tech.calls.logsTitle')}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        onRowClick={setOpen}
        updateRowRef={updateRowRef}
        emptyText={t('tech.calls.noCallLogs')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('tech.calls.searchCalls')}
      />
      <CallDrawer log={open} onClose={close} onUpdated={onUpdated} />
    </Stack>
  );
}
