/**
 * The two clocks beside every box a one-time code is typed into: how long the
 * code still works, and how long until another one may be asked for.
 *
 * One timer for mWeb, the portals, both native apps and the websites. It is a
 * small store rather than a hook because this package has no React: a screen
 * reads it with `useSyncExternalStore`, an Astro page with `subscribe`.
 *
 * The server owns both numbers (the wait grows with every code asked for in a
 * row) and refuses on its own clock; this only shows them.
 */
import { firstGraphQLError } from './parse-api-error';

/** What the server uses, for an answer from one too old to say. */
export const OTP_LIFE_SECONDS = 300;
export const OTP_FIRST_WAIT_SECONDS = 30;

/** The timing fields of any "send me a code" answer, whichever of them it has. */
export interface OtpAnswer {
  expires_at?: string | null;
  expires_in_seconds?: number | null;
  expires_in_minutes?: number | null;
  resend_after_seconds?: number | null;
}

export interface OtpClock {
  /** Seconds until another code may be asked for; 0 when it may. */
  resendIn: number;
  /** Seconds the code still works for; 0 when it has expired, null when no code is known of. */
  expiresIn: number | null;
}

export interface OtpTimer {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => OtpClock;
  /** A code went out. */
  sent: (answer?: Readonly<OtpAnswer> | null) => void;
  /**
   * Asking was refused. Only a refusal that names a wait moves the clock, and it answers
   * true: a code already went out and still works, so the screen can open its box for it.
   */
  refused: (error: unknown) => boolean;
  /** The code was used, or the screen moved on. */
  clear: () => void;
}

const IDLE: OtpClock = { resendIn: 0, expiresIn: null };

/** Seconds a new code works for, or null when the answer says the one already sent still stands. */
function lifeOf(answer: Readonly<OtpAnswer>, now: number): number | null {
  if (answer.expires_at === null) return null;
  if (typeof answer.expires_in_seconds === 'number') return answer.expires_in_seconds;
  if (typeof answer.expires_in_minutes === 'number') return answer.expires_in_minutes * 60;
  const left = Math.round((Date.parse(answer.expires_at ?? '') - now) / 1000);
  // A device whose clock is wrong must not show a new code as expired, or as good for hours.
  return left > 0 ? Math.min(left, OTP_LIFE_SECONDS) : OTP_LIFE_SECONDS;
}

/** The wait a "too soon" refusal names, or null for any other failure. */
export function otpRetryAfterSeconds(error: unknown): number | null {
  const extensions =
    firstGraphQLError(error)?.extensions ?? (error as { extensions?: Record<string, unknown> } | null)?.extensions;
  const seconds = extensions?.retry_after_seconds;
  return typeof seconds === 'number' ? seconds : null;
}

export function createOtpTimer(): OtpTimer {
  const listeners = new Set<() => void>();
  let resendAt = 0;
  let expiresAt: number | null = null;
  let snapshot = IDLE;
  let ticking: ReturnType<typeof setInterval> | undefined;

  const left = (at: number) => Math.max(Math.ceil((at - Date.now()) / 1000), 0);
  const counting = () => snapshot.resendIn > 0 || Boolean(snapshot.expiresIn);

  const stop = () => {
    clearInterval(ticking);
    ticking = undefined;
  };
  const read = () => {
    const next: OtpClock = { resendIn: left(resendAt), expiresIn: expiresAt === null ? null : left(expiresAt) };
    if (next.resendIn === snapshot.resendIn && next.expiresIn === snapshot.expiresIn) return;
    snapshot = next;
    for (const listener of listeners) listener();
  };
  // Counts from the end time on every tick, so a tab or an app that slept is right when it wakes.
  const run = () => {
    read();
    if (!counting() || listeners.size === 0) stop();
    else ticking ??= setInterval(run, 1000);
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      run();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    getSnapshot: () => snapshot,
    sent(answer) {
      const now = Date.now();
      const life = lifeOf(answer ?? {}, now);
      if (life !== null) expiresAt = now + life * 1000;
      resendAt = now + (answer?.resend_after_seconds ?? OTP_FIRST_WAIT_SECONDS) * 1000;
      run();
    },
    refused(error) {
      const seconds = otpRetryAfterSeconds(error);
      if (seconds === null) return false;
      resendAt = Date.now() + seconds * 1000;
      run();
      return true;
    },
    clear() {
      resendAt = 0;
      expiresAt = null;
      run();
    },
  };
}

/** 65 → "1:05". */
export const formatOtpTime = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** The line under the code box; '' while there is no code to talk about. */
export function otpExpiryText(clock: Readonly<OtpClock>, t: Translate): string {
  if (clock.expiresIn === null) return '';
  if (clock.expiresIn === 0) return t('otpTimer.expired');
  return t('otpTimer.expiresIn', { vars: { time: formatOtpTime(clock.expiresIn) } });
}

/** What a resend control says: the screen's own word, or how long is left to wait. */
export const otpResendText = (clock: Readonly<OtpClock>, idle: string, t: Translate): string =>
  clock.resendIn > 0 ? t('otpTimer.resendIn', { vars: { time: formatOtpTime(clock.resendIn) } }) : idle;

/** The clocks' three sentences, resolved once by a page with no translator in the browser. */
export interface OtpTimerCopy {
  expired: string;
  expiresIn: string;
  resendIn: string;
}

export const otpTimerCopy = (t: (key: string) => string): OtpTimerCopy => ({
  expired: t('otpTimer.expired'),
  expiresIn: t('otpTimer.expiresIn'),
  resendIn: t('otpTimer.resendIn'),
});

/** Reads those sentences back as the `t` the text helpers above take. */
export const otpCopyT =
  (copy: Readonly<Partial<OtpTimerCopy>>): Translate =>
  (key, options) =>
    Object.entries(options?.vars ?? {}).reduce(
      (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
      copy[key.replace('otpTimer.', '') as keyof OtpTimerCopy] ?? key,
    );
