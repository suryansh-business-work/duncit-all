import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import {
  buildConsentUrl,
  exchangeCode,
  googleOAuthCredentials,
  oauthStatePurpose,
  readIdToken,
  refreshAccessToken,
  revokeGoogleToken,
  trimTrailingSlash,
  verifyOAuthState,
} from '@modules/platform/mailAutomation/gmail.oauth';
import { managedVenue } from '@modules/venues/venueFood/venueFoodOrder.shared';
import { iso } from '@modules/venues/venueDevice/venueSmart.shared';
import { logs } from '@observability/log';
import { GOOGLE_BUSINESS_SCOPE, REPUTATION_LOG, REPUTATION_PAGE_PATH, VENUE_GOOGLE_PURPOSE } from './reputation.constants';
import { googleConnectionState, mayShowGoogleMetrics } from './reputation.google';
import { GoogleBusinessError, listLocations, type GoogleLocation } from './reputation.googleApi';
import { VenueGoogleConnectionModel, type IVenueGoogleConnection } from './venueGoogleConnection.model';
import { VenueReputationSettingsModel } from './venueReputationSettings.model';

/**
 * The venue's own Google Business Profile sign-in: connect, choose the
 * location, refresh, disconnect. Every Google call goes through `withGoogle`,
 * which records what Google said so the status is always the real one.
 */

const SCOPES = ['openid', 'https://www.googleapis.com/auth/userinfo.email', GOOGLE_BUSINESS_SCOPE];

const fail = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

/** The OAuth purpose carries the venue, inside the signed state, so the callback cannot be pointed at another venue. */
const purposeFor = (venueId: string) => `${VENUE_GOOGLE_PURPOSE}:${venueId}`;
export const isVenueGooglePurpose = (purpose: string | null): boolean => !!purpose?.startsWith(`${VENUE_GOOGLE_PURPOSE}:`);

export const connectionOf = (venueId: string) => VenueGoogleConnectionModel.findOne({ venue_id: venueId }).lean<IVenueGoogleConnection>();

export const locationPath = (conn: Pick<IVenueGoogleConnection, 'account_name' | 'location_name'>): string =>
  conn.account_name && conn.location_name ? `${conn.account_name}/${conn.location_name}` : '';

/** What Google last told Duncit, as one status. */
export function googleStatus(conn: IVenueGoogleConnection | null, oauthReady: boolean) {
  const state = googleConnectionState({
    hasConnection: !!conn,
    authorizationExpired: conn?.auth_expired ?? false,
    apiAccessGranted: conn?.api_access ?? true,
    locationVerified: !conn?.location_name || conn.location_verified,
    lastSyncFailed: !!conn?.last_sync_error,
  });
  const showMetrics = mayShowGoogleMetrics(state);
  return {
    state,
    oauth_ready: oauthReady,
    google_email: conn?.google_email ?? '',
    location_chosen: !!conn?.location_name,
    location_title: conn?.location_title ?? '',
    place_id: conn?.place_id ?? '',
    google_rating: showMetrics ? (conn?.google_rating ?? null) : null,
    google_review_count: showMetrics ? (conn?.google_review_count ?? null) : null,
    metrics_at: showMetrics ? iso(conn?.metrics_at) : null,
    last_sync_at: iso(conn?.last_sync_at),
    last_sync_error: conn?.last_sync_error ?? '',
  };
}

/** A fresh access token; a refused refresh means the owner withdrew access or it lapsed. */
async function accessToken(conn: IVenueGoogleConnection): Promise<string> {
  try {
    return (await refreshAccessToken(openToken(conn.refresh_token))).access_token;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new GoogleBusinessError(/invalid_grant|expired|revoked/i.test(message) ? 'AUTH' : 'FAILED', message);
  }
}

/**
 * Runs one Google call for the venue and records the outcome: an expired
 * sign-in, API access not granted yet, or a failure. A refusal is rethrown in
 * words the screen shows as they are.
 */
