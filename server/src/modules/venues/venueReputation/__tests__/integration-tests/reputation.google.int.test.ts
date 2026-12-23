/**
 * The venue's Google Business Profile link: status, the sign-in round trip,
 * every Google call's outcome recorded on the connection, choosing the
 * location and disconnecting. Google itself never answers: the token
 * endpoints and the Business Profile fetch layer are stand-ins.
 */
import { buildConsentUrl, exchangeCode, googleOAuthCredentials, refreshAccessToken, revokeGoogleToken, signOAuthState } from '@modules/platform/mailAutomation/gmail.oauth';
import { isSealed, openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { logs } from '@observability/log';
import { outboundFetch } from '@utils/outboundFetch';
import { GOOGLE_BUSINESS_SCOPE } from '../../reputation.constants';
import { googleStatus, isVenueGooglePurpose, locationPath, venueGoogle } from '../../reputation.googleService';
import { venueReputationService as service } from '../../reputation.service';
import { VenueReputationSettingsModel } from '../../venueReputationSettings.model';
import {
  ACCOUNT,
  LOCATION,
  PLACE_ID,
  connectGoogle,
  connectionRow,
  googleAnswer,
  hex,
  idToken,
  makeVenue,
  refusal,
  setVenueSmartFlags,
  staff,
} from '../reputationTestKit';

jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({
  ...jest.requireActual('@modules/platform/mailAutomation/gmail.oauth'),
  googleOAuthCredentials: jest.fn(),
  buildConsentUrl: jest.fn(),
  exchangeCode: jest.fn(),
  refreshAccessToken: jest.fn(),
  revokeGoogleToken: jest.fn(),
}));
jest.mock('@utils/outboundFetch', () => ({ ...jest.requireActual('@utils/outboundFetch'), outboundFetch: jest.fn() }));
jest.mock('@config/url-configs', () => ({
  ...jest.requireActual('@config/url-configs'),
  getUrlConfigs: jest.fn(async () => ({ partnersUrl: 'https://partners.duncit.test/' })),
}));

const creds = googleOAuthCredentials as jest.Mock;
const consent = buildConsentUrl as jest.Mock;
const exchange = exchangeCode as jest.Mock;
const refresh = refreshAccessToken as jest.Mock;
const revoke = revokeGoogleToken as jest.Mock;
const fetchMock = outboundFetch as jest.Mock;

const PURPOSE = 'venue_google_business';
const PAGE = 'https://partners.duncit.test/venues/smart/reputation';
const SECOND_PLACE = 'ChIJsecond_place_0002';

const rawLocation = (id: string, over: Record<string, unknown> = {}) => ({
  name: `locations/${id}`,
  title: `Brew Lab ${id}`,
  metadata: { placeId: PLACE_ID, hasVoiceOfMerchant: true },
  ...over,
});

/** Google's account and location lists; any other URL is a test mistake. */
function googleLists(locations: unknown[], accountsStatus = 200, errorBody: unknown = {}) {
  fetchMock.mockImplementation(async (_service: string, url: string) => {
    if (url.includes('mybusinessaccountmanagement')) return googleAnswer(accountsStatus, accountsStatus === 200 ? { accounts: [{ name: ACCOUNT }] } : errorBody);
    if (url.includes('mybusinessbusinessinformation')) return googleAnswer(200, { locations });
    throw new Error(`Unexpected Google call ${url}`);
  });
}

const tokens = (over: Record<string, unknown> = {}) => ({
  access_token: 'access-new',
  refresh_token: 'refresh-new',
  expires_in: 3600,
  scope: `openid https://www.googleapis.com/auth/userinfo.email ${GOOGLE_BUSINESS_SCOPE}`,
  id_token: idToken('Owner@Cafe.test'),
  ...over,
});

