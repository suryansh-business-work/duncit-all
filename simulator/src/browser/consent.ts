/**
 * The tracking question, answered "Reject all" before the first page.
 *
 * Unanswered, it lies over the lower half of a phone screen (the Log in button
 * with it) and stays in every recording. Declined, nothing a simulator does is
 * counted as a visit or credited to a campaign.
 *
 * The cookie is the contract of `packages/utils/src/consent.ts`, which this
 * standalone project cannot import. The native app's web build keeps the same
 * answer in localStorage instead (`app/mobile-app/src/stores/consent.store.ts`),
 * so a session answers it there too.
 */
const CONSENT_COOKIE = 'duncit_consent';
const CONSENT_STORAGE_KEY = 'duncit.consent';
const APEX = 'duncit.com';

export interface ConsentCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  sameSite: 'Lax';
}

const declinedChoice = (now: Date): string => JSON.stringify({ analytics: false, marketing: false, decided_at: now.toISOString() });

/** Every Duncit host shares one answer; any other host keeps its own. */
const scopeOf = (startUrl: string): string => {
  const { hostname } = new URL(startUrl);
  return hostname === APEX || hostname.endsWith(`.${APEX}`) ? `.${APEX}` : hostname;
};

/** One answer for every Duncit host, as the applications keep it; a host-only one anywhere else. */
export function declinedConsent(startUrl: string, now: Date): ConsentCookie {
  return {
    name: CONSENT_COOKIE,
    value: encodeURIComponent(declinedChoice(now)),
    domain: scopeOf(startUrl),
    path: '/',
    secure: new URL(startUrl).protocol === 'https:',
    sameSite: 'Lax',
  };
}

/** The same answer for an application that reads it from localStorage, and the hosts it is for: those the cookie covers. */
export interface StoredConsent {
  scope: string;
  key: string;
  value: string;
}

export function declinedStoredConsent(startUrl: string, now: Date): StoredConsent {
  return { scope: scopeOf(startUrl), key: CONSENT_STORAGE_KEY, value: declinedChoice(now) };
}

/**
 * Runs in the page before the application's own scripts (Playwright sends its
 * source there, so it uses nothing but what a page has). It writes only while
 * nothing is stored, so a choice made during the session stands.
 */
export function storeDeclinedConsent({ scope, key, value }: StoredConsent): void {
  const host = globalThis.location.hostname;
  const covered = scope.startsWith('.') ? host === scope.slice(1) || host.endsWith(scope) : host === scope;
  if (covered && globalThis.localStorage.getItem(key) === null) globalThis.localStorage.setItem(key, value);
}
