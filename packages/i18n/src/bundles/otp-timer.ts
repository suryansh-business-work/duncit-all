import type { NestedCatalogue } from '../catalogue';

/**
 * The words of the two clocks beside a one-time code (`@duncit/utils` otp-timer).
 * Its own namespace because every surface that takes a code shows the same line:
 * mWeb, both native apps, every portal and the websites.
 */
export const OTP_TIMER_BUNDLE: NestedCatalogue = {
  otpTimer: {
    expired: 'This code has expired. Ask for a new one.',
    expiresIn: 'Code expires in {time}',
    resendIn: 'Resend in {time}',
  },
};