const callback = (venueId: string, signer: string, over: Partial<{ code: string; state: string; denied: string }> = {}) =>
  venueGoogle.callbackRedirect({ code: 'one-time-code', state: signOAuthState(signer, `${PURPOSE}:${venueId}`), denied: '', ...over });

const params = (url: string) => Object.fromEntries(new URL(url).searchParams);

beforeEach(async () => {
  await setVenueSmartFlags(true);
  creds.mockReset().mockResolvedValue({ clientId: 'client-id', clientSecret: 'client-secret', redirectUri: 'https://api.duncit.test/gmail/oauth/callback' });
  consent.mockReset().mockResolvedValue('https://accounts.google.test/consent');
  exchange.mockReset().mockResolvedValue(tokens());
  refresh.mockReset().mockResolvedValue({ access_token: 'access-1', expires_in: 3600, scope: GOOGLE_BUSINESS_SCOPE });
  revoke.mockReset().mockResolvedValue(null);
  fetchMock.mockReset();
});

describe('the Google status a screen shows', () => {
  it('is NOT_CONNECTED with nothing made up when the venue never linked Google', () => {
    expect(googleStatus(null, false)).toEqual({
      state: 'NOT_CONNECTED',
      oauth_ready: false,
      google_email: '',
      location_chosen: false,
      location_title: '',
      place_id: '',
      google_rating: null,
      google_review_count: null,
      metrics_at: null,
      last_sync_at: null,
      last_sync_error: '',
    });
  });

  it('shows Google’s own numbers, with their date, only while connected', async () => {
    const venue = await makeVenue();
    const metricsAt = new Date('2026-12-20T08:00:00Z');
    await connectGoogle(venue.venueId, { google_rating: 4.6, google_review_count: 120, metrics_at: metricsAt, last_sync_at: metricsAt });
    const status = await service.google.status(venue.owner, venue.venueId, null);
    expect(status).toEqual({
      state: 'CONNECTED',
      oauth_ready: true,
      google_email: 'owner@cafe.test',
      location_chosen: true,
      location_title: 'Brew Lab, Hazratganj',
      place_id: PLACE_ID,
      google_rating: 4.6,
      google_review_count: 120,
      metrics_at: '2026-12-20T08:00:00.000Z',
      last_sync_at: '2026-12-20T08:00:00.000Z',
      last_sync_error: '',
    });
  });

  it.each([
    [{ auth_expired: true, api_access: false }, 'AUTHORIZATION_EXPIRED', false],
    [{ api_access: false }, 'API_ACCESS_PENDING', false],
    [{ location_verified: false }, 'VERIFICATION_REQUIRED', false],
    [{ location_name: '', location_verified: false }, 'CONNECTED', true],
    [{ last_sync_error: 'Backend error' }, 'SYNC_FAILED', true],
  ])('reads %j as %s', async (over, state, showsNumbers) => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId, { google_rating: 4.1, google_review_count: 9, metrics_at: new Date(), ...over });
    const status = googleStatus(await connectionRow(venue.venueId), true);
    expect(status.state).toBe(state);
    expect(status.google_rating).toBe(showsNumbers ? 4.1 : null);
    expect(status.google_review_count).toBe(showsNumbers ? 9 : null);
    expect(status.metrics_at === null).toBe(!showsNumbers);
  });

  it('shows no rating while connected when Google never sent one', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId, { last_sync_error: 'Backend error' });
    expect(googleStatus(await connectionRow(venue.venueId), true)).toMatchObject({ state: 'SYNC_FAILED', google_rating: null, google_review_count: null, metrics_at: null });
  });

  it('says when Duncit has no Google sign-in set up yet', async () => {
    const venue = await makeVenue();
    creds.mockResolvedValue(null);
    expect(await service.google.status(venue.owner, venue.venueId, null)).toMatchObject({ state: 'NOT_CONNECTED', oauth_ready: false });
  });
});

