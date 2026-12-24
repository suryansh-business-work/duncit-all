import { useEffect, useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { DuncitTable, clientTableFetch } from '@duncit/table';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '../i18n';
import { shouldPollDeliveries } from '../meeting';
import { CANCEL_NOTETAKER_DELIVERY, NOTETAKER_DELIVERIES, RETRY_NOTETAKER_DELIVERY, type NotetakerDeliveryRow } from '../operations';
import { useRun } from '../run';
import { deliveryColumns } from './deliveryColumns';

/** While a message waits or is on its way, the tab re-reads this often. */
const POLL_MS = 10000;
const getRowId = (row: NotetakerDeliveryRow) => row.id;
const searchOf = (row: NotetakerDeliveryRow) => [row.rule_label, row.target, row.error].join(' ');

/** The Deliveries tab: what the console's send rules sent (or will send) to others for this meeting, with Send again and Cancel. */
export default function DeliveriesPanel({ meetingId }: Readonly<{ meetingId: string }>) {
  const { t } = useTranslation();
  const run = useRun();
  const { data, loading, error, startPolling, stopPolling } = useQuery<{ notetakerDeliveries: NotetakerDeliveryRow[] }>(NOTETAKER_DELIVERIES, {
    variables: { meeting_id: meetingId },
    fetchPolicy: 'cache-and-network',
  });
  const [retry, retrying] = useMutation(RETRY_NOTETAKER_DELIVERY);
  const [cancel, cancelling] = useMutation(CANCEL_NOTETAKER_DELIVERY);
  const rows = useMemo(() => data?.notetakerDeliveries ?? [], [data]);
  const polling = shouldPollDeliveries(rows);
  useEffect(() => {
    if (!polling) return undefined;
    startPolling(POLL_MS);
    return () => stopPolling();
  }, [polling, startPolling, stopPolling]);

  const columns = useMemo(
    () =>
      deliveryColumns(t, {
        disabled: retrying.loading || cancelling.loading,
        onRetry: (row) => run(() => retry({ variables: { id: row.id } }), t('notetaker.toast.deliveryRetried')),
        onCancel: (row) => run(() => cancel({ variables: { id: row.id } }), t('notetaker.toast.deliveryCancelled')),
      }),
    [t, run, retry, cancel, retrying.loading, cancelling.loading],
  );
  const fetchRows = useMemo(() => clientTableFetch(rows, searchOf, columns), [rows, columns]);
  // The table reads its rows when it opens: a changed status or count opens it again on the new rows.
  const signature = rows.map((row) => `${row.id}:${row.status}:${row.attempts}`).join(',');

  return (
    <Stack spacing={1} data-testid="notetaker-deliveries">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('notetaker.delivery.panelTitle')}
      </Typography>
      <QueryGuard loading={loading && !data} error={data ? undefined : error}>
        <DuncitTable<NotetakerDeliveryRow>
          key={signature}
          tableId="notetaker-deliveries"
          ariaLabel={t('notetaker.tab.deliveries')}
          columns={columns}
          fetchRows={fetchRows}
          getRowId={getRowId}
          emptyText={t('notetaker.delivery.panelEmpty')}
          searchPlaceholder={t('notetaker.table.search')}
        />
      </QueryGuard>
    </Stack>
  );
}
