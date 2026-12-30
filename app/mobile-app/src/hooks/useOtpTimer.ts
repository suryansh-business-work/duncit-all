import { useState, useSyncExternalStore } from 'react';
import { createOtpTimer, otpResendText } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

/**
 * The expiry and resend clocks of one code box: the RN twin of `useOtpTimer` in
 * `@duncit/app-settings`. The rules both follow live in `@duncit/utils`.
 */
export function useOtpTimer() {
  const { t } = useTranslation();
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
