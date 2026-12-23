import type { GoogleConnectionState } from './reputation.constants';

/** What Duncit knows about a venue's Google link; every field comes from the stored connection, never guessed. */
export interface GoogleConnectionFacts {
  hasConnection: boolean;
  /** Google rejected the stored refresh token (revoked or expired). */
  authorizationExpired: boolean;
  /** The Business Profile location is not verified by Google. */
  locationVerified: boolean;
  /** Google has granted this Duncit project Business Profile API access. */
  apiAccessGranted: boolean;
  /** The last sync failed and has not succeeded since. */
  lastSyncFailed: boolean;
}

/**
 * The one state a screen shows. Order matters: an expired sign-in outranks
 * everything because nothing else can be read until the owner reconnects.
 */
export function googleConnectionState(facts: GoogleConnectionFacts): GoogleConnectionState {
  if (!facts.hasConnection) return 'NOT_CONNECTED';
  if (facts.authorizationExpired) return 'AUTHORIZATION_EXPIRED';
  if (!facts.apiAccessGranted) return 'API_ACCESS_PENDING';
  if (!facts.locationVerified) return 'VERIFICATION_REQUIRED';
  return facts.lastSyncFailed ? 'SYNC_FAILED' : 'CONNECTED';
}

/** Only a connected state may show Google numbers; every other state shows none rather than a made-up one. */
export const mayShowGoogleMetrics = (state: GoogleConnectionState): boolean => state === 'CONNECTED' || state === 'SYNC_FAILED';

const PLACE_ID = /^[A-Za-z0-9_-]{10,200}$/;

/** Google's own review page for a place; null when the place id is not one Google could have issued. */
export function googleReviewLink(placeId: string): string | null {
  const id = placeId.trim();
  return PLACE_ID.test(id) ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(id)}` : null;
}
