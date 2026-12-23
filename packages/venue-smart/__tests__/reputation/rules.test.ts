import { describe, expect, it } from 'vitest';
import type { ReputationT } from '../../src/reputation/copy';
import {
  connectKey,
  googleReturnNotice,
  ratingText,
  REPUTATION_PERIOD_DAYS,
  DEFAULT_REPUTATION_PERIOD,
  reputationWindow,
  showsGoogleNumbers,
  themeLabel,
} from '../../src/reputation/reputation.rules';

/** A stand-in for the bundle: the key, with its values when it has any. */
const t = ((key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key)) as ReputationT;

describe('Reviews & ratings rules', () => {
  it('offers 7, 30 and 90 days, 30 first', () => {
    expect(REPUTATION_PERIOD_DAYS).toEqual([7, 30, 90]);
    expect(DEFAULT_REPUTATION_PERIOD).toBe(30);
  });

  it('reads the last N days up to now', () => {
    expect(reputationWindow(7, new Date('2026-12-17T06:30:00.000Z'))).toEqual({ from: '2026-12-10T06:30:00.000Z', to: '2026-12-17T06:30:00.000Z' });
  });

  it.each([
    ['CONNECTED', true],
    ['SYNC_FAILED', true],
    ['NOT_CONNECTED', false],
    ['VERIFICATION_REQUIRED', false],
    ['API_ACCESS_PENDING', false],
    ['AUTHORIZATION_EXPIRED', false],
  ] as const)('shows Google’s numbers while %s: %s', (state, shows) => {
    expect(showsGoogleNumbers(state)).toBe(shows);
  });

  it('says Connect only to a venue that never connected', () => {
    expect(connectKey('NOT_CONNECTED')).toBe('venueReputation.google.connect');
    expect(connectKey('AUTHORIZATION_EXPIRED')).toBe('venueReputation.google.reconnect');
  });

  it('names a known theme in words and keeps an unknown one as sent', () => {
    const has = (key: string) => key === 'venueFeedback.tags.slow';
    expect(themeLabel(t, has, 'slow')).toBe('venueFeedback.tags.slow');
    expect(themeLabel(t, has, 'parking')).toBe('parking');
  });

  it('gives a rating with one decimal', () => {
    expect(ratingText(t, 4.24)).toBe('venueReputation.common.outOf {"value":"4.2"}');
    expect(ratingText(t, 5)).toBe('venueReputation.common.outOf {"value":"5.0"}');
  });

  it('turns Google’s sign-in return into a notice', () => {
    expect(googleReturnNotice(t, 'connected', null)).toEqual({ text: 'venueReputation.google.connected', severity: 'success' });
    expect(googleReturnNotice(t, 'cancelled', null)).toEqual({ text: 'venueReputation.google.cancelled', severity: 'info' });
    expect(googleReturnNotice(t, 'failed', 'access_denied')).toEqual({ text: 'access_denied', severity: 'error' });
    expect(googleReturnNotice(t, 'failed', null)).toEqual({ text: 'venueReputation.google.failed', severity: 'error' });
    expect(googleReturnNotice(t, 'failed', '')).toEqual({ text: 'venueReputation.google.failed', severity: 'error' });
    expect(googleReturnNotice(t, 'something-else', null)).toBeNull();
  });
});
