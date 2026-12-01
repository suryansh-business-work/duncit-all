import { useMutation } from '@apollo/client/react';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import type { MutationWaResolveGatewayLogsArgs } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { WaResolveLogForm, type WaResolveLogFormValues } from '../../../forms/wa-resolve-log';
import { useWaAction } from '../useWaAction';
import { WA_OPS_STATUS, WA_RESOLVE_GATEWAY_LOGS } from '../waOps.gql';

interface Props {
  /** The logs to mark; the dialog is closed while empty. */
  ids: readonly string[];
  onClose: () => void;
  onResolved: () => void;
}

/** Mark the ticked logs, or the open one, as handled. */
export default function ResolveLogsDialog({ ids, onClose, onResolved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { run, saving, error, clearError } = useWaAction('WaLogsDialog');
  const [resolve] = useMutation<{ waResolveGatewayLogs: number }, MutationWaResolveGatewayLogsArgs>(WA_RESOLVE_GATEWAY_LOGS, {
    refetchQueries: [WA_OPS_STATUS],
  });

  const submit = async ({ note }: WaResolveLogFormValues) => {
    const ok = await run('resolve', async () => {
      const { data } = await resolve({ variables: { ids: [...ids], note: note || null } });
      notify(t('crmWaGen.logs.resolved', { count: data?.waResolveGatewayLogs ?? 0 }), 'success');
    });
    if (ok) onResolved();
  };
  const close = () => {
    clearError();
    onClose();
  };

  return (
    <Dialog open={ids.length > 0} onClose={close} fullWidth maxWidth="xs" aria-labelledby="wa-resolve-title">
      <DialogTitle id="wa-resolve-title">{t('crmWaGen.logs.resolveTitle', { count: ids.length })}</DialogTitle>
      <DialogContent sx={{ '&&': { pt: 1 } }}>
        <WaResolveLogForm
          count={ids.length}
          busy={saving}
          error={error}
          onSubmit={(values) => fireAndForget(submit(values), logs.portal.crm, 'WaLogsDialog', 'submitResolve')}
        />
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={close}>{t('shell.common.cancel')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
