import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OTP_LIFE_SECONDS,
  createOtpTimer,
  formatOtpTime,
  otpCopyT,
  otpExpiryText,
  otpResendText,
  otpRetryAfterSeconds,
  otpTimerCopy,
} from '../src';

const NOW = new Date('2026-12-28T10:00:00.000Z');
const inSeconds = (seconds: number) => new Date(NOW.getTime() + seconds * 1000).toISOString();
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options ? `${key}|${options.vars?.time}` : key;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a code that was sent', () => {
  it('counts both clocks down to zero and then stops ticking', () => {
    const timer = createOtpTimer();
    const heard = vi.fn();
    timer.subscribe(heard);
    expect(timer.getSnapshot()).toEqual({ resendIn: 0, expiresIn: null });
    expect(vi.getTimerCount()).toBe(0);

    timer.sent({ expires_at: inSeconds(120), resend_after_seconds: 60 });
    expect(timer.getSnapshot()).toEqual({ resendIn: 60, expiresIn: 120 });
    vi.advanceTimersByTime(60_000);
    expect(timer.getSnapshot()).toEqual({ resendIn: 0, expiresIn: 60 });
    vi.advanceTimersByTime(60_000);
    expect(timer.getSnapshot()).toEqual({ resendIn: 0, expiresIn: 0 });
    expect(vi.getTimerCount()).toBe(0);
    expect(heard).toHaveBeenCalledTimes(121);
  });

  it('is right after the device slept, not behind by the seconds it missed', () => {
    const timer = createOtpTimer();
    timer.subscribe(() => undefined);
    timer.sent({ expires_at: inSeconds(300), resend_after_seconds: 30 });
    vi.setSystemTime(NOW.getTime() + 100_000);
    vi.advanceTimersByTime(1_000);
    expect(timer.getSnapshot()).toEqual({ resendIn: 0, expiresIn: 199 });
  });

  it('keeps one snapshot while nothing changed, so React does not loop', () => {
    const timer = createOtpTimer();
    timer.sent({ expires_in_seconds: 90, resend_after_seconds: 30 });
    const first = timer.getSnapshot();
    vi.advanceTimersByTime(400);
    timer.subscribe(() => undefined);
    expect(timer.getSnapshot()).toBe(first);
  });

  it.each([
    ['seconds', { expires_in_seconds: 600 }, 600],
    ['minutes', { expires_in_minutes: 5 }, 300],
    ['an instant', { expires_at: inSeconds(200) }, 200],
    ['an instant a slow device clock puts too far away', { expires_at: inSeconds(900) }, OTP_LIFE_SECONDS],
    ['an instant a fast device clock puts in the past', { expires_at: inSeconds(-60) }, OTP_LIFE_SECONDS],
    ['a text that is not a date', { expires_at: 'soon' }, OTP_LIFE_SECONDS],
    ['nothing, from an older server', {}, OTP_LIFE_SECONDS],
    ['no answer at all', null, OTP_LIFE_SECONDS],
  ])('reads its life from %s', (_what, answer, expected) => {
    const timer = createOtpTimer();
    timer.sent(answer);
    expect(timer.getSnapshot()).toEqual({ resendIn: 30, expiresIn: expected });
  });

  it('leaves the first code’s end alone when the server says that one still stands', () => {
    const timer = createOtpTimer();
    timer.sent({ expires_at: null, resend_after_seconds: 12 });
    expect(timer.getSnapshot()).toEqual({ resendIn: 12, expiresIn: null });
    timer.sent({ expires_at: inSeconds(300), resend_after_seconds: 30 });
    vi.setSystemTime(NOW.getTime() + 10_000);
    timer.sent({ expires_at: null, resend_after_seconds: 20 });
    expect(timer.getSnapshot()).toEqual({ resendIn: 20, expiresIn: 290 });
  });
});