describe('starting the Google sign-in', () => {
  it('asks Google for Business Profile access for this venue, signed for the owner', async () => {
    const venue = await makeVenue();
    expect(await service.google.connectUrl(venue.owner, venue.venueId)).toBe('https://accounts.google.test/consent');
    expect(consent).toHaveBeenCalledWith(venue.ownerId, undefined, {
      scopes: ['openid', 'https://www.googleapis.com/auth/userinfo.email', GOOGLE_BUSINESS_SCOPE],
      purpose: `${PURPOSE}:${venue.venueId}`,
    });
  });

  it.each([
    [' owner@cafe.test ', 'owner@cafe.test'],
    ['   ', undefined],
    [null, undefined],
  ])('passes the login hint %j as %j', async (hint, expected) => {
    const venue = await makeVenue();
    await service.google.connectUrl(venue.owner, venue.venueId, hint);
    expect(consent.mock.calls[0][1]).toBe(expected);
  });

  it('is refused until Duncit sets up Google sign-in, and for Duncit staff', async () => {
    const venue = await makeVenue();
    expect((await refusal(() => service.google.connectUrl(staff(), venue.venueId))).message).toBe('Only the venue owner can connect Google');
    creds.mockResolvedValue(null);
    expect(await refusal(() => service.google.connectUrl(venue.owner, venue.venueId))).toMatchObject({
      code: 'FAILED_PRECONDITION',
      message: 'Google sign-in is not set up yet. Duncit has to add Google OAuth in the Tech portal first.',
    });
    expect(consent).not.toHaveBeenCalled();
  });
});

