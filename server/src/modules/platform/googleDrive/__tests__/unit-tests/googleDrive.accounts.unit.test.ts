/**
 * Connecting a Google account to the Drive manager: the consent screen asks
 * for the Drive scope under a state only this flow accepts; the callback keeps
 * a sealed refresh token, makes the first account the default and never
 * steals the default on a reconnect; switching and disconnecting reset the
 * remembered identity, and a disconnect withdraws the grant at Google.
 */
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import {
  buildConsentUrl,
  exchangeCode,
  googleOAuthCredentials,
  gmailRedirectUri,
  readIdToken,
  revokeGoogleToken,
  verifyOAuthState,
} from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { GOOGLE_DRIVE_PURPOSE, GOOGLE_DRIVE_SCOPES, SERVICE_ACCOUNT, googleDriveAccounts } from '../../googleDrive.accounts';
import { resetDriveCredential } from '../../googleDrive.credential';
import { GoogleDriveAccountModel } from '../../googleDriveAccount.model';

jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));
jest.mock('@modules/crm/marketing/social/social.tokens', () => ({ sealToken: jest.fn((t: string) => `sealed:${t}`), openToken: jest.fn((t: string) => `open:${t}`) }));
jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({
  ...jest.requireActual('@modules/platform/mailAutomation/gmail.oauth'),
  buildConsentUrl: jest.fn(),
  exchangeCode: jest.fn(),
  googleOAuthCredentials: jest.fn(),
  gmailRedirectUri: jest.fn(),
  readIdToken: jest.fn(),
  revokeGoogleToken: jest.fn(),
  verifyOAuthState: jest.fn(),
}));
jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../googleDrive.credential', () => ({ resetDriveCredential: jest.fn() }));
jest.mock('../../googleDriveAccount.model', () => ({
  GoogleDriveAccountModel: { find: jest.fn(), findById: jest.fn(), findOneAndUpdate: jest.fn(), exists: jest.fn(), updateMany: jest.fn(), updateOne: jest.fn(), deleteOne: jest.fn() },
}));

const model = GoogleDriveAccountModel as unknown as Record<string, jest.Mock>;
const USER = new Types.ObjectId().toHexString();
const ID = new Types.ObjectId().toHexString();
const DRIVE = 'https://www.googleapis.com/auth/drive';
const CREATED = new Date('2026-12-01T00:00:00.000Z');
const UPDATED = new Date('2026-12-06T00:00:00.000Z');

const lean = (value: unknown) => ({ lean: jest.fn().mockResolvedValue(value) });
const doc = (extra: object = {}) => ({ _id: ID, email: 'admin@duncit.test', is_default: true, scopes: [DRIVE], last_error: '', last_error_at: null, created_at: CREATED, updated_at: UPDATED, ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  (getUrlConfigs as jest.Mock).mockResolvedValue({ marketingUrl: 'https://marketing.test/' });
  (googleOAuthCredentials as jest.Mock).mockResolvedValue({ clientId: 'c', clientSecret: 's', redirectUri: 'r' });
  (gmailRedirectUri as jest.Mock).mockResolvedValue('https://server.test/gmail/oauth/callback');
  (verifyOAuthState as jest.Mock).mockReturnValue(USER);
  (exchangeCode as jest.Mock).mockResolvedValue({ access_token: 'at', refresh_token: 'rt', scope: `openid ${DRIVE}`, expires_in: 3600, id_token: 'idt' });
  (readIdToken as jest.Mock).mockReturnValue({ email: 'admin@duncit.test', sub: 'sub-1' });
  model.exists.mockResolvedValue(null);
  model.findOneAndUpdate.mockReturnValue(lean(doc()));
});

describe('list and oauthSetup', () => {
  it('lists the accounts default first, with dates as ISO strings and errors spelled out', async () => {
    model.find.mockReturnValue({ sort: jest.fn().mockReturnValue(lean([doc({ last_error: 'revoked', last_error_at: UPDATED, scopes: undefined })])) });
    await expect(googleDriveAccounts.list()).resolves.toEqual([
      { id: ID, email: 'admin@duncit.test', is_default: true, scopes: [], last_error: 'revoked', last_error_at: UPDATED.toISOString(), connected_at: CREATED.toISOString(), updated_at: UPDATED.toISOString() },
    ]);
  });

  it('spells a working account’s error and its time as empty, not as missing', async () => {
    model.find.mockReturnValue({ sort: jest.fn().mockReturnValue(lean([doc({ last_error: undefined, last_error_at: null })])) });
    await expect(googleDriveAccounts.list()).resolves.toEqual([expect.objectContaining({ last_error: '', last_error_at: '' })]);
  });

  it('says whether accounts can be connected, and the redirect URI to register', async () => {
    await expect(googleDriveAccounts.oauthSetup()).resolves.toEqual({ configured: true, redirect_uri: 'https://server.test/gmail/oauth/callback' });
    (googleOAuthCredentials as jest.Mock).mockResolvedValue(null);
    await expect(googleDriveAccounts.oauthSetup()).resolves.toMatchObject({ configured: false });
  });
});

