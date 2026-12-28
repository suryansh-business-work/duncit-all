import { useState } from 'react';
import {
  Alert,
  CircularProgress,
  Divider,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import MailOutlineIcon from '@mui/icons-material/MailOutlined';
import { useTranslation } from '../i18n/useTranslation';
import { useOtpTimer } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import type { OtpAnswer } from '@duncit/utils';
import OtpCodeStep from './OtpCodeStep';
import { linkSx, pillSx } from './otp-login.styles';

export interface OtpLoginPanelProps {
  /**
   * Send a code to this address. Resolves whether or not one was actually sent;
   * rejects after setting `errorMessage` when asking itself was refused.
   */
  onRequestCode: (email: string) => Promise<OtpAnswer | null | undefined>;
  /** Trade the code for a session. Rejects with a message worth showing. */
  onSubmitCode: (email: string, code: string) => Promise<void>;
  busy: boolean;
  errorMessage?: string | null;
}

/**
 * Signing in with a code instead of a password.
 *
 * Two steps on one panel: the address, then the six digits. The wording after
 * the first step never confirms that an account exists — the server answers the
 * same way for an unknown address, an inactive one and one with no role for
 * this console, and a message here saying "sent!" versus "no such user" would
 * hand back exactly what that silence is protecting.
 *
 * Collapsed until asked for, because the password field above is still the
 * usual way in and two open forms is a choice nobody wanted to make.
 */
export default function OtpLoginPanel({
  onRequestCode,
  onSubmitCode,
  busy,
  errorMessage,
}: Readonly<OtpLoginPanelProps>) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const timer = useOtpTimer();
  const [sent, setSent] = useState(false);

  if (!open) {
    return (
      <Stack spacing={1.25}>
        <Divider>
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            or
          </Typography>
        </Divider>
        <DuncitButton
          type="button"
          data-testid="continue-with-otp"
          onClick={() => setOpen(true)}
          variant="outlined"
          fullWidth
          startIcon={<MailOutlineIcon />}
          sx={{ borderRadius: 999, fontWeight: 700 }}
        >
          Login with OTP
        </DuncitButton>
      </Stack>
    );
  }

  const requestCode = async () => {
    try {
      timer.sent(await onRequestCode(email.trim()));
      setSent(true);
    } catch (e) {
      // The page already shows why; the clock still learns how long to wait. "Too soon"
      // means a code is already out, so its box opens.
      if (timer.refused(e)) setSent(true);
    }
  };

  const leaveCodeStep = () => {
    setSent(false);
    timer.clear();
  };

  const emailReady = /^\S+@\S+\.\S+$/.test(email.trim());

  return (
    <Stack spacing={1.5}>
      <Divider>
        <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>
          sign in with a code
        </Typography>
      </Divider>

      {errorMessage && <Alert data-testid="otp-login-error" severity="error">{errorMessage}</Alert>}

      <TextField
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        type="email"
        placeholder={t('shell.login.emailAddress')}
        fullWidth
        size="small"
        sx={pillSx}
        disabled={busy || sent}
        slotProps={{ htmlInput: { 'data-testid': 'otp-login-email', 'aria-label': t('shell.login.emailAddress'), autoComplete: 'email' } }}
      />

      {sent ? (
        <OtpCodeStep
          busy={busy}
          timer={timer}
          onSubmit={(code) => onSubmitCode(email.trim(), code)}
          onResend={requestCode}
          onDifferentAddress={leaveCodeStep}
        />
      ) : (
        <DuncitButton
          type="button"
          data-testid="recovery-send-code"
          onClick={requestCode}
          variant="contained"
          fullWidth
          disabled={busy || !emailReady || timer.waiting}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <MailOutlineIcon />}
          sx={{ borderRadius: 999, fontWeight: 700 }}
        >
          {busy ? 'Sending…' : timer.resendText('Email me a code')}
        </DuncitButton>
      )}

      <Link
        component="button"
        type="button"
        data-testid="otp-login-use-password"
        onClick={() => {
          setOpen(false);
          leaveCodeStep();
        }}
        underline="none"
        sx={linkSx}
      >
        {t('shell.login.usePassword')}
      </Link>
    </Stack>
  );
}
