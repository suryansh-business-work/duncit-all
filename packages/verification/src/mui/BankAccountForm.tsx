import { useContext, useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { DuncitButton } from '@duncit/buttons';
import { PinnedAction } from '@duncit/ui/pinned-action';

import { submissionErrorMessage } from '../error-message';
import { BANK_METHOD_LABEL_KEYS, BANK_METHODS, buildBankInput, makeBankSchema } from '../kyc.form';
import type { BankValues } from '../types';
import { useTranslation, type Translate } from './i18n';
import { SUBMIT_BANK_VERIFICATION } from './queries';
import { CardSurfaceContext } from './appearance';

interface Props {
  defaultValues: BankValues;
  /** The daily ₹1-check cap is used up: the form shows why and cannot send. */
  exhausted: boolean;
  onChanged: () => void;
  onError: (msg: string) => void;
  /** Shown when the form replaces an approved account, to keep the old one. */
  onCancel?: () => void;
}

type TextName = Exclude<keyof BankValues, 'payout_method'>;

/** What each box is, told to the browser's autofill (WCAG 1.3.5). */
const FIELDS: Readonly<Record<TextName, { label: string; placeholder: string; autoComplete: string; inputMode?: 'numeric' }>> = {
  account_holder_name: { label: 'verification.holderName', placeholder: 'verification.holderPlaceholder', autoComplete: 'name' },
  upi_id: { label: 'verification.upiId', placeholder: 'verification.upiPlaceholder', autoComplete: 'off' },
  account_number: {
    label: 'verification.accountNumber',
    placeholder: 'verification.accountNumberPlaceholder',
    autoComplete: 'off',
    inputMode: 'numeric',
  },
  ifsc_code: { label: 'verification.ifscCode', placeholder: 'verification.ifscPlaceholder', autoComplete: 'off' },
};

function BankField({ name, control, t }: Readonly<{ name: TextName; control: Control<BankValues>; t: Translate }>) {
  const meta = FIELDS[name];
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <TextField
          {...field}
          size="small"
          fullWidth
          label={t(meta.label)}
          placeholder={t(meta.placeholder)}
          autoComplete={meta.autoComplete}
          error={Boolean(fieldState.error)}
          helperText={fieldState.error?.message}
          slotProps={{ htmlInput: { 'data-testid': `verification-bank-${name}`, inputMode: meta.inputMode } }}
        />
      )}
    />
  );
}

/** The member web's method picker: one chip per method (native twin: KycPill radios). */
function MethodChips({ control, t }: Readonly<{ control: Control<BankValues>; t: Translate }>) {
  return (
    <Controller
      name="payout_method"
      control={control}
      render={({ field }) => (
        <Stack spacing={1}>
          <Typography variant="subtitle2" component="span">
            {t('verification.payoutMethod')}
          </Typography>
          <Stack direction="row" role="radiogroup" aria-label={t('verification.payoutMethod')} sx={{ flexWrap: 'wrap', gap: 1 }}>
            {BANK_METHODS.map((value) => (
              <Chip
                key={value}
                role="radio"
                aria-checked={field.value === value}
                label={t(BANK_METHOD_LABEL_KEYS[value])}
                color={field.value === value ? 'primary' : 'default'}
                onClick={() => field.onChange(value)}
                data-testid={`verification-bank-method-${value}`}
              />
            ))}
          </Stack>
        </Stack>
      )}
    />
  );
}

/** The member web's note on the ₹1 check: a soft box under the fields. */
function BankNoteBox({ text }: Readonly<{ text: string }>) {
  return (
    <Stack
      direction="row"
      spacing={1}
      data-testid="verification-bank-info"
      sx={{ p: 1.5, borderRadius: 1, alignItems: 'flex-start', bgcolor: 'var(--duncit-soft, transparent)' }}
    >
      <InfoOutlinedIcon fontSize="small" color="primary" aria-hidden />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {text}
      </Typography>
    </Stack>
  );
}

/** The bank account / UPI form that starts Razorpay's ₹1 check. */
export default function BankAccountForm({ defaultValues, exhausted, onChanged, onError, onCancel }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeBankSchema(t), [t]);
  const { control, handleSubmit } = useForm<BankValues>({ resolver: zodResolver(schema), defaultValues });
  const method = useWatch({ control, name: 'payout_method' });
  const [busy, setBusy] = useState(false);
  const calm = useContext(CardSurfaceContext) !== null;
  const [submit] = useMutation(SUBMIT_BANK_VERIFICATION);

  const send = async (values: BankValues) => {
    setBusy(true);
    try {
      await submit({ variables: { input: buildBankInput(values) } });
      onChanged();
    } catch (e) {
      onError(submissionErrorMessage(e, t('verification.bankFailed')));
    } finally {
      setBusy(false);
    }
  };

  const destination: TextName[] = method === 'UPI' ? ['upi_id'] : ['account_number', 'ifsc_code'];

  return (
    <Stack component="form" noValidate spacing={1.5} sx={{ mt: 1.5 }} onSubmit={handleSubmit(send)}>
      {calm ? null : (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('verification.bankNote')}
        </Typography>
      )}
      {calm ? (
        <MethodChips control={control} t={t} />
      ) : (
        <Controller
          name="payout_method"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              select
              size="small"
              label={t('verification.payoutMethod')}
              sx={{ maxWidth: 280 }}
              slotProps={{ htmlInput: { 'data-testid': 'verification-bank-method' } }}
            >
              {BANK_METHODS.map((value) => (
                <MenuItem key={value} value={value}>
                  {t(BANK_METHOD_LABEL_KEYS[value])}
                </MenuItem>
              ))}
            </TextField>
          )}
        />
      )}
      <BankField name="account_holder_name" control={control} t={t} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        {destination.map((name) => (
          <BankField key={name} name={name} control={control} t={t} />
        ))}
      </Stack>
      {calm ? <BankNoteBox text={t('verification.bankNote')} /> : null}
      <PinnedAction testId="verification-bank-bar">
        {exhausted ? (
          <Typography role="alert" variant="caption" sx={{ color: 'error.main' }} data-testid="verification-bank-exhausted">
            {t('verification.bankNoAttempts')}
          </Typography>
        ) : null}
        <Stack direction="row" spacing={1}>
          <DuncitButton
            type="submit"
            variant="contained"
            disabled={busy || exhausted}
            data-testid="verification-bank-submit"
            sx={{ borderRadius: 999, fontWeight: 700, flex: 1 }}
          >
            {busy ? t('verification.verifyingBank') : t('verification.verifyBank')}
          </DuncitButton>
          {onCancel ? (
            <DuncitButton variant="text" disabled={busy} onClick={onCancel} data-testid="verification-bank-cancel">
              {t('verification.cancel')}
            </DuncitButton>
          ) : null}
        </Stack>
      </PinnedAction>
    </Stack>
  );
}