describe('finishing the Google sign-in', () => {
  it('keeps only the sealed refresh token, maps the one location, and fills an empty review place id', async () => {
    const venue = await makeVenue();
    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, google_place_id: '' });
    googleLists([rawLocation('222')]);

    const url = await callback(venue.venueId, venue.ownerId);

    expect(url.startsWith(`${PAGE}?`)).toBe(true);
    expect(params(url)).toEqual({ venue: venue.venueId, google: 'connected' });
    expect(exchange).toHaveBeenCalledWith('one-time-code');
    const row = await connectionRow(venue.venueId);
    expect(row).toMatchObject({
      google_email: 'owner@cafe.test',
      account_name: ACCOUNT,
      location_name: LOCATION,
      location_title: 'Brew Lab 222',
      place_id: PLACE_ID,
      location_verified: true,
      auth_expired: false,
      api_access: true,
      last_sync_error: '',
    });
    expect(row?.connected_by.toHexString()).toBe(venue.ownerId);
    expect(isSealed(row?.refresh_token)).toBe(true);
    expect(openToken(row?.refresh_token)).toBe('refresh-new');
    expect(refresh).toHaveBeenCalledWith('refresh-new');
    expect(row?.last_sync_at).toBeInstanceOf(Date);
    expect((await VenueReputationSettingsModel.findOne({ venue_id: venue.venueId }).lean())?.google_place_id).toBe(PLACE_ID);
    expect(revoke).not.toHaveBeenCalled();
  });

  it('never overwrites a place id the owner typed, and creates no settings for a venue without any', async () => {
    const typed = await makeVenue();
    await VenueReputationSettingsModel.create({ venue_id: typed.venueId, google_place_id: SECOND_PLACE });
    const bare = await makeVenue('Bare');
    googleLists([rawLocation('222')]);

    await callback(typed.venueId, typed.ownerId);
    await callback(bare.venueId, bare.ownerId);

    expect((await VenueReputationSettingsModel.findOne({ venue_id: typed.venueId }).lean())?.google_place_id).toBe(SECOND_PLACE);
    expect(await VenueReputationSettingsModel.countDocuments({ venue_id: bare.venueId })).toBe(0);
    expect((await connectionRow(bare.venueId))?.location_name).toBe(LOCATION);
  });

  it('maps a location Google gives no place id for without touching the review link', async () => {
    const venue = await makeVenue();
    await VenueReputationSettingsModel.create({ venue_id: venue.venueId, google_place_id: '' });
    googleLists([rawLocation('222', { metadata: undefined })]);
    await callback(venue.venueId, venue.ownerId);
    expect(await connectionRow(venue.venueId)).toMatchObject({ location_name: LOCATION, place_id: '', location_verified: false });
    expect((await VenueReputationSettingsModel.findOne({ venue_id: venue.venueId }).lean())?.google_place_id).toBe('');
  });

  it('on a reconnect with the same Google account keeps the chosen location and its numbers', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId, { google_rating: 4.2, google_review_count: 30, auth_expired: true });
    googleLists([rawLocation('999')]);

    expect(params(await callback(venue.venueId, venue.ownerId)).google).toBe('connected');

    const row = await connectionRow(venue.venueId);
    expect(row).toMatchObject({ location_name: LOCATION, google_rating: 4.2, google_review_count: 30, auth_expired: false });
    expect(openToken(row?.refresh_token)).toBe('refresh-new');
    expect(revoke).not.toHaveBeenCalled();
  });

  it('on a reconnect with the same account that never chose a location, maps the only one', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId, { account_name: '', location_name: '', place_id: '' });
    googleLists([rawLocation('222')]);
    await callback(venue.venueId, venue.ownerId);
    expect((await connectionRow(venue.venueId))?.location_name).toBe(LOCATION);
  });

  it('with another Google account forgets the old location and numbers, withdraws the old token, and lets the owner choose among several', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId, { google_email: 'old@cafe.test', refresh_token: 'old-refresh', google_rating: 4.2, google_review_count: 30 });
    googleLists([rawLocation('222'), rawLocation('333')]);

    await callback(venue.venueId, venue.ownerId);

    expect(revoke).toHaveBeenCalledWith('old-refresh');
    expect(await connectionRow(venue.venueId)).toMatchObject({
      google_email: 'owner@cafe.test',
      account_name: '',
      location_name: '',
      location_title: '',
      place_id: '',
      location_verified: false,
      google_rating: null,
      google_review_count: null,
      metrics_at: null,
    });
  });

  it('stays connected when Google has not granted Business Profile access yet, and the status says so', async () => {
    const venue = await makeVenue();
    googleLists([], 403);
    expect(params(await callback(venue.venueId, venue.ownerId)).google).toBe('connected');
    expect((await service.google.status(venue.owner, venue.venueId, null)).state).toBe('API_ACCESS_PENDING');
  });

  it('reads Google’s 429 with a quota limit of 0 as access pending, not a failed sync', async () => {
    const venue = await makeVenue();
    const zeroQuota = { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded', details: [{ reason: 'RATE_LIMIT_EXCEEDED', metadata: { quota_limit_value: '0' } }] } };
    googleLists([], 429, zeroQuota);
    expect(params(await callback(venue.venueId, venue.ownerId)).google).toBe('connected');
    expect(await connectionRow(venue.venueId)).toMatchObject({ api_access: false, last_sync_error: '' });
    expect((await service.google.status(venue.owner, venue.venueId, null)).state).toBe('API_ACCESS_PENDING');
  });

  it('keeps an ordinary 429 rate limit a failed sync', async () => {
    const venue = await makeVenue();
    googleLists([], 429, { error: { code: 429, message: 'Rate limited', details: [{ metadata: { quota_limit_value: '300' } }] } });
    expect(params(await callback(venue.venueId, venue.ownerId)).google).toBe('connected');
    expect(await connectionRow(venue.venueId)).toMatchObject({ api_access: true, last_sync_error: 'Rate limited' });
    expect((await service.google.status(venue.owner, venue.venueId, null)).state).toBe('SYNC_FAILED');
  });

  it.each([
    [{ denied: 'access_denied' }],
    [{ code: '' }],
  ])('sends the owner back as cancelled for %j', async (over) => {
    const venue = await makeVenue();
    expect(params(await callback(venue.venueId, venue.ownerId, over))).toEqual({ google: 'cancelled' });
    expect(exchange).not.toHaveBeenCalled();
    expect(await connectionRow(venue.venueId)).toBeNull();
  });

  const EXPIRED = 'This Google sign-in expired or was not started from Venue Studio. Try Connect Google again.';

  it.each([
    ['a forged state', (venueId: string, ownerId: string) => ({ state: `forged-${venueId}-${ownerId}` })],
    ['a Mail Automation state', (_venueId: string, ownerId: string) => ({ state: signOAuthState(ownerId) })],
    ['a state for no venue id', (_venueId: string, ownerId: string) => ({ state: signOAuthState(ownerId, `${PURPOSE}:not-a-venue`) })],
  ])('refuses %s', async (_label, stateFor) => {
    const venue = await makeVenue();
    const url = await callback(venue.venueId, venue.ownerId, stateFor(venue.venueId, venue.ownerId));
    expect(params(url)).toEqual({ google: 'failed', error: EXPIRED });
    expect(exchange).not.toHaveBeenCalled();
  });

  it('refuses a sign-in started by someone who does not own the venue, or for a venue that does not exist', async () => {
    const venue = await makeVenue();
    expect(params(await callback(venue.venueId, hex()))).toEqual({ google: 'failed', error: 'Not your venue' });
    expect(params(await callback(hex(), venue.ownerId))).toEqual({ google: 'failed', error: 'Venue not found' });
    expect(exchange).not.toHaveBeenCalled();
  });

  it.each([
    [tokens({ scope: 'openid https://www.googleapis.com/auth/userinfo.email' }), 'Business Profile access was not granted. Connect again and allow Duncit to manage your business on Google.'],
    [tokens({ refresh_token: undefined }), 'Google did not return a refresh token. Remove Duncit from your Google account access, then connect again.'],
  ])('saves nothing when Google’s answer is not enough (%#)', async (answer, error) => {
    const venue = await makeVenue();
    exchange.mockResolvedValue(answer);
    expect(params(await callback(venue.venueId, venue.ownerId))).toEqual({ google: 'failed', error });
    expect(await connectionRow(venue.venueId)).toBeNull();
  });

  it('reports a token exchange failure in at most 300 characters, whatever was thrown', async () => {
    const venue = await makeVenue();
    exchange.mockRejectedValueOnce(new Error(`Google token request failed: ${'x'.repeat(400)}`));
    expect(params(await callback(venue.venueId, venue.ownerId)).error).toHaveLength(300);
    exchange.mockRejectedValueOnce('socket hang up');
    expect(params(await callback(venue.venueId, venue.ownerId))).toEqual({ google: 'failed', error: 'socket hang up' });
  });

  it('tells the shared Google callback route which flows are its own', () => {
    expect(isVenueGooglePurpose(`${PURPOSE}:${hex()}`)).toBe(true);
    expect(isVenueGooglePurpose(PURPOSE)).toBe(false);
    expect(isVenueGooglePurpose('gmail_connect')).toBe(false);
    expect(isVenueGooglePurpose(null)).toBe(false);
  });
});

