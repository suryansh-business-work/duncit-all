import { useMutation } from '@apollo/client/react';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { crmFormatCallCost, parseApiError } from '@duncit/utils';
import { REFRESH_CRM_CALL_COST, type CallLogRow } from '../queries';

interface Props {
  logId: string;
  onUpdated: (row: CallLogRow) => void;
}

/**
 * Reads a Vobiz call's cost again from its call record. It is read on its own
 * after each call; this is for the one Vobiz had not billed yet.
 */
export default function RefreshCostButton({ logId, onUpdated }: Readonly<Props>) {
  const { t } = useTranslation();
  const [refresh, { loading }] = useMutation(REFRESH_CRM_CALL_COST);

  const onClick = async () => {
    try {
      const { data } = await refresh({ variables: { log_id: logId } });
      const updated = data?.refreshCrmCallCost ?? null;
      if (updated) onUpdated(updated);
      const cost = updated ? crmFormatCallCost(updated.cost_amount, updated.cost_currency) : '';
      if (cost) notify(t('tech.calls.costUpdated', { vars: { cost } }), 'success');
      else notify(t('tech.calls.costStillPending'), 'info');
    } catch (error) {
      notify(parseApiError(error), 'error');
    }
  };

  return (
    <DuncitButton size="small" variant="outlined" startIcon={<RefreshIcon />} loading={loading} onClick={onClick}>
      {t('tech.calls.refreshCost')}
    </DuncitButton>
  );
}
