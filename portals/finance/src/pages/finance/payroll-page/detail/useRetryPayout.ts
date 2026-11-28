import { useCallback } from 'react';
import { useMutation } from '@apollo/client/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { FINANCE_RETRY_PAYROLL_PAYOUT, type PayrollLineRow } from '../queries';

/**
 * Get one salary's payout moving again, or ask Razorpay where it stands. The
 * server decides which from the payout itself; a refusal is shown as a toast,
 * like the other money-out tables.
 */
export function useRetryPayout(onDone: () => void) {
  const { t } = useTranslation();
  const [retry, { loading }] = useMutation(FINANCE_RETRY_PAYROLL_PAYOUT);

  const retryLine = useCallback(
    async (line: PayrollLineRow) => {
      try {
        await retry({ variables: { line_id: line.id } });
        notifySuccess(t('financePayroll.lines.toastRetried'));
        onDone();
      } catch (e) {
        notifyError(parseApiError(e));
      }
    },
    [retry, t, onDone],
  );

  return { retryLine, retrying: loading };
}
