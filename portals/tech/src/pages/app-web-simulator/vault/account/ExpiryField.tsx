import { Controller, type Control } from 'react-hook-form';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { useTranslation } from '@duncit/app-settings';
import type { AccountForm } from './account.types';

const TEST_ID = { 'data-testid': 'account-expiry' } as Record<string, string>;

/** When the account stops working by itself; cleared means never. Shown and typed in the configured format. */
export default function ExpiryField({ control }: Readonly<{ control: Control<AccountForm> }>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name="expires_at"
      render={({ field, fieldState }) => (
        <DateTimePicker
          label={t('simulatorAdmin.vault.expires')}
          value={field.value}
          onChange={(date) => field.onChange(date)}
          slotProps={{
            field: { clearable: true },
            textField: {
              fullWidth: true,
              onBlur: field.onBlur,
              error: !!fieldState.error,
              helperText: fieldState.error?.message ?? t('simulatorAdmin.vault.expiresHint'),
              slotProps: { htmlInput: TEST_ID },
            },
          }}
        />
      )}
    />
  );
}