export async function withGoogle<T>(venueId: string, run: (token: string, conn: IVenueGoogleConnection) => Promise<T>): Promise<T> {
  const conn = await connectionOf(venueId);
  if (!conn) return fail('FAILED_PRECONDITION', 'Connect your Google Business Profile first');
  try {
    const result = await run(await accessToken(conn), conn);
    await VenueGoogleConnectionModel.updateOne(
      { _id: conn._id },
      { $set: { auth_expired: false, api_access: true, last_sync_error: '', last_sync_at: new Date() } }
    );
    return result;
  } catch (error) {
    if (!(error instanceof GoogleBusinessError)) throw error;
    const failed: Record<GoogleBusinessError['kind'], Partial<IVenueGoogleConnection>> = {
      AUTH: { auth_expired: true },
      ACCESS: { api_access: false },
      NOT_FOUND: { last_sync_error: error.message },
      FAILED: { last_sync_error: error.message },
    };
    await VenueGoogleConnectionModel.updateOne({ _id: conn._id }, { $set: failed[error.kind] });
    logs.server.warn(REPUTATION_LOG, 'google', { venueId, kind: error.kind, msg: error.message });
    const words: Record<string, string> = {
      AUTH: 'Your Google sign-in has expired or was removed. Reconnect Google.',
      ACCESS: 'Google has not given Duncit Business Profile access yet. Use the review link and QR meanwhile.',
      NOT_FOUND: 'Google could not find that location or review',
      FAILED: `Google could not be reached: ${error.message}`,
    };
    return fail(error.kind === 'AUTH' ? 'UNAUTHENTICATED_GOOGLE' : 'GOOGLE_UNAVAILABLE', words[error.kind]);
  }
}

