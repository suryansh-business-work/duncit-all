import { useState } from 'react';
import { CircularProgress, Link, Stack, TextField, Typography } from '@mui/material';
import LoginIcon from '@mui/icons-material/Login';
import { OtpExpiry, type OtpTimerView } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import { OTP_LENGTH, linkSx, pillSx } from './otp-login.styles';

interface Props {
  busy: boolean;
  /** How long the code still works, and how long until another may be asked for. */
  timer: OtpTimerView;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onDifferentAddress: () => void;
}

/** The six digits, with how long they last and the way to ask for new ones. */
export default function OtpCodeStep({ busy, timer, onSubmit, onResend, onDifferentAddress }: Readonly<Props>) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const codeReady = code.length === OTP_LENGTH;

  return (
    <>
      <Typography data-testid="otp-login-code-sent" role="status" variant="caption" sx={{ color: 'text.secondary' }}>
        If that address can sign in here, a {OTP_LENGTH}-digit code is on its way. It expires in
        a few minutes and only works for this portal.
      </Typography>
      <TextField
        value={code}
        onChange={(event) => setCode(event.target.value.replaceAll(/\D/g, '').slice(0, OTP_LENGTH))}
        placeholder={`${OTP_LENGTH}-digit code`}
        fullWidth
        size="small"
        sx={pillSx}
        disabled={busy}
        slotProps={{
          htmlInput: {
            inputMode: 'numeric',
            autoComplete: 'one-time-code',
            'aria-label': 'One-time code',
            'data-testid': 'field-otp',
          },
        }}
      />
      <OtpExpiry clock={timer.clock} />
      <DuncitButton
        type="button"
        data-testid="recovery-verify-code"
        onClick={() => onSubmit(code)}
        variant="contained"
        fullWidth
        disabled={busy || !codeReady}
        startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <LoginIcon />}
        sx={{ borderRadius: 999, fontWeight: 700 }}
      >
        {busy ? 'Signing in…' : 'Sign in'}
      </DuncitButton>
      <Stack direction="row" spacing={2} sx={{ justifyContent: 'center' }}>
        <Link
          component="button"
          type="button"
          data-testid="otp-login-resend"
          disabled={busy || timer.waiting}
          onClick={onResend}
          underline="none"
          sx={linkSx}
        >
          {timer.resendText(t('shell.profile.security.resendCode'))}
        </Link>
        <Link component="button" type="button" onClick={onDifferentAddress} underline="none" sx={linkSx}>
          {t('shell.login.differentAddress')}
        </Link>
      </Stack>
    </>
  );
}
