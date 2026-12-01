import { describe, expect, it } from 'vitest';
import { declinedConsent } from '../../src/browser/consent.ts';

/** The applications’ own reader, loaded as it is: it belongs to a package this project does not build. */
const source = new URL('../../../packages/utils/src/consent.ts', import.meta.url).href;
const contract = (await import(source)) as { CONSENT_COOKIE: string; parseConsent: (raw: string, now: Date) => unknown };

const NOW = new Date('2026-12-01T10:00:00.000Z');

describe('declinedConsent', () => {
  it('answers the applications’ own question with nothing allowed', () => {
    const cookie = declinedConsent('https://staging.mweb.duncit.com/login', NOW);
    expect(cookie).toMatchObject({ name: contract.CONSENT_COOKIE, path: '/', secure: true, sameSite: 'Lax' });
    expect(contract.parseConsent(decodeURIComponent(cookie.value), NOW)).toEqual({ analytics: false, marketing: false, decided_at: NOW.toISOString() });
  });

  it.each([
    ['https://staging.mweb.duncit.com/login', '.duncit.com'],
    ['https://duncit.com/', '.duncit.com'],
    ['https://notduncit.com/', 'notduncit.com'],
    ['https://duncit.com.example.org/', 'duncit.com.example.org'],
  ])('keeps the answer for %s on %s', (url, domain) => {
    expect(declinedConsent(url, NOW).domain).toBe(domain);
  });

  it('is not marked secure on a plain-http host', () => {
    expect(declinedConsent('http://127.0.0.1:4000/', NOW)).toMatchObject({ domain: '127.0.0.1', secure: false });
  });
});
