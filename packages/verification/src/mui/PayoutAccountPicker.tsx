import { Controller, type Control } from 'react-hook-form';
import { Alert, CircularProgress, MenuItem, TextField } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import type { WithdrawValues } from '@duncit/forms/schemas';

/** A verified payout account as `myPayoutAccounts` returns it. */
export interface PayoutAccountOption {
  id: string;
  label?: string | null;
  account_holder_name?: string | null;
  destination_masked?: string | null;
}

interface Props {
  control: Control<WithdrawValues, unknown, WithdrawValues>;
  accounts: readonly PayoutAccountOption[];
  /** True only while the first load is running (nothing to show yet). */
  loading: boolean;
  /** Why the accounts could not be loaded. */
  loadError?: string;
  /** The account_id field's validation message. */
  fieldError?: string;
  /** "Change account" / "Verify an account": the host opens Verification. */
  onChangeAccount: () => void;
  /** The host surface's translator: the `withdraw.*` copy ships in every surface's bundle. */
  t: (key: string) => string;
  /** The host surface's spoken "Loading" label. */
  loadingLabel: string;
}

/** "Label · where it pays", the way the picker names a verified account. Pure. */
export const payoutAccountText = (a: PayoutAccountOption) =>
  [a.label || a.account_holder_name, a.destination_masked].filter(Boolean).join(' · ');

/**
 * Where a withdrawal is paid: one of the person's ₹1-verified accounts, picked
 * from a list. Nothing is typed here; "Change account" opens Verification, where
 * the ₹1 check adds another. mWeb and the partners portal render this same picker.
 */
export default function PayoutAccountPicker({ control, accounts, loading, loadError, fieldError, onChangeAccount, t, loadingLabel }: Readonly<Props>) {
  const none = !loading && !loadError && accounts.length === 0;
  return (
    <>
      {loading && <CircularProgress size={24} aria-label={loadingLabel} data-testid="withdraw-accounts-loading" />}
      {loadError && (
        <Alert severity="error" data-testid="withdraw-accounts-error">
          {loadError}
        </Alert>
      )}
      {none && (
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
              error={!!fieldError}
              helperText={fieldError ?? t('withdraw.account.hint')}
              data-testid="withdraw-account"
            >
              {accounts.map((a) => (
                <MenuItem key={a.id} value={a.id} data-testid={`withdraw-account-${a.id}`}>
                  {payoutAccountText(a)}
                </MenuItem>
              ))}
            </TextField>
          )}
        />
      )}
      <DuncitButton variant="text" onClick={onChangeAccount} sx={{ alignSelf: 'flex-start' }} data-testid="withdraw-change-account">
        {none ? t('withdraw.account.verify') : t('withdraw.account.change')}
      </DuncitButton>
    </>
  );
}
