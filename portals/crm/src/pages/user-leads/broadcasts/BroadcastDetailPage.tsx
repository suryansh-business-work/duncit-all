import { useEffect, useRef } from 'react';
import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Alert, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { BackHeader, QueryGuard } from '@duncit/ui';
import { WA_OPS_POLL_MS, waBroadcastStatusView } from '@duncit/utils';
import CodeChip from '../../../components/wa-shared/CodeChip';
import WaOpsButtons from '../../../components/wa-shared/WaOpsButtons';
import { WA_OPS_STATUS, type WaOpsStatusData } from '../../../components/wa-shared/waOps.gql';
import { WA_BROADCAST, type BroadcastRow } from '../waLeads.gql';
import BroadcastActions from './BroadcastActions';
import BroadcastSummary from './BroadcastSummary';
import RecipientsTable from './RecipientsTable';

/** One bulk send: its message, how far it is, what can be done with it, and everyone it covers. */
export default function BroadcastDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const refetchRef = useRef<(() => void) | null>(null);
  const { data, loading, error, startPolling, stopPolling } = useQuery<{ waBroadcast: BroadcastRow | null }>(WA_BROADCAST, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  // The same document as the header's buttons, so both share one request.
  const { data: status } = useQuery<WaOpsStatusData>(WA_OPS_STATUS, { fetchPolicy: 'cache-and-network' });
  const broadcast = data?.waBroadcast ?? null;
  const running = broadcast?.status === 'RUNNING';
  const stopped = status?.waSafety.health === 'STOP';
  // Moves with every recipient that is settled, so the table is read again only when it changed.
  const settled = broadcast ? broadcast.sent + broadcast.failed + broadcast.skipped + broadcast.replied : 0;
  const lastSettled = useRef(settled);

  useEffect(() => {
    if (running) startPolling(WA_OPS_POLL_MS);
    else stopPolling();
  }, [running, startPolling, stopPolling]);

  useEffect(() => {
    if (lastSettled.current === settled) return;
    lastSettled.current = settled;
    refetchRef.current?.();
  }, [settled]);

  return (
    <Stack spacing={2} data-testid="wa-broadcast-page">
      <BackHeader
        backTo="/user-leads?selectedtab=broadcasts"
        backAriaLabel={t('crmWaLeads.broadcast.back')}
        title={broadcast?.name ?? t('crmWaLeads.broadcast.title')}
        titleWeight={800}
        actions={
          <>
            {broadcast && <CodeChip view={waBroadcastStatusView(broadcast.status)} />}
            <WaOpsButtons />
          </>
        }
      />
      <QueryGuard
        loading={loading && !broadcast}
        error={broadcast ? undefined : error}
        notFound={!broadcast}
        notFoundText={t('crmWaLeads.broadcast.notFound')}
        notFoundSeverity="warning"
      >
        {() =>
          broadcast && (
            <Stack spacing={2}>
              {stopped && broadcast.status !== 'DONE' && <Alert severity="error">{t('crmWaLeads.send.stopped')}</Alert>}
              <BroadcastActions broadcast={broadcast} stopped={stopped} onChanged={() => refetchRef.current?.()} />
              <BroadcastSummary broadcast={broadcast} />
              <RecipientsTable broadcastId={id} refetchRef={refetchRef} />
            </Stack>
          )
        }
      </QueryGuard>
    </Stack>
  );
}
