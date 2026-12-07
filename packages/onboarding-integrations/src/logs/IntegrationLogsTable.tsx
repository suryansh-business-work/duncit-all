import { useMemo, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { useDateFormat } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';

import { useTranslation } from '../i18n';
import { ONBOARDING_INTEGRATION_LOGS_TABLE, RETRY_ONBOARDING_DELIVERY } from '../queries';
import type { IntegrationLog } from '../types';
import { logColumns } from './logColumns';
import LogDrawer from './LogDrawer';

const rowId = (row: IntegrationLog) => row.id;

/**
 * Onboarding › Integration Logs and the Developers portal's log tab: every API
 * request, callback, WhatsApp message, email, meeting event and MCP call, with
 * server-side search, filters and paging. Credentials, codes and contact
 * details are masked before a row is stored.
 */
export default function IntegrationLogsTable({ tableId = 'onboarding-integration-logs' }: Readonly<{ tableId?: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const client = useApolloClient();
  const [open, setOpen] = useState<IntegrationLog | null>(null);
  const [retry] = useMutation(RETRY_ONBOARDING_DELIVERY);
  const fetchRows = useApolloTableFetch<IntegrationLog>(client, ONBOARDING_INTEGRATION_LOGS_TABLE, 'onboardingIntegrationLogsTable');
  const columns = useMemo(() => logColumns({ t, formatDateTime, onView: setOpen }), [t, formatDateTime]);

  const onRetry = async (deliveryId: string) => {
    try {
      await retry({ variables: { id: deliveryId } });
      notifySuccess(t('onboardingIntegrations.deliveries.retried'));
      setOpen(null);
    } catch (caught) {
      notifyError(caught instanceof Error && caught.message ? caught.message : t('onboardingIntegrations.deliveries.retryFailed'));
    }
  };

  return (
    <>
      <DuncitTable<IntegrationLog>
        tableId={tableId}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={rowId}
        emptyText={t('onboardingIntegrations.logs.empty')}
        searchPlaceholder={t('onboardingIntegrations.logs.search')}
      />
      <LogDrawer log={open} formatDateTime={formatDateTime} onClose={() => setOpen(null)} onRetry={onRetry} />
    </>
  );
}
