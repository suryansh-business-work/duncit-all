import type { ReactNode } from 'react';
import { Controller, type Control } from 'react-hook-form';
import { Stack, TextField, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';

import { otpStepCopy, type OtpStepProps } from '../otp-step';
import type { DocumentNumberValues, OtpValues } from '../types';
import { useTranslation } from './i18n';

const PILL = { borderRadius: 999, fontWeight: 700 } as const;

interface OtpStepViewProps extends OtpStepProps {
  control: Control<OtpValues>;
  /** A line under the "sent to" status, such as the test code. */
  note?: ReactNode;
}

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

/** Step 2: the six-digit OTP, then Verify — or back to the first step. */
export function AadhaarOtpStep(props: Readonly<OtpStepViewProps>) {
  const { control, busy, sentTo, onSubmit, onChangeNumber, note } = props;
  const { testIdPrefix, sentKey, backKey } = otpStepCopy(props);
  const { t } = useTranslation();
  return (
    <Stack component="form" noValidate spacing={1.25} sx={{ mt: 1.5 }} onSubmit={onSubmit} data-testid={`${testIdPrefix}-otp-step`}>
      <Typography variant="body2" role="status" data-testid={`${testIdPrefix}-otp-sent`}>
        {t(sentKey)} {sentTo}
      </Typography>
      {note}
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
            slotProps={{ htmlInput: { 'data-testid': `${testIdPrefix}-otp`, inputMode: 'numeric', maxLength: 6 } }}
          />
        )}
      />
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
        <DuncitButton type="submit" variant="contained" disabled={busy} data-testid={`${testIdPrefix}-verify-otp`} sx={PILL}>
          {busy ? t('verification.verifyingOtp') : t('verification.verifyOtp')}
        </DuncitButton>
        <DuncitButton variant="text" disabled={busy} onClick={onChangeNumber} data-testid={`${testIdPrefix}-change-number`} sx={PILL}>
          {t(backKey)}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
