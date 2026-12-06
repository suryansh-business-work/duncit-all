import { GraphQLError } from 'graphql';
import { Types, isValidObjectId } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import {
  buildConsentUrl,
  exchangeCode,
  googleOAuthCredentials,
  gmailRedirectUri,
  readIdToken,
  revokeGoogleToken,
  trimTrailingSlash,
  verifyOAuthState,
} from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { resetDriveCredential } from './googleDrive.credential';
import { DRIVE_MANAGE_SCOPE } from './googleDrive.client';
import { GoogleDriveAccountModel, type IGoogleDriveAccount } from './googleDriveAccount.model';

/**
 * "Connect with Google" for the Drive manager. The person signs in with the
 * Google account whose Drive Duncit should work in (a Google Workspace user
 * such as the marketing team's), and Drive is then reached AS that account.
 *
 * The OAuth client is the Tech portal's (Google OAuth entry) and the callback
 * is the one Mail Automation registered (/gmail/oauth/callback): the signed
 * state names which flow a callback belongs to, so no second redirect URI is
 * needed — only the Drive scope on the same client's consent screen.
 */

export const GOOGLE_DRIVE_PURPOSE = 'google_drive_connect';
export const GOOGLE_DRIVE_SCOPES = ['openid', 'https://www.googleapis.com/auth/userinfo.email', DRIVE_MANAGE_SCOPE];
/** The value of `account` that means "the service account in Tech › Environment". */
export const SERVICE_ACCOUNT = 'SERVICE_ACCOUNT';
/** Where the Drive page lives in the Marketing console. */
export const DRIVE_PAGE_PATH = '/studio/google-drive';

const notFound = () => new GraphQLError('That Google Drive account is not connected.', { extensions: { code: 'NOT_FOUND' } });

export interface GoogleDriveAccountPub {
  id: string;
  email: string;
  is_default: boolean;
  scopes: string[];
  /** Why Google last refused to refresh access; '' while it works. */
  last_error: string;
  last_error_at: string;
  connected_at: string;
  updated_at: string;
}

export const pubAccount = (doc: Omit<IGoogleDriveAccount, 'refresh_token'>): GoogleDriveAccountPub => ({
  id: String(doc._id),
  email: doc.email,
  is_default: doc.is_default,
  scopes: doc.scopes ?? [],
  last_error: doc.last_error ?? '',
  last_error_at: doc.last_error_at ? doc.last_error_at.toISOString() : '',
  connected_at: doc.created_at.toISOString(),
  updated_at: doc.updated_at.toISOString(),
});

function findAccount(id: string) {
  if (!isValidObjectId(id)) throw notFound();
  return GoogleDriveAccountModel.findById(id).lean<IGoogleDriveAccount>();
}