describe('connectUrl', () => {
  it('asks Google for the Drive scope under the Drive flow’s own state, with the address to pre-fill', async () => {
    (buildConsentUrl as jest.Mock).mockResolvedValue('https://accounts.google.com/consent');
    await expect(googleDriveAccounts.connectUrl(USER, ' admin@duncit.test ')).resolves.toBe('https://accounts.google.com/consent');
    expect(buildConsentUrl).toHaveBeenCalledWith(USER, 'admin@duncit.test', { scopes: GOOGLE_DRIVE_SCOPES, purpose: GOOGLE_DRIVE_PURPOSE });
    expect(GOOGLE_DRIVE_SCOPES).toContain(DRIVE);
  });

  it('pre-fills nothing when no address is given', async () => {
    await googleDriveAccounts.connectUrl(USER, null);
    expect(buildConsentUrl).toHaveBeenCalledWith(USER, undefined, expect.anything());
  });

  it('refuses while no OAuth client is set up', async () => {
    (googleOAuthCredentials as jest.Mock).mockResolvedValue(null);
    await expect(googleDriveAccounts.connectUrl(USER)).rejects.toMatchObject({ extensions: { code: 'FAILED_PRECONDITION' } });
    expect(buildConsentUrl).not.toHaveBeenCalled();
  });
});

describe('completeConnect', () => {
  it('keeps the sealed refresh token and makes the first account the default', async () => {
    await expect(googleDriveAccounts.completeConnect('code', 'state')).resolves.toBe('admin@duncit.test');
    expect(verifyOAuthState).toHaveBeenCalledWith('state', GOOGLE_DRIVE_PURPOSE);
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      { email: 'admin@duncit.test' },
      {
        $set: expect.objectContaining({ google_sub: 'sub-1', refresh_token: 'sealed:rt', scopes: ['openid', DRIVE], last_error: '', last_error_at: null }),
        $setOnInsert: { is_default: true },
      },
      { upsert: true, new: true }
    );
    expect(sealToken).toHaveBeenCalledWith('rt');
    expect(resetDriveCredential).toHaveBeenCalled();
  });

  it('does not take the default from another account, and a reconnect keeps its own', async () => {
    model.exists.mockResolvedValue({ _id: 'other' });
    await googleDriveAccounts.completeConnect('code', 'state');
    expect(model.exists).toHaveBeenCalledWith({ is_default: true, email: { $ne: 'admin@duncit.test' } });
    expect(model.findOneAndUpdate.mock.calls[0][1].$setOnInsert).toEqual({ is_default: false });
  });

  it.each([
    ['a state from another flow or an expired one', () => (verifyOAuthState as jest.Mock).mockReturnValue(null), 'This Google sign-in expired'],
    ['Drive access not granted', () => (exchangeCode as jest.Mock).mockResolvedValue({ access_token: 'a', refresh_token: 'r', scope: 'openid', expires_in: 1 }), 'Google Drive access was not granted'],
    ['no refresh token', () => (exchangeCode as jest.Mock).mockResolvedValue({ access_token: 'a', scope: DRIVE, expires_in: 1 }), 'did not return a refresh token'],
    ['no address', () => (readIdToken as jest.Mock).mockReturnValue({ email: '', sub: '' }), 'did not say which account'],
  ])('refuses %s and keeps nothing', async (_case, arrange, message) => {
    arrange();
    await expect(googleDriveAccounts.completeConnect('code', 'state')).rejects.toThrow(message);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
  });
});

