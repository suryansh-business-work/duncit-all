import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import { OtpExpiry, useOtpTimer } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { OTP_6 } from '@duncit/regex';
import type { EmailVerificationFormProps, EmailVerificationValues } from './email-verification.types';
import { useTranslation } from '../../../i18n/useTranslation';
import OtpVerifiedDialog from './OtpVerifiedDialog';
import AddContactPrompt from '../../../components/AddContactPrompt';
import { REQUEST_EMAIL_OTP, VERIFY_EMAIL_OTP } from './queries';

export const emailVerificationSchema = z.object({
  otp: z
    .string()
    .trim()
    .min(1, 'OTP is required')
    .regex(OTP_6, 'Enter the OTP we sent'),
});

export default function EmailVerificationForm({ email, verified, onVerified, autoSend = false }: Readonly<EmailVerificationFormProps>) {
  const { t } = useTranslation();
  const [requestOtp, requestState] = useMutation<any>(REQUEST_EMAIL_OTP);
  const [verifyOtp, verifyState] = useMutation<any>(VERIFY_EMAIL_OTP);
  const [requested, setRequested] = useState(false);
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useOtpTimer();
  const [showVerified, setShowVerified] = useState(false);
  const { control, handleSubmit } = useForm<EmailVerificationValues, any, EmailVerificationValues>({
    defaultValues: { otp: '' },
    resolver: zodResolver(emailVerificationSchema) as unknown as Resolver<EmailVerificationValues, any, EmailVerificationValues>,
  });

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      await verifyOtp({ variables: { otp: values.otp } });
      setMessage(t('mweb.common.emailVerified'));
      setShowVerified(true);
      onVerified();
    } catch (e: any) {
      setError(e?.message ?? 'Invalid OTP');
    }
  });

  const sendOtp = async () => {
    setError(null);
    setMessage(null);
    try {
      const res = await requestOtp();
      setRequested(true);
      timer.sent(res.data?.requestEmailVerificationOtp);
      setDevOtp(res.data?.requestEmailVerificationOtp?.dev_otp ?? null);
      setMessage(`OTP sent to ${email}`);
    } catch (e: any) {
      timer.refused(e);
      setError(e?.message ?? 'Could not send the OTP');
    }
  };

  // Deep-linked from the header nudge: mail the code once. The ref keeps a
  // re-render from sending twice. The native twin does the same.
  const autoSentRef = useRef(false);
  useEffect(() => {
    if (!autoSend || verified || !email || autoSentRef.current) return;
    autoSentRef.current = true;
    sendOtp().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sendOtp is stable enough here
  }, [autoSend, verified, email]);

  // Verified needs no row of its own. The tick beside the name in the profile
  // header already says it, and a success Alert repeating it spent a full band
  // of the page restating something the header had covered. The refetch flips
  // `verified` straight after a successful code, so the confirmation dialog is
  // rendered outside the form to outlive it.
  const verifiedDialog = (
    <OtpVerifiedDialog open={showVerified} email={email} onClose={() => setShowVerified(false)} />
  );
  if (verified) {
    return verifiedDialog;
  }
  // No address to send a code to (a number-only account): add one first.
  if (!email) {
    return (
      <AddContactPrompt
        id="email-verification"
        channel="EMAIL"
        testId="email-verification-add"
        hint={t('mweb.profile.addEmailHint')}
        label={t('mweb.profile.addEmail')}
        onAdded={onVerified}
      />
    );
  }

  return (
    <>
    {verifiedDialog}
    <Stack id="email-verification" data-testid="email-verification-form" spacing={1.5}>
      <Stack direction="row" spacing={1} sx={{
        alignItems: "center"
      }}>
        <MarkEmailReadIcon color="primary" fontSize="small" />
        <Typography variant="subtitle2" sx={{
          fontWeight: 700
        }}>{t('mweb.profile.verifyEmail')}</Typography>
      </Stack>
      <Typography variant="body2" sx={{
        color: "text.secondary"
      }}>{email}</Typography>
      {message && (
        <Alert data-testid="email-verification-form-message" severity="success">
          {message}
        </Alert>
      )}
      {devOtp && (
        <Alert data-testid="email-verification-form-dev-otp" severity="info">
          Dev OTP: {devOtp}
        </Alert>
      )}
      {error && (
        <Alert data-testid="email-verification-form-error" severity="error">
          {error}
        </Alert>
      )}
      <form noValidate onSubmit={submit}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{
          alignItems: { sm: 'flex-start' }
        }}>
          <DuncitButton
            data-testid="email-verification-form-send"
            variant="outlined"
            onClick={sendOtp}
            disabled={requestState.loading || timer.waiting}
            startIcon={
              requestState.loading ? <CircularProgress size={16} color="inherit" aria-hidden /> : undefined
            }
          >
            {timer.resendText(requested ? 'Resend OTP' : 'Send OTP')}
          </DuncitButton>
          <Controller
            control={control}
            name="otp"
            render={({ field, fieldState }) => (
              <TextField
                {...field}
                data-testid="email-verification-form-otp"
                label="OTP"
                autoComplete="one-time-code"
                error={!!fieldState.error}
                helperText={fieldState.error?.message ?? ' '}
                size="small"
                slotProps={{
                  htmlInput: {
                    inputMode: 'numeric',
                    maxLength: 6,
                    'data-testid': 'email-verification-form-otp-input',
                  }
                }}
              />
            )}
          />
          <DuncitButton
            data-testid="email-verification-form-verify"
            type="submit"
            variant="contained"
            disabled={verifyState.loading}
            startIcon={
              verifyState.loading ? <CircularProgress size={16} color="inherit" aria-hidden /> : undefined
            }
          >
            {t('mweb.common.verify')}
          </DuncitButton>
        </Stack>
        <OtpExpiry clock={timer.clock} />
      </form>
    </Stack>
    </>
  );
}