import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import AccountBalanceIcon from '@mui/icons-material/AccountBalance';
import UndoIcon from '@mui/icons-material/Undo';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { PageHeader, QueryGuard } from '@duncit/ui';
import NoHrRecord from '../../components/NoHrRecord';
import { CurrentAccountCard, PendingChangeCard } from './BankAccountCards';
import BankChangeDialog from './BankChangeDialog';
import BankHistoryList from './BankHistoryList';
import { MY_BANK_ACCOUNT, type MyBankAccountData } from './queries';
import { useBankActions } from './useBankActions';

/**
 * Employee > Bank Account: where my salary goes, and asking HR to change it.
 * A change is only a request — the salary keeps going to the current account
 * until HR approves it — and one can wait at a time.
 */
export default function BankAccountPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<MyBankAccountData>(MY_BANK_ACCOUNT, { fetchPolicy: 'cache-and-network' });
  const { request, withdraw } = useBankActions();
  const [changing, setChanging] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [busy, setBusy] = useState(false);
  const account = data?.myBankAccount ?? null;
  const pending = account?.pending ?? null;

  const confirmWithdraw = async (id: string) => {
    setBusy(true);
    const done = await withdraw(id);
    setBusy(false);
    if (done) setWithdrawing(false);
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        title={t('employeeSelf.bank.title')}
        subtitle={t('employeeSelf.bank.subtitle')}
        actions={
          account?.can_request && (
            <DuncitButton variant="contained" startIcon={<AccountBalanceIcon />} onClick={() => setChanging(true)} data-testid="bank-change-open">
              {t('employeeSelf.bank.change')}
            </DuncitButton>
          )
        }
      />
      <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={t('employeeSelf.bank.toast.loadFailed')}>
        {data && !account && <NoHrRecord body={t('employeeSelf.bank.noRecord')} testId="bank-no-record" />}
        {account && (
          <Stack spacing={3}>
            {!account.can_request && !pending && <Alert severity="info">{t('employeeSelf.bank.cannotRequest')}</Alert>}
            <CurrentAccountCard account={account.current} />
            {pending && (
              <PendingChangeCard
                change={pending}
                action={
                  <DuncitButton size="small" color="error" startIcon={<UndoIcon />} onClick={() => setWithdrawing(true)} data-testid="bank-withdraw">
                    {t('employeeSelf.bank.withdraw')}
                  </DuncitButton>
                }
              />
            )}
            <BankHistoryList history={account.history.filter((change) => change.id !== pending?.id)} />
          </Stack>
        )}
      </QueryGuard>
      <BankChangeDialog open={changing} onClose={() => setChanging(false)} onSubmit={request} />
      {pending && (
        <ConfirmDialog
          open={withdrawing}
          title={t('employeeSelf.bank.withdrawTitle')}
          message={t('employeeSelf.bank.withdrawBody')}
          confirmLabel={t('employeeSelf.bank.withdraw')}
          cancelLabel={t('employeeSelf.bank.keep')}
          destructive
          busy={busy}
          onConfirm={() => confirmWithdraw(pending.id)}
          onClose={() => setWithdrawing(false)}
        />
      )}
    </Stack>
  );
}
