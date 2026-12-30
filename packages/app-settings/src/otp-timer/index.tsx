import { useState, useSyncExternalStore } from 'react';
import { Typography } from '@mui/material';
import { OTP_TIMER_BUNDLE } from '@duncit/i18n';
import { createOtpTimer, otpExpiryText, otpResendText, type OtpClock } from '@duncit/utils';
import { createBundleTranslation } from '../useTranslation';

const useOtpTranslation = createBundleTranslation(OTP_TIMER_BUNDLE);

/**
 * The expiry and resend clocks of one code box. Tell it `sent(answer)` after a code
 * goes out and `refused(error)` when asking failed; read `clock` or the two helpers.
 */
export function useOtpTimer() {
  const { t } = useOtpTranslation();
  const [timer] = useState(createOtpTimer);
  const clock = useSyncExternalStore(timer.subscribe, timer.getSnapshot, timer.getSnapshot);
  return {
    clock,
    /** True while another code may not be asked for yet. */
    waiting: clock.resendIn > 0,
    /** The resend control's label: the screen's own word, or the time left. */
    resendText: (idle: string) => otpResendText(clock, idle, t),
    sent: timer.sent,
    refused: timer.refused,
    clear: timer.clear,
  };
}

/** What a code step is handed when the hook lives above it. */
export type OtpTimerView = ReturnType<typeof useOtpTimer>;

interface OtpExpiryProps {
  clock: OtpClock;
  'data-testid'?: string;
}

/** "Code expires in 4:59", then that it has. Nothing before a code is sent. */
export function OtpExpiry({ clock, 'data-testid': testId = 'otp-expiry' }: Readonly<OtpExpiryProps>) {
  const { t } = useOtpTranslation();
  const text = otpExpiryText(clock, t);
  if (!text) return null;
  const expired = clock.expiresIn === 0;
  // Announced once, when it expires: a live region that ticks would talk over the person typing.
  return (
    <Typography
      variant="caption"
      component="p"
      role={expired ? 'status' : 'timer'}
      data-testid={testId}
      sx={{ m: 0, color: expired ? 'error.main' : 'text.secondary' }}
    >
      {text}
    </Typography>
  );
}
