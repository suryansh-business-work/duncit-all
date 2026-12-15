import { useEffect } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { Alert, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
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
  /** Role-wise Minimum Withdrawal Amount as sent by the server. 0 = no floor. */
  minAmount: number;
  currency: string;
  onClose: () => void;
  onDone: () => void;
}

/** "Label · where it pays", the way the picker names a verified account. */
const accountText = (a: PayoutAccount) => [a.label || a.account_holder_name, a.destination_masked].filter(Boolean).join(' · ');

/**
 * Withdraw to one of the person's VERIFIED accounts. "Change account" opens
 * Verification, where the ₹1 check adds another; nothing is typed here.
 */
export default function WithdrawForm({ open, maxAmount, minAmount, currency, onClose, onDone }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const accountsQuery = useQuery<{ myPayoutAccounts: PayoutAccount[] }>(MY_PAYOUT_ACCOUNTS, {
    skip: !open,
    fetchPolicy: 'cache-and-network',
  });
  const accounts = accountsQuery.data?.myPayoutAccounts ?? [];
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
  const [request, state] = useMutation(REQUEST_WITHDRAWAL);
  const minHint = minAmount > 0 ? t('mweb.wallet.minimumHint', { vars: { amount: formatMoney(minAmount, { symbol: currency }) } }) : undefined;
  const firstAccount = defaultPayoutAccountId(accounts);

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
    // A refusal is shown from the mutation's error state (withdraw-error); keep the dialog open.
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
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" data-testid="withdraw-dialog">
      <DialogTitle sx={{ fontWeight: 700 }}>{t('mweb.wallet.withdrawFromWallet')}</DialogTitle>
      <DialogContent dividers>
        <Stack component="form" id="withdraw-form" onSubmit={submit} spacing={2} sx={{ pt: 0.5 }}>
          <TextField
            label={t('mweb.wallet.amountMax', { vars: { max: `${currency}${maxAmount.toFixed(2)}` } })}
            type="number"
            required
            {...register('amount')}
            error={!!errors.amount}
            helperText={errors.amount?.message ?? minHint}
            data-testid="withdraw-amount"
            slotProps={{ htmlInput: { 'data-testid': 'withdraw-amount-input' } }}
          />
          {loadingAccounts && <CircularProgress size={24} aria-label={t('mweb.a11y.loading')} data-testid="withdraw-accounts-loading" />}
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
        <DuncitButton onClick={onClose} disabled={state.loading} data-testid="withdraw-cancel">
          {t('mweb.common.cancel')}
        </DuncitButton>
        <DuncitButton
          type="submit"
          form="withdraw-form"
          variant="contained"
          disabled={state.loading || accounts.length === 0}
          sx={{ borderRadius: 999, fontWeight: 700 }}
          data-testid="withdraw-submit"
        >
          {state.loading ? t('mweb.wallet.requesting') : t('mweb.wallet.requestWithdrawal')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
