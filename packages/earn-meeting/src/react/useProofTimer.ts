import { useState, useSyncExternalStore } from 'react';
import { createOtpTimer, otpCopyT, otpExpiryText, otpResendText } from '@duncit/utils';
import type { BookingCopy } from '../copy';

/** The expiry and resend clocks of one proof step, already in words: neither surface draws them alike. */
export function useProofTimer(copy: BookingCopy) {
  const [timer] = useState(createOtpTimer);
  const clock = useSyncExternalStore(timer.subscribe, timer.getSnapshot, timer.getSnapshot);
  const t = otpCopyT(copy.otpTimer);
  return {
    /** "Code expires in 4:59", then that it has; empty before a code is sent. */
    expiryText: otpExpiryText(clock, t),
    /** True while another code may not be asked for yet. */
    waiting: clock.resendIn > 0,
    /** The resend control's label: the surface's own word, or the time left. */
    resendText: (idle: string) => otpResendText(clock, idle, t),
    sent: timer.sent,
    refused: timer.refused,
  };
}

export type ProofTimer = ReturnType<typeof useProofTimer>;
