import { useCallback, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { CRM_CALL_LOGS_TABLE, type CallLogRow, type VobizRecordRow } from '../queries';

/**
 * Opens the CRM call a Vobiz record belongs to. The record's uuid is the call's
 * external id, which the Calls table searches, so the call is read through the
 * same query (and the same roles) as All Calls.
 */
export function useCallLookup() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const [log, setLog] = useState<CallLogRow | null>(null);

  const open = useCallback(
    async (record: VobizRecordRow) => {
      try {
        const { data } = await client.query({
          query: CRM_CALL_LOGS_TABLE,
          variables: { provider: 'VOBIZ', query: { search: record.uuid, page: 1, page_size: 10 } },
          fetchPolicy: 'network-only',
        });
        const found = data?.crmCallLogsTable.rows.find((row) => row.id === record.log_id);
        if (found) setLog(found);
        else notify(t('tech.calls.callNotFound'), 'warning');
      } catch (error) {
        notify(parseApiError(error), 'error');
      }
    },
    [client, t]
  );
  const close = useCallback(() => setLog(null), []);

  return { log, open, close, update: setLog };
}