describe('every Google call records what Google said', () => {
  it('refuses before calling Google when the venue never connected', async () => {
    const venue = await makeVenue();
    expect(await refusal(() => service.google.locations(venue.owner, venue.venueId, null))).toMatchObject({
      code: 'FAILED_PRECONDITION',
      message: 'Connect your Google Business Profile first',
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('clears earlier failures once Google answers, opening a sealed or a legacy plain token', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId, { refresh_token: sealToken('sealed-refresh'), auth_expired: true, api_access: false, last_sync_error: 'old' });
    googleLists([rawLocation('222'), rawLocation('333', { title: undefined, metadata: { hasVoiceOfMerchant: false } })]);

    const locations = await service.google.locations(venue.owner, venue.venueId, null);

    expect(locations.map((each) => [each.location_name, each.title, each.place_id, each.verified])).toEqual([
      [LOCATION, 'Brew Lab 222', PLACE_ID, true],
      ['locations/333', '', '', false],
    ]);
    expect(refresh).toHaveBeenCalledWith('sealed-refresh');
    expect(fetchMock.mock.calls[0][2].headers.authorization).toBe('Bearer access-1');
    expect(await connectionRow(venue.venueId)).toMatchObject({ auth_expired: false, api_access: true, last_sync_error: '', last_sync_at: expect.any(Date) });

    const legacy = await makeVenue('Legacy');
    await connectGoogle(legacy.venueId);
    await venueGoogle.locations(legacy.venueId);
    expect(refresh).toHaveBeenLastCalledWith('plain-refresh-token');
  });

  it.each([
    [401, {}, 'UNAUTHENTICATED_GOOGLE', 'Your Google sign-in has expired or was removed. Reconnect Google.', { auth_expired: true }],
    [403, {}, 'GOOGLE_UNAVAILABLE', 'Google has not given Duncit Business Profile access yet. Use the review link and QR meanwhile.', { api_access: false }],
    [404, {}, 'GOOGLE_UNAVAILABLE', 'Google could not find that location or review', { last_sync_error: 'Google answered 404' }],
    [500, { error: { message: 'Backend error' } }, 'GOOGLE_UNAVAILABLE', 'Google could not be reached: Backend error', { last_sync_error: 'Backend error' }],
  ])('Google answering %i is refused in words and recorded', async (status, body, code, message, recorded) => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);
    fetchMock.mockImplementation(async () => googleAnswer(status, body));
    const warn = jest.spyOn(logs.server, 'warn');

    expect(await refusal(() => venueGoogle.locations(venue.venueId))).toMatchObject({ code, message });
    expect(await connectionRow(venue.venueId)).toMatchObject(recorded);
    expect(warn).toHaveBeenCalledWith('venue-reputation', 'google', expect.objectContaining({ venueId: venue.venueId }));
    warn.mockRestore();
  });

  it.each([
    [new Error('Google token request failed: invalid_grant'), 'UNAUTHENTICATED_GOOGLE', 'Your Google sign-in has expired or was removed. Reconnect Google.'],
    [new Error('Google token request failed: Token has been expired or revoked.'), 'UNAUTHENTICATED_GOOGLE', 'Your Google sign-in has expired or was removed. Reconnect Google.'],
    [new Error('Google token request failed: HTTP 500'), 'GOOGLE_UNAVAILABLE', 'Google could not be reached: Google token request failed: HTTP 500'],
    ['socket hang up', 'GOOGLE_UNAVAILABLE', 'Google could not be reached: socket hang up'],
  ])('a refused token refresh (%s) never reaches Google', async (thrown, code, message) => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);
    refresh.mockRejectedValue(thrown);
    expect(await refusal(() => venueGoogle.locations(venue.venueId))).toMatchObject({ code, message });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes on a failure that is not Google’s answer, recording nothing', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);
    fetchMock.mockRejectedValue(new Error('network down'));
    await expect(venueGoogle.locations(venue.venueId)).rejects.toThrow('network down');
    expect(await connectionRow(venue.venueId)).toMatchObject({ auth_expired: false, api_access: true, last_sync_error: '', last_sync_at: null });
  });
});

