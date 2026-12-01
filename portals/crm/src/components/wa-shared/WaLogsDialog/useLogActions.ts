import { useMutation } from '@apollo/client/react';
import type { MutationWaConnectArgs, MutationWaExplainGatewayLogArgs } from '@duncit/gql-types';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { useWaAction } from '../useWaAction';
import { WA_CONNECT, type WaAccount } from '../waAccounts.gql';
import { WA_EXPLAIN_GATEWAY_LOG, WA_OPS_STATUS, WA_PAUSE_ALL_BROADCASTS, type WaGatewayLogRow } from '../waOps.gql';

/** What a person can do about one gateway log: run its suggested action, or have AI explain it. */
export function useLogActions(onChanged: (log: WaGatewayLogRow) => void) {
  const { t } = useTranslation();
  const { run, saving, error, clearError } = useWaAction('WaLogsDialog');
  const refetchQueries = [WA_OPS_STATUS];
  const [connect] = useMutation<{ waConnect: WaAccount }, MutationWaConnectArgs>(WA_CONNECT, { refetchQueries });
  const [pauseAll] = useMutation<{ waPauseAllBroadcasts: number }>(WA_PAUSE_ALL_BROADCASTS, { refetchQueries });
  const [explainMut, explaining] = useMutation<{ waExplainGatewayLog: WaGatewayLogRow }, MutationWaExplainGatewayLogArgs>(
    WA_EXPLAIN_GATEWAY_LOG,
  );

  /** Restart the account a log is about; the first one when it is about the gateway itself. */
  const reconnect = (accountId: string | null) =>
    run('reconnect', async () => {
      await connect({ variables: { restart: true, account_id: accountId } });
      notify(t('crmWaGen.logs.reconnecting'), 'success');
    });
  const pause = () =>
    run('pauseAll', async () => {
      const { data } = await pauseAll();
      notify(t('crmWaGen.logs.paused', { count: data?.waPauseAllBroadcasts ?? 0 }), 'success');
    });
  const explain = (id: string) =>
    run('explain', async () => {
      const { data } = await explainMut({ variables: { id } });
      if (data?.waExplainGatewayLog) onChanged(data.waExplainGatewayLog);
    });

  return { reconnect, pause, explain, saving, explaining: explaining.loading, error, clearError };
}
