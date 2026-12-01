/**
 * The tracking question, answered "Reject all" before the first page.
 *
 * Unanswered, it lies over the lower half of a phone screen (the Log in button
 * with it) and stays in every recording. Declined, nothing a simulator does is
 * counted as a visit or credited to a campaign.
 *
 * The cookie is the contract of `packages/utils/src/consent.ts`, which this
 * standalone project cannot import.
 */
const CONSENT_COOKIE = 'duncit_consent';
const APEX = 'duncit.com';

export interface ConsentCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  secure: boolean;
  sameSite: 'Lax';
}

/** One answer for every Duncit host, as the applications keep it; a host-only one anywhere else. */
export function declinedConsent(startUrl: string, now: Date): ConsentCookie {
  const { hostname, protocol } = new URL(startUrl);
  return {
    name: CONSENT_COOKIE,
    value: encodeURIComponent(JSON.stringify({ analytics: false, marketing: false, decided_at: now.toISOString() })),
    domain: hostname === APEX || hostname.endsWith(`.${APEX}`) ? `.${APEX}` : hostname,
    path: '/',
    secure: protocol === 'https:',
    sameSite: 'Lax',
  };
}
