import type { ReactNode } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, CircularProgress, Link, Stack, Typography } from '@mui/material';
import { OtpExpiry, type OtpTimerView } from '@duncit/app-settings';
import { makeContactOtpSchema, type ContactOtpValues } from '@duncit/forms/schemas';
import { useTranslation } from '../../i18n/useTranslation';
import OtpBoxes, { OTP_LENGTH } from './OtpBoxes';

interface Props {
  title: string;
  /** Where the code went, in a sentence. */
  body: string;
  /** Echoed back only while no transport could really carry the code. */
  testCode: string | null;
  error?: string | null;
  verifying: boolean;
  resending: boolean;
  /** How long the code still works, and how long until another may be asked for. */
  timer: OtpTimerView;
  onComplete: (otp: string) => void;
  onResend: () => void;
  /** The ways out of this step, under the code. */
  children?: ReactNode;
}

/**
 * The code step of sign-in and sign-up: six boxes that submit themselves on the
 * last digit, the two clocks, and the ways out.
 */
export default function OtpCodeStep({
  title,
  body,
  testCode,
  error,
  verifying,
  resending,
  timer,
  onComplete,
  onResend,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit, formState } = useForm<ContactOtpValues, unknown, ContactOtpValues>({
    defaultValues: { otp: '' },
    resolver: zodResolver(makeContactOtpSchema(t)) as unknown as Resolver<
      ContactOtpValues,
      unknown,
      ContactOtpValues
    >,
    mode: 'onSubmit',
  });
  const submit = handleSubmit((values) => onComplete(values.otp));
  const shown = formState.errors.otp?.message ?? error;

  return (
    <form data-testid="otp-step" noValidate onSubmit={submit}>
      <Stack spacing={2}>
        <Stack spacing={0.5}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 800 }}>
            {title}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {body}
          </Typography>
        </Stack>
        {testCode && (
          <Alert data-testid="otp-test-code" severity="info">
            {t('mweb.passwordRecovery.testCode', { vars: { code: testCode } })}
          </Alert>
        )}
        <Controller
          control={control}
          name="otp"
          render={({ field }) => (
            <OtpBoxes
              label={t('mweb.quickAuth.codeLabel')}
              value={field.value}
              invalid={Boolean(shown)}
              disabled={verifying}
              onChange={(value) => {
                field.onChange(value);
                if (value.length === OTP_LENGTH) submit().catch(() => undefined);
              }}
            />
          )}
        />
        {shown && (
          <Alert severity="error" data-testid="otp-error">
            {shown}
          </Alert>
        )}
        {verifying && (
          <Stack direction="row" sx={{ justifyContent: 'center' }}>
            <CircularProgress size={24} aria-label={t('mweb.a11y.loading')} />
          </Stack>
        )}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <OtpExpiry clock={timer.clock} />
          <Link
            data-testid="otp-resend"
            component="button"
            type="button"
            onClick={onResend}
            disabled={resending || timer.waiting}
            underline="hover"
            variant="body2"
            sx={{ ml: 'auto', minHeight: 24 }}
          >
            {timer.resendText(t('mweb.passwordRecovery.resend'))}
          </Link>
        </Stack>
        <Stack spacing={1} sx={{ alignItems: 'center' }}>
          {children}
        </Stack>
      </Stack>
    </form>
  );
}