export const googleDriveAccounts = {
  async list(): Promise<GoogleDriveAccountPub[]> {
    const docs = await GoogleDriveAccountModel.find().sort({ is_default: -1, email: 1 }).lean<IGoogleDriveAccount[]>();
    return docs.map(pubAccount);
  },

  /** Whether "Connect with Google" can work at all, and the redirect URI the OAuth client must list. */
  async oauthSetup(): Promise<{ configured: boolean; redirect_uri: string }> {
    const [creds, redirect_uri] = await Promise.all([googleOAuthCredentials(), gmailRedirectUri()]);
    return { configured: creds !== null, redirect_uri };
  },

  /** Google's consent screen. login_hint pre-fills the address, e.g. for a reconnect. */
  async connectUrl(userId: string, loginHint?: string | null): Promise<string> {
    if (!(await googleOAuthCredentials())) {
      throw new GraphQLError('Google OAuth is not set up. Add a Client ID and Client Secret in Tech › Environment › Google OAuth.', {
        extensions: { code: 'FAILED_PRECONDITION' },
      });
    }
    return buildConsentUrl(userId, loginHint?.trim() || undefined, { scopes: GOOGLE_DRIVE_SCOPES, purpose: GOOGLE_DRIVE_PURPOSE });
  },

  /**
   * Finish the round trip: keep the account's refresh token (sealed). The first
   * account connected becomes the default; a reconnect keeps whatever it was.
   */
  async completeConnect(code: string, state: string): Promise<string> {
    const userId = verifyOAuthState(state, GOOGLE_DRIVE_PURPOSE);
    if (!userId) throw new Error('This Google sign-in expired or was not started from the Google Drive page. Try Connect with Google again.');
    const tokens = await exchangeCode(code);
    const scopes = tokens.scope.split(' ').filter(Boolean);
    if (!scopes.includes(DRIVE_MANAGE_SCOPE)) {
      throw new Error('Google Drive access was not granted. Connect again and tick "See, edit, create and delete all of your Google Drive files".');
    }
    if (!tokens.refresh_token) {
      throw new Error('Google did not return a refresh token. Remove Duncit from the Google account’s third-party access, then connect again.');
    }
    const { email, sub } = readIdToken(tokens.id_token);
    if (!email) throw new Error('Google did not say which account this is. Try again.');
    const hasDefault = await GoogleDriveAccountModel.exists({ is_default: true, email: { $ne: email } });
    const account = await GoogleDriveAccountModel.findOneAndUpdate(
      { email },
      {
        $set: { google_sub: sub, refresh_token: sealToken(tokens.refresh_token), scopes, connected_by: new Types.ObjectId(userId), last_error: '', last_error_at: null },
        $setOnInsert: { is_default: !hasDefault },
      },
      { upsert: true, new: true }
    ).lean<IGoogleDriveAccount>();
    resetDriveCredential();
    logs.server.info('google-drive', 'account-connect', { account_id: String(account._id), is_default: account.is_default, by: userId });
    return email;
  },

  /** Where the OAuth callback sends the browser: Marketing › Google Drive › Accounts, with the outcome in the query. */
  async callbackRedirect(query: { code: string; state: string; denied: string }): Promise<string> {
    const destination = new URL(`${trimTrailingSlash((await getUrlConfigs()).marketingUrl)}${DRIVE_PAGE_PATH}`);
    destination.searchParams.set('selectedtab', 'accounts');
    if (query.denied || !query.code) {
      destination.searchParams.set('error', query.denied || 'missing_code');
      return destination.toString();
    }
    try {
      destination.searchParams.set('connected', await this.completeConnect(query.code, query.state));
    } catch (error) {
      logs.server.error('google-drive', 'account-connect', { error, msg: 'could not complete the Google Drive connection' });
      destination.searchParams.set('error', (error instanceof Error ? error.message : String(error)).slice(0, 700));
    }
    return destination.toString();
  },

  /**
   * The identity every Drive call signs in as from now on: a connected account
   * (its id), or SERVICE_ACCOUNT for the Tech portal's service account.
   */
  async setDefault(account: string, actorId: string): Promise<GoogleDriveAccountPub[]> {
    const wanted = account.trim();
    if (wanted !== SERVICE_ACCOUNT && !(await findAccount(wanted))) throw notFound();
    await GoogleDriveAccountModel.updateMany({ is_default: true }, { $set: { is_default: false } });
    if (wanted !== SERVICE_ACCOUNT) await GoogleDriveAccountModel.updateOne({ _id: wanted }, { $set: { is_default: true } });
    resetDriveCredential();
    logs.server.info('google-drive', 'account-default', { account: wanted, by: actorId });
    return this.list();
  },

  /**
   * Remove an account and withdraw its grant at Google. When it was the
   * default, Drive goes back to the service account — never quietly to another
   * person's account.
   */
  async disconnect(id: string, actorId: string): Promise<boolean> {
    if (!isValidObjectId(id)) throw notFound();
    const doc = await GoogleDriveAccountModel.findById(id).select('+refresh_token').lean<IGoogleDriveAccount>();
    if (!doc) throw notFound();
    await GoogleDriveAccountModel.deleteOne({ _id: doc._id });
    resetDriveCredential();
    const failed = await revokeGoogleToken(openToken(doc.refresh_token));
    if (failed) logs.server.warn('google-drive', 'account-revoke', { msg: failed, account_id: id });
    logs.server.info('google-drive', 'account-disconnect', { account_id: id, was_default: doc.is_default, by: actorId });
    return true;
  },
};