describe('choosing the location', () => {
  it('maps the chosen location, forgets the old numbers and answers the new status', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId, { google_rating: 4.5, google_review_count: 80, metrics_at: new Date() });
    googleLists([rawLocation('222'), rawLocation('333', { title: 'Brew Lab Two', metadata: { placeId: SECOND_PLACE, hasVoiceOfMerchant: false } })]);

    const status = await service.google.chooseLocation(venue.owner, venue.venueId, ' locations/333 ');

    expect(status).toMatchObject({ state: 'VERIFICATION_REQUIRED', oauth_ready: true, location_title: 'Brew Lab Two', place_id: SECOND_PLACE, google_rating: null });
    expect(await connectionRow(venue.venueId)).toMatchObject({ location_name: 'locations/333', google_review_count: null, metrics_at: null });
  });

  it('refuses a location the account does not manage, a malformed name, and Duncit staff', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);
    googleLists([rawLocation('222')]);
    expect(await refusal(() => service.google.chooseLocation(venue.owner, venue.venueId, 'locations/444'))).toMatchObject({
      code: 'NOT_FOUND',
      message: 'That location is not on your Google account',
    });
    expect(await refusal(() => service.google.chooseLocation(venue.owner, venue.venueId, 'accounts/1'))).toMatchObject({ code: 'BAD_USER_INPUT', message: 'Choose a location' });
    expect((await refusal(() => service.google.chooseLocation(staff(), venue.venueId, LOCATION))).code).toBe('FORBIDDEN');
    expect((await connectionRow(venue.venueId))?.location_name).toBe(LOCATION);
  });

  it('builds the location path only once both halves are known', () => {
    expect(locationPath({ account_name: ACCOUNT, location_name: LOCATION })).toBe(`${ACCOUNT}/${LOCATION}`);
    expect(locationPath({ account_name: ACCOUNT, location_name: '' })).toBe('');
    expect(locationPath({ account_name: '', location_name: LOCATION })).toBe('');
  });
});

