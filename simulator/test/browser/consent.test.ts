import { afterEach, describe, expect, it, vi } from 'vitest';
import { declinedConsent, declinedStoredConsent, storeDeclinedConsent } from '../../src/browser/consent.ts';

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

describe('storeDeclinedConsent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Runs the page script against one page's address and storage, the way the browser would. */
  const runOn = (startUrl: string, pageHost: string, held: Record<string, string> = {}): Record<string, string> => {
    const storage = { ...held };
    vi.stubGlobal('location', { hostname: pageHost });
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage[key] ?? null, setItem: (key: string, value: string) => (storage[key] = value) });
    storeDeclinedConsent(declinedStoredConsent(startUrl, NOW));
    return storage;
  };

  it('answers the native app’s stored question with nothing allowed', () => {
    const stored = runOn('https://staging.native.duncit.com/login/with-password', 'staging.native.duncit.com');
    expect(Object.keys(stored)).toEqual(['duncit.consent']);
    expect(contract.parseConsent(stored['duncit.consent'] ?? '', NOW)).toEqual({ analytics: false, marketing: false, decided_at: NOW.toISOString() });
  });

  it.each([
    ['another Duncit host', 'https://native.duncit.com/', 'staging.server.duncit.com', true],
    ['the apex', 'https://native.duncit.com/', 'duncit.com', true],
    ['a look-alike host', 'https://native.duncit.com/', 'notduncit.com', false],
    ['a host that only starts like Duncit', 'https://native.duncit.com/', 'duncit.com.example.org', false],
    ['the same non-Duncit host', 'http://127.0.0.1:4000/', '127.0.0.1', true],
    ['another non-Duncit host', 'http://127.0.0.1:4000/', 'example.org', false],
  ])('on %s writes %s', (_what, startUrl, pageHost, writes) => {
    expect('duncit.consent' in runOn(startUrl, pageHost)).toBe(writes);
  });

  it('leaves a choice already made in the session as it is', () => {
    const made = JSON.stringify({ analytics: true, marketing: false, decided_at: NOW.toISOString() });
    expect(runOn('https://native.duncit.com/', 'native.duncit.com', { 'duncit.consent': made })).toEqual({ 'duncit.consent': made });
  });
});
