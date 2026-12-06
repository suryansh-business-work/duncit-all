import type { ReactNode } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import type { DocumentNumberValues, OtpValues } from '../types';
import { useTranslation } from './i18n';

const PILL = { borderRadius: 999, fontWeight: 700 } as const;

interface NumberStepProps {
  control: Control<DocumentNumberValues>;
  busy: boolean;
  onSubmit: () => void;
  /** The "Upload Aadhaar card instead" switch. */
  footer: ReactNode;
}

/** Step 1: the Aadhaar number, then Send OTP. */
export function AadhaarNumberStep({ control, busy, onSubmit, footer }: Readonly<NumberStepProps>) {
  const { t } = useTranslation();
  return (
    <Stack component="form" noValidate spacing={1.25} sx={{ mt: 1.5 }} onSubmit={onSubmit} data-testid="verification-aadhaar-otp-number-step">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('verification.aadhaarOtpNote')}
      </Typography>
      <Controller
        name="value"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            size="small"
            label={t('verification.aadhaarNumber')}
            placeholder={t('verification.aadhaarPlaceholder')}
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message}
            autoComplete="off"
            fullWidth
            slotProps={{ htmlInput: { 'data-testid': 'verification-aadhaar-otp-number', inputMode: 'numeric' } }}
          />
        )}
      />
      <DuncitButton type="submit" variant="contained" disabled={busy} data-testid="verification-aadhaar-send-otp" sx={{ ...PILL, alignSelf: 'flex-start' }}>
        {busy ? t('verification.sendingOtp') : t('verification.sendOtp')}
      </DuncitButton>
      {footer}
    </Stack>
  );
}

interface OtpStepProps {
  control: Control<OtpValues>;
  busy: boolean;
  /** The Aadhaar the OTP went to, as XXXX XXXX 1234. */
  sentTo: string;
  onSubmit: () => void;
  onChangeNumber: () => void;
}

/** Step 2: the six-digit OTP, then Verify — or back to the number. */
export function AadhaarOtpStep({ control, busy, sentTo, onSubmit, onChangeNumber }: Readonly<OtpStepProps>) {
  const { t } = useTranslation();
  return (
    <Stack component="form" noValidate spacing={1.25} sx={{ mt: 1.5 }} onSubmit={onSubmit} data-testid="verification-aadhaar-otp-step">
      <Typography variant="body2" role="status" data-testid="verification-aadhaar-otp-sent">
        {t('verification.otpSent')} {sentTo}
      </Typography>
      <Controller
        name="otp"
        control={control}
        render={({ field, fieldState }) => (
          <TextField
            {...field}
            size="small"
            label={t('verification.otpLabel')}
            placeholder={t('verification.otpPlaceholder')}
            error={Boolean(fieldState.error)}
            helperText={fieldState.error?.message}
            autoComplete="one-time-code"
            fullWidth
            slotProps={{ htmlInput: { 'data-testid': 'verification-aadhaar-otp', inputMode: 'numeric', maxLength: 6 } }}
          />
        )}
      />
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
        <DuncitButton type="submit" variant="contained" disabled={busy} data-testid="verification-aadhaar-verify-otp" sx={PILL}>
          {busy ? t('verification.verifyingOtp') : t('verification.verifyOtp')}
        </DuncitButton>
        <DuncitButton variant="text" disabled={busy} onClick={onChangeNumber} data-testid="verification-aadhaar-change-number" sx={PILL}>
          {t('verification.changeNumber')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
