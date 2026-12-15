import { useEffect } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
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

/** "Label · where it pays", the way the picker names a verified account. */
const accountText = (a: PayoutAccount) => `${a.label || a.account_holder_name} · ${a.destination_masked}`;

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
  const noAccount = !loadingAccounts && !accountsQuery.error && accounts.length === 0;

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
          {loadingAccounts && <CircularProgress size={24} aria-label={t('shell.a11y.loading')} data-testid="withdraw-accounts-loading" />}
          {accountsQuery.error && (
            <Alert severity="error" data-testid="withdraw-accounts-error">
              {accountsQuery.error.message}
            </Alert>
          )}
          {noAccount && (
            <Alert severity="info" data-testid="withdraw-no-account">
              {t('withdraw.account.none')}
            </Alert>
          )}
          {accounts.length > 0 && (
            <Controller
              name="account_id"
              control={control}
              render={({ field }) => (
                <TextField
                  select
                  label={t('withdraw.account.label')}
                  {...field}
                  error={!!errors.account_id}
                  helperText={errors.account_id?.message ?? t('withdraw.account.hint')}
                  data-testid="withdraw-account"
                >
                  {accounts.map((a) => (
                    <MenuItem key={a.id} value={a.id} data-testid={`withdraw-account-${a.id}`}>
                      {accountText(a)}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            />
          )}
          <DuncitButton variant="text" onClick={changeAccount} sx={{ alignSelf: 'flex-start' }} data-testid="withdraw-change-account">
            {noAccount ? t('withdraw.account.verify') : t('withdraw.account.change')}
          </DuncitButton>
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