describe('listening', () => {
  it('ticks only while somebody is watching', () => {
    const timer = createOtpTimer();
    timer.sent({ resend_after_seconds: 30 });
    expect(vi.getTimerCount()).toBe(0);
    const first = timer.subscribe(() => undefined);
    const second = timer.subscribe(() => undefined);
    expect(vi.getTimerCount()).toBe(1);
    first();
    expect(vi.getTimerCount()).toBe(1);
    second();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('forgets the code when it is used', () => {
    const timer = createOtpTimer();
    timer.subscribe(() => undefined);
    timer.sent({ resend_after_seconds: 30 });
    timer.clear();
    expect(timer.getSnapshot()).toEqual({ resendIn: 0, expiresIn: null });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a refusal', () => {
  const extensions = { code: 'TOO_MANY_REQUESTS', retry_after_seconds: 42 };

  it('reads the wait from either Apollo generation and from the native client', () => {
    expect(otpRetryAfterSeconds({ graphQLErrors: [{ extensions }] })).toBe(42);
    expect(otpRetryAfterSeconds({ errors: [{ extensions }] })).toBe(42);
    expect(otpRetryAfterSeconds({ message: 'Wait', extensions })).toBe(42);
    expect(otpRetryAfterSeconds(new Error('offline'))).toBeNull();
    expect(otpRetryAfterSeconds(null)).toBeNull();
  });

  it('moves the wait when it names one, and nothing otherwise', () => {
    const timer = createOtpTimer();
    expect(timer.refused(new Error('offline'))).toBe(false);
    expect(timer.getSnapshot()).toEqual({ resendIn: 0, expiresIn: null });
    expect(timer.refused({ errors: [{ extensions }] })).toBe(true);
    expect(timer.getSnapshot()).toEqual({ resendIn: 42, expiresIn: null });
  });
});

describe('the words', () => {
  it('writes the time as minutes and seconds', () => {
    expect([0, 9, 65, 300].map(formatOtpTime)).toEqual(['0:00', '0:09', '1:05', '5:00']);
  });

  it('says how long the code works, then that it does not, and nothing before one is sent', () => {
    expect(otpExpiryText({ resendIn: 0, expiresIn: null }, t)).toBe('');
    expect(otpExpiryText({ resendIn: 0, expiresIn: 299 }, t)).toBe('otpTimer.expiresIn|4:59');
    expect(otpExpiryText({ resendIn: 0, expiresIn: 0 }, t)).toBe('otpTimer.expired');
  });

  it('puts the wait on the resend control until it is over', () => {
    expect(otpResendText({ resendIn: 120, expiresIn: 1 }, 'Resend', t)).toBe('otpTimer.resendIn|2:00');
    expect(otpResendText({ resendIn: 0, expiresIn: 1 }, 'Resend', t)).toBe('Resend');
  });
});

describe('the words, for a page with no translator in the browser', () => {
  const copy = otpTimerCopy((key) => `${key} {time}`);

  it('carries the three sentences and reads them back with the time filled in', () => {
    expect(copy).toEqual({ expired: 'otpTimer.expired {time}', expiresIn: 'otpTimer.expiresIn {time}', resendIn: 'otpTimer.resendIn {time}' });
    expect(otpExpiryText({ resendIn: 0, expiresIn: 61 }, otpCopyT(copy))).toBe('otpTimer.expiresIn 1:01');
    expect(otpResendText({ resendIn: 5, expiresIn: 1 }, 'Resend', otpCopyT(copy))).toBe('otpTimer.resendIn 0:05');
  });

  it('shows the key for a sentence the page was built without', () => {
    expect(otpExpiryText({ resendIn: 0, expiresIn: 0 }, otpCopyT({}))).toBe('otpTimer.expired');
  });
});

describe('a send that failed', () => {
  it('claims no code: an answer with no expiry starts no expiry clock, whatever its minutes say', () => {
    const timer = createOtpTimer();
    timer.sent({ expires_at: null, expires_in_minutes: 0, resend_after_seconds: 30 });
    expect(timer.getSnapshot()).toEqual({ resendIn: 30, expiresIn: null });
  });
});
