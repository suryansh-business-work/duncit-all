import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginMonitor, loginStateOf, type LoginProbe } from '../src/login.ts';
import { operations } from './helpers/quiet.ts';

const SIGNED_IN = { url: 'https://myaccount.google.com/?pli=1', text: 'Welcome' };
const SIGNED_OUT = { url: 'https://accounts.google.com/v3/signin/identifier', text: 'Sign in Email or phone' };

describe('loginStateOf', () => {
  it.each([
    ['SIGNED_IN', SIGNED_IN],
    ['LOGIN_REQUIRED', SIGNED_OUT],
    ['LOGIN_REQUIRED', { url: 'https://accounts.google.com/v3/signin/challenge/pwd', text: 'Welcome. Enter your password' }],
    ['LOGIN_REQUIRED', { url: 'https://www.google.com/account/about/', text: 'Your Google Account' }],
    ['VERIFICATION_REQUIRED', { url: 'https://accounts.google.com/v3/signin/challenge/ipp', text: 'Verify it’s you' }],
    ['VERIFICATION_REQUIRED', { url: 'https://www.google.com/sorry/index', text: 'Our systems have detected unusual traffic' }],
    ['UNKNOWN', { url: 'chrome-error://chromewebdata/', text: 'This site can’t be reached' }],
    ['UNKNOWN', { url: 'not a url', text: '' }],
  ])('is %s', (state, page) => {
    expect(loginStateOf(page)).toBe(state);
  });
});

function monitor(probe: LoginProbe, busy = () => false) {
  return new LoginMonitor({ probe, busy, now: () => Date.parse('2026-12-25T10:00:00.000Z') });
}

describe('LoginMonitor', () => {
  it('knows nothing until it has looked', () => {
    expect(monitor(async () => SIGNED_IN).status()).toEqual({ state: 'UNKNOWN', checked_at: null });
  });

  it('records what it found and when', async () => {
    const found = monitor(async () => SIGNED_OUT);
    expect(await found.check()).toEqual({ state: 'LOGIN_REQUIRED', checked_at: '2026-12-25T10:00:00.000Z' });
    expect(found.status().state).toBe('LOGIN_REQUIRED');
    expect(operations()).toContain('login.checked');
  });

  it('never opens the profile while a meeting is using it', async () => {
    const probe = vi.fn(async () => SIGNED_IN);
    const found = monitor(probe, () => true);
    expect(await found.check()).toEqual({ state: 'UNKNOWN', checked_at: null });
    expect(probe).not.toHaveBeenCalled();
  });

  it('runs one check at a time, and tells a meeting when the profile is free', async () => {
    let finish: (page: typeof SIGNED_IN) => void = () => undefined;
    const probe = vi.fn(() => new Promise<typeof SIGNED_IN>((resolve) => (finish = resolve)));
    const found = monitor(probe);
    const both = [found.check(), found.check()];
    let free = false;
    const waiting = found.idle().then(() => (free = true));
    await Promise.resolve();
    expect(free).toBe(false);
    finish(SIGNED_IN);
    await Promise.all([...both, waiting]);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(free).toBe(true);
    await found.idle();
  });

  it('keeps the last answer when a check cannot be made', async () => {
    const probe = vi.fn(async () => SIGNED_IN);
    const found = monitor(probe);
    await found.check();
    probe.mockRejectedValueOnce(new Error('no network'));
    expect((await found.check()).state).toBe('SIGNED_IN');
    expect(operations()).toContain('login.check_failed');
  });

  it('takes a meeting’s word that the sign-in is gone', () => {
    const found = monitor(async () => SIGNED_IN);
    found.report('LOGIN_EXPIRED');
    expect(found.status().state).toBe('LOGIN_REQUIRED');
    found.report('VERIFICATION_REQUIRED');
    expect(found.status().state).toBe('VERIFICATION_REQUIRED');
    found.report('ALONE');
    expect(found.status().state).toBe('VERIFICATION_REQUIRED');
  });
});

describe('the schedule', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('looks at start and every six hours, until it is stopped', async () => {
    vi.useFakeTimers();
    const probe = vi.fn(async () => SIGNED_IN);
    const stop = monitor(probe).watch();
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000 - 1);
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(probe).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(12 * 60 * 60 * 1000);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('logs a look that could not start, and keeps the schedule', async () => {
    vi.useFakeTimers();
    const busy = vi.fn((): boolean => {
      throw new Error('no session list');
    });
    const stop = monitor(async () => SIGNED_IN, busy).watch();
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000);
    expect(busy).toHaveBeenCalledTimes(2);
    expect(operations()).toContain('login.check_failed');
    stop();
  });
});
