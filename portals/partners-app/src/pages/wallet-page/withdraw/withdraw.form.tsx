import { useEffect } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { PayoutAccountPicker } from '@duncit/verification/mui';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { MY_PAYOUT_ACCOUNTS, REQUEST_WITHDRAWAL } from '../queries';
import {
  blankWithdrawValues,
  buildWithdrawInput,
  defaultPayoutAccountId,
  makeWithdrawSchema,
  type WithdrawValues,
} from '@duncit/forms/schemas';
import type { PayoutAccount } from './withdraw.types';

interface Props {
  open: boolean;
  maxAmount: number;
  /** Role-wise floor from the server; 0 when none applies. */
  minAmount: number;
  currency: string;
  onClose: () => void;
  onDone: () => void;
}

/**
 * Withdraw to one of the partner's VERIFIED accounts. "Change account" opens
 * Verification, where the ₹1 check adds another. Same dialog as mWeb and the app.
 */
export default function WithdrawForm({ open, maxAmount, minAmount, currency, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const accountsQuery = useQuery<{ myPayoutAccounts: PayoutAccount[] }>(MY_PAYOUT_ACCOUNTS, { skip: !open, fetchPolicy: 'cache-and-network' });
  const accounts = accountsQuery.data?.myPayoutAccounts ?? [];
  const firstAccount = defaultPayoutAccountId(accounts);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<WithdrawValues, any, WithdrawValues>({
    resolver: zodResolver(makeWithdrawSchema(maxAmount, minAmount, t)) as unknown as Resolver<WithdrawValues, any, WithdrawValues>,
    defaultValues: blankWithdrawValues,
  });
  const [request, state] = useMutation<any>(REQUEST_WITHDRAWAL);

  useEffect(() => {
    reset({ ...blankWithdrawValues, account_id: firstAccount });
  }, [open, firstAccount, reset]);

  const submit = handleSubmit(async (values) => {
    const account = accounts.find((a) => a.id === values.account_id);
    // The list refreshed and the picked account left it: ask for a fresh pick.
    if (!account) {
      setError('account_id', { message: t('withdraw.chooseAccount') });
      return;
    }
    // A refusal is shown from the mutation's error state; keep the dialog open.
    const sent = await request({ variables: { input: buildWithdrawInput(values, account) } }).then(
      () => true,
      () => false
    );
    if (sent) onDone();
  });

  const changeAccount = () => {
    onClose();
    navigate('/verification');
  };

  const loadingAccounts = accountsQuery.loading && !accountsQuery.data;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle sx={{ fontWeight: 900 }}>{t('partners.walletPage.withdrawFromWallet')}</DialogTitle>
      <DialogContent dividers>
        <Stack component="form" id="withdraw-form" onSubmit={submit} spacing={2} sx={{ pt: 0.5 }}>
          <TextField
            label={t('partners.walletPage.amountMax', { vars: { max: `${currency}${maxAmount.toFixed(2)}` } })}
            type="number"
            required
            {...register('amount')}
            error={!!errors.amount}
            helperText={errors.amount?.message}
            slotProps={{ htmlInput: { 'data-testid': 'withdraw-amount-input' } }}
          />
          <PayoutAccountPicker
            control={control}
            accounts={accounts}
            loading={loadingAccounts}
            loadError={accountsQuery.error?.message}
            fieldError={errors.account_id?.message}
            onChangeAccount={changeAccount}
            t={t}
            loadingLabel={t('shell.a11y.loading')}
          />
          {state.error && (
            <Alert severity="error" data-testid="withdraw-error">
              {state.error.message}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={state.loading}>
          {t('shell.common.cancel')}
        </DuncitButton>
        <DuncitButton
          type="submit"
          form="withdraw-form"
          variant="contained"
          loading={state.loading}
          disabled={accounts.length === 0}
          sx={{ borderRadius: 999, fontWeight: 900 }}
          data-testid="withdraw-submit"
        >
          {state.loading ? t('partners.walletPage.requesting') : t('partners.walletPage.requestWithdrawal')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