describe('callbackRedirect', () => {
  const query = { code: 'code', state: 'state', denied: '' };

  it('lands on the Accounts tab of the Drive page with the connected address', async () => {
    const url = new URL(await googleDriveAccounts.callbackRedirect(query));
    expect(url.origin + url.pathname).toBe('https://marketing.test/studio/google-drive');
    expect(url.searchParams.get('selectedtab')).toBe('accounts');
    expect(url.searchParams.get('connected')).toBe('admin@duncit.test');
  });

  it('says the person cancelled, or that Google sent no code', async () => {
    expect(new URL(await googleDriveAccounts.callbackRedirect({ ...query, denied: 'access_denied' })).searchParams.get('error')).toBe('access_denied');
    expect(new URL(await googleDriveAccounts.callbackRedirect({ ...query, code: '' })).searchParams.get('error')).toBe('missing_code');
    expect(exchangeCode).not.toHaveBeenCalled();
  });

  it('carries the reason when the connection fails, and logs it', async () => {
    (verifyOAuthState as jest.Mock).mockReturnValue(null);
    const url = new URL(await googleDriveAccounts.callbackRedirect(query));
    expect(url.searchParams.get('error')).toContain('This Google sign-in expired');
    expect(logs.server.error).toHaveBeenCalledWith('google-drive', 'account-connect', expect.anything());
  });

  it('carries a reason that is not an Error, cut to 700 characters', async () => {
    (exchangeCode as jest.Mock).mockRejectedValue('x'.repeat(900));
    const url = new URL(await googleDriveAccounts.callbackRedirect(query));
    expect(url.searchParams.get('error')).toHaveLength(700);
  });
});

describe('setDefault', () => {
  beforeEach(() => model.find.mockReturnValue({ sort: jest.fn().mockReturnValue(lean([])) }));

  it('makes one account the default and no other', async () => {
    model.findById.mockReturnValue(lean(doc()));
    await googleDriveAccounts.setDefault(ID, USER);
    expect(model.updateMany).toHaveBeenCalledWith({ is_default: true }, { $set: { is_default: false } });
    expect(model.updateOne).toHaveBeenCalledWith({ _id: ID }, { $set: { is_default: true } });
    expect(resetDriveCredential).toHaveBeenCalled();
  });

  it('goes back to the service account with SERVICE_ACCOUNT', async () => {
    await googleDriveAccounts.setDefault(SERVICE_ACCOUNT, USER);
    expect(model.updateMany).toHaveBeenCalled();
    expect(model.updateOne).not.toHaveBeenCalled();
  });

  it('refuses an account that is not connected, changing nothing', async () => {
    model.findById.mockReturnValue(lean(null));
    await expect(googleDriveAccounts.setDefault(ID, USER)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(googleDriveAccounts.setDefault('not-an-id', USER)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    expect(model.updateMany).not.toHaveBeenCalled();
  });
});

describe('disconnect', () => {
  const withToken = (value: unknown) => ({ select: jest.fn().mockReturnValue(lean(value)) });

  it('removes the account, forgets the identity and withdraws the grant at Google', async () => {
    model.findById.mockReturnValue(withToken({ ...doc(), refresh_token: 'sealed-rt' }));
    (revokeGoogleToken as jest.Mock).mockResolvedValue(null);
    await expect(googleDriveAccounts.disconnect(ID, USER)).resolves.toBe(true);
    expect(model.deleteOne).toHaveBeenCalledWith({ _id: ID });
    expect(resetDriveCredential).toHaveBeenCalled();
    expect(openToken).toHaveBeenCalledWith('sealed-rt');
    expect(revokeGoogleToken).toHaveBeenCalledWith('open:sealed-rt');
    expect(logs.server.warn).not.toHaveBeenCalled();
  });

  it('still removes the account when Google cannot be told, and logs why', async () => {
    model.findById.mockReturnValue(withToken({ ...doc(), refresh_token: 'rt' }));
    (revokeGoogleToken as jest.Mock).mockResolvedValue('offline');
    await expect(googleDriveAccounts.disconnect(ID, USER)).resolves.toBe(true);
    expect(logs.server.warn).toHaveBeenCalledWith('google-drive', 'account-revoke', { msg: 'offline', account_id: ID });
  });

  it('answers NOT_FOUND for an unknown or malformed id', async () => {
    await expect(googleDriveAccounts.disconnect('nope', USER)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    model.findById.mockReturnValue(withToken(null));
    await expect(googleDriveAccounts.disconnect(ID, USER)).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    expect(model.deleteOne).not.toHaveBeenCalled();
  });
});
