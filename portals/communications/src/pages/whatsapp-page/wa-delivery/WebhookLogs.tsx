import { useCallback, useMemo, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { DuncitTable, type TableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/app-settings';
import WebhookDetail from './WebhookDetail';
import { webhookColumns, webhookVariables } from './webhookColumns';
import { AISENSY_WEBHOOK_LOGS, type WebhookRow } from './queries';

const getRowId = (row: WebhookRow) => row.id;

/**
 * Every post AiSensy made to the webhook, newest first and redacted: refused
 * ones and why, and for a receipt what processing did with it and which
 * message it matched. A failed or unmatched receipt can be replayed.
 */
export default function WebhookLogs() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [opened, setOpened] = useState<WebhookRow | null>(null);
  const columns = useMemo(() => webhookColumns(t), [t]);

  const fetchRows = useCallback<TableFetch<WebhookRow>>(
    async (query) => {
      const { data } = await client.query({ query: AISENSY_WEBHOOK_LOGS, variables: webhookVariables(query), fetchPolicy: 'network-only' });
      const page = data?.aisensyWebhookLogs;
      return { rows: page?.rows ?? [], total: page?.total ?? 0 };
    },
    [client]
  );
  const close = useCallback(() => setOpened(null), []);
  const replayed = useCallback((row: WebhookRow) => {
    setOpened(row);
    refetchRef.current?.();
  }, []);

  return (
    <>
      <DuncitTable<WebhookRow>
        tableId="communications-whatsapp-webhooks"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        emptyText={t('waDelivery.webhook.empty')}
        searchPlaceholder={t('waDelivery.webhook.search')}
        refetchRef={refetchRef}
        onRowClick={setOpened}
        ariaLabel={t('waDelivery.tabs.webhooks')}
      />
      <WebhookDetail row={opened} onClose={close} onReplayed={replayed} />
    </>
  );
}