export const venueGoogle = {
  async oauthReady(): Promise<boolean> {
    return (await googleOAuthCredentials()) !== null;
  },

  async connectUrl(userId: string, venueId: string, loginHint?: string | null): Promise<string> {
    if (!(await venueGoogle.oauthReady())) {
      fail('FAILED_PRECONDITION', 'Google sign-in is not set up yet. Duncit has to add Google OAuth in the Tech portal first.');
    }
    return buildConsentUrl(userId, loginHint?.trim() || undefined, { scopes: SCOPES, purpose: purposeFor(venueId) });
  },

  /** The round trip's end: keep the sealed refresh token, and map the location when there is only one. */
  async completeConnect(code: string, state: string): Promise<string> {
    const purpose = oauthStatePurpose(state) ?? '';
    const venueId = purpose.slice(VENUE_GOOGLE_PURPOSE.length + 1);
    const userId = verifyOAuthState(state, purpose);
    if (!isVenueGooglePurpose(purpose) || !userId || !Types.ObjectId.isValid(venueId)) {
      throw new Error('This Google sign-in expired or was not started from Venue Studio. Try Connect Google again.');
    }
    await managedVenue(userId, false, venueId);
    const tokens = await exchangeCode(code);
    if (!tokens.scope.split(' ').includes(GOOGLE_BUSINESS_SCOPE)) {
      throw new Error('Business Profile access was not granted. Connect again and allow Duncit to manage your business on Google.');
    }
    if (!tokens.refresh_token) throw new Error('Google did not return a refresh token. Remove Duncit from your Google account access, then connect again.');
    const { email } = readIdToken(tokens.id_token);
    const before = await connectionOf(venueId);
    const sameAccount = before?.google_email === email;
    await VenueGoogleConnectionModel.updateOne(
      { venue_id: venueId },
      {
        $set: {
          connected_by: new Types.ObjectId(userId),
          google_email: email,
          refresh_token: sealToken(tokens.refresh_token),
          auth_expired: false,
          api_access: true,
          last_sync_error: '',
          ...(sameAccount ? {} : { account_name: '', location_name: '', location_title: '', place_id: '', location_verified: false, google_rating: null, google_review_count: null, metrics_at: null }),
        },
      },
      { upsert: true }
    );
    if (before?.refresh_token && !sameAccount) await revokeGoogleToken(openToken(before.refresh_token));
    logs.server.info(REPUTATION_LOG, 'google.connect', { venueId, by: userId, reconnect: !!before });
    try {
      const locations = await withGoogle(venueId, (token) => listLocations(token));
      if (locations.length === 1 && !(sameAccount && before?.location_name)) await venueGoogle.mapLocation(venueId, locations[0]);
    } catch (error) {
      // Connected all the same: the status shows what Google said (e.g. API access pending).
      logs.server.warn(REPUTATION_LOG, 'google.locations', { venueId, error });
    }
    return venueId;
  },

  /** Where the callback sends the browser: the Reputation page in Venue Studio's web console. */
  async callbackRedirect(query: { code: string; state: string; denied: string }): Promise<string> {
    const destination = new URL(`${trimTrailingSlash((await getUrlConfigs()).partnersUrl)}${REPUTATION_PAGE_PATH}`);
    if (query.denied || !query.code) {
      destination.searchParams.set('google', 'cancelled');
      return destination.toString();
    }
    try {
      destination.searchParams.set('venue', await venueGoogle.completeConnect(query.code, query.state));
      destination.searchParams.set('google', 'connected');
    } catch (error) {
      logs.server.error(REPUTATION_LOG, 'google.callback', { error, msg: 'could not complete the Google Business Profile connection' });
      destination.searchParams.set('google', 'failed');
      destination.searchParams.set('error', (error instanceof Error ? error.message : String(error)).slice(0, 300));
    }
    return destination.toString();
  },

  locations: (venueId: string): Promise<GoogleLocation[]> => withGoogle(venueId, (token) => listLocations(token)),

  async mapLocation(venueId: string, location: GoogleLocation): Promise<void> {
    await VenueGoogleConnectionModel.updateOne(
      { venue_id: venueId },
      {
        $set: {
          account_name: location.account_name,
          location_name: location.location_name,
          location_title: location.title,
          place_id: location.place_id,
          location_verified: location.verified,
          google_rating: null,
          google_review_count: null,
          metrics_at: null,
        },
      }
    );
    // The review link follows the mapped place unless the owner typed one already.
    if (location.place_id) {
      await VenueReputationSettingsModel.updateOne(
        { venue_id: venueId, google_place_id: { $in: ['', null] } },
        { $set: { google_place_id: location.place_id } },
        { upsert: false }
      );
    }
  },

  async chooseLocation(venueId: string, locationName: string): Promise<void> {
    const location = (await venueGoogle.locations(venueId)).find((each) => each.location_name === locationName);
    if (location) await venueGoogle.mapLocation(venueId, location);
    else fail('NOT_FOUND', 'That location is not on your Google account');
  },

  /** Keep Google's aggregate rating, the one number shown with Google's name on it. */
  async recordMetrics(venueId: string, rating: number | null, count: number | null): Promise<void> {
    if (rating === null && count === null) return;
    await VenueGoogleConnectionModel.updateOne({ venue_id: venueId }, { $set: { google_rating: rating, google_review_count: count, metrics_at: new Date() } });
  },

  /** Forget the Google account and withdraw Duncit's access at Google. Replies already on Google stay there. */
  async disconnect(venueId: string, by: string): Promise<void> {
    const conn = await connectionOf(venueId);
    if (!conn) return;
    await VenueGoogleConnectionModel.deleteOne({ _id: conn._id });
    const failed = await revokeGoogleToken(openToken(conn.refresh_token));
    if (failed) logs.server.warn(REPUTATION_LOG, 'google.revoke', { venueId, msg: failed });
    logs.server.info(REPUTATION_LOG, 'google.disconnect', { venueId, by });
  },
};
