import { OTP_TIMER_BUNDLE, flattenCatalogue } from '@duncit/i18n';
import { createOtpTimer, otpCopyT, otpExpiryText, otpResendText, otpTimerCopy, type OtpTimer, type OtpTimerCopy } from '@duncit/utils';

// A CMS page stored before these sentences existed hands over none, and still gets its clocks.
const SHIPPED = flattenCatalogue(OTP_TIMER_BUNDLE);

export interface CodeClock extends Pick<OtpTimer, 'sent' | 'refused' | 'clear'> {
  /** Puts the wait back on the send button after the step runner restored its label. */
  draw: () => void;
}

/**
 * The expiry line under one code's note, and the wait on the button that sends it.
 * The line is made here, so markup already stored in the CMS needs no change.
 */
export function mountCodeClock(note: HTMLElement, button: HTMLButtonElement | null, copy: Partial<OtpTimerCopy> = {}): CodeClock {
  const timer = createOtpTimer();
  const t = otpCopyT({ ...otpTimerCopy((key) => String(SHIPPED[key])), ...copy });
  const idle = button?.textContent ?? '';
  const line = document.createElement('p');
  line.className = note.className;
  line.setAttribute('role', 'timer');
  line.dataset.vkExpiry = '';
  note.after(line);
  let held = false;

  const draw = () => {
    const clock = timer.getSnapshot();
    line.textContent = otpExpiryText(clock, t);
    const waiting = clock.resendIn > 0;
    if (button && (waiting || held)) {
      button.disabled = waiting;
      button.textContent = otpResendText(clock, idle, t);
    }
    held = waiting;
  };
  timer.subscribe(draw);
  return { sent: timer.sent, refused: timer.refused, clear: timer.clear, draw };
}