describe('Google’s aggregate rating', () => {
  it('is kept with its date when Google sends any part of it, and left alone when Google sends none', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);

    await venueGoogle.recordMetrics(venue.venueId, null, null);
    expect((await connectionRow(venue.venueId))?.metrics_at).toBeNull();

    await venueGoogle.recordMetrics(venue.venueId, null, 12);
    expect(await connectionRow(venue.venueId)).toMatchObject({ google_rating: null, google_review_count: 12, metrics_at: expect.any(Date) });

    await venueGoogle.recordMetrics(venue.venueId, 4.4, 13);
    expect(await connectionRow(venue.venueId)).toMatchObject({ google_rating: 4.4, google_review_count: 13 });
  });
});

describe('disconnecting Google', () => {
  it('forgets the account and withdraws Duncit’s access at Google', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);
    expect(await service.google.disconnect(venue.owner, venue.venueId)).toMatchObject({ state: 'NOT_CONNECTED', oauth_ready: true, google_email: '' });
    expect(await connectionRow(venue.venueId)).toBeNull();
    expect(revoke).toHaveBeenCalledWith('plain-refresh-token');
  });

  it('still forgets the account when Google will not confirm the withdrawal, and logs why', async () => {
    const venue = await makeVenue();
    await connectGoogle(venue.venueId);
    revoke.mockResolvedValue('Google answered 503 to the token revocation');
    const warn = jest.spyOn(logs.server, 'warn');
    await service.google.disconnect(venue.owner, venue.venueId);
    expect(await connectionRow(venue.venueId)).toBeNull();
    expect(warn).toHaveBeenCalledWith('venue-reputation', 'google.revoke', { venueId: venue.venueId, msg: 'Google answered 503 to the token revocation' });
    warn.mockRestore();
  });

  it('is a no-op for a venue that never connected, and refused for Duncit staff', async () => {
    const venue = await makeVenue();
    creds.mockResolvedValue(null);
    expect(await service.google.disconnect(venue.owner, venue.venueId)).toMatchObject({ state: 'NOT_CONNECTED', oauth_ready: false });
    expect(revoke).not.toHaveBeenCalled();
    await connectGoogle(venue.venueId);
    expect((await refusal(() => service.google.disconnect(staff(), venue.venueId))).code).toBe('FORBIDDEN');
    expect(await connectionRow(venue.venueId)).not.toBeNull();
  });
});
