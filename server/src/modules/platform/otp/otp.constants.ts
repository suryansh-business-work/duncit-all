/**
 * The numbers that describe a one-time code's life.
 *
 * Held apart from `otp.service` so the delivery seam can tell a recipient how
 * long their code lasts without importing the service that calls it — the
 * mailer's copy says "expires in 5 minutes", and a second literal there is how
 * the message and the rule drift apart.
 */

/** How long a code stays usable, in minutes. */
export const OTP_TTL_MINUTES = 5;

/** The same, in milliseconds — what the challenge's expiry is stamped from. */
export const OTP_TTL_MS = OTP_TTL_MINUTES * 60 * 1000;

/**
 * How long a PROVED code can still be spent. Typing the code and using it are two
 * moments — choosing a new password, finishing signup — so the second one gets its
 * own clock, started when the code is accepted.
 */
export const OTP_PROOF_TTL_MS = 10 * 60 * 1000;

/** Wrong guesses allowed before the challenge is burnt. */
export const OTP_MAX_ATTEMPTS = 5;

/** The wait after the first code. */
export const OTP_RESEND_COOLDOWN_SEC = 30;

/**
 * Seconds to wait after the first, second, third… code to one destination. The last
 * step repeats. It never passes the life of a code, so nobody is made to wait for a
 * new code longer than the old one would have worked.
 */
export const OTP_RESEND_LADDER_SEC: readonly number[] = [OTP_RESEND_COOLDOWN_SEC, 60, 120, 240, 300];

/** With no code asked for this long (or a code accepted), the waits start again from the first. */
export const OTP_RESEND_RESET_MS = 60 * 60 * 1000;

/** The wait after the `sends`-th code in a row. */
export const resendWaitSeconds = (sends: number): number =>
  OTP_RESEND_LADDER_SEC[Math.min(Math.max(sends, 1), OTP_RESEND_LADDER_SEC.length) - 1];
