import { useMutation } from '@apollo/client/react';
import { useTranslation } from '@duncit/app-settings';
import { runAction } from '../../lib/run-action';
import type { BankChangeFormOutput } from './bank-change';
import {
  CANCEL_MY_BANK_CHANGE,
  MY_BANK_ACCOUNT,
  REQUEST_MY_BANK_CHANGE,
  type CancelBankChangeData,
  type CancelBankChangeVars,
  type RequestBankChangeData,
  type RequestBankChangeVars,
} from './queries';

/** Asking HR for a new salary account, and withdrawing the ask. Both re-read the account. */
export function useBankActions() {
  const { t } = useTranslation();
  const refetchQueries = [MY_BANK_ACCOUNT];
  const [requestMyBankChange] = useMutation<RequestBankChangeData, RequestBankChangeVars>(REQUEST_MY_BANK_CHANGE, { refetchQueries });
  const [cancelMyBankChange] = useMutation<CancelBankChangeData, CancelBankChangeVars>(CANCEL_MY_BANK_CHANGE, { refetchQueries });
  const failure = t('employeeSelf.bank.toast.failed');

  return {
    request: (input: BankChangeFormOutput) =>
      runAction(() => requestMyBankChange({ variables: { input } }), {
        where: 'BankAccountPage',
        action: 'requestMyBankChange',
        success: t('employeeSelf.bank.toast.requested'),
        failure,
      }),
    withdraw: (id: string) =>
      runAction(() => cancelMyBankChange({ variables: { id } }), {
        where: 'BankAccountPage',
        action: 'cancelMyBankChange',
        success: t('employeeSelf.bank.toast.withdrawn'),
        failure,
      }),
  };
}
