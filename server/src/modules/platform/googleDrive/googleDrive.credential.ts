import { GraphQLError } from 'graphql';
import { openToken } from '@modules/crm/marketing/social/social.tokens';
import { refreshAccessToken } from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { GoogleDriveAccountModel, type IGoogleDriveAccount } from './googleDriveAccount.model';

/**
 * Which Google identity Drive is reached as, and its access token.
 *
 * The default connected account (googleDriveAccount.model) wins; with none,
 * the caller falls back to the service account (reel.drive driveToken). Every
 * Drive call in the server goes through driveToken, so connecting an account
 * reaches the Drive manager, Reel Studio and the Media Library at once.
 *
 * Nothing here imports reel.drive: reel.drive imports this file.
 */

/** Google's tokens last an hour; ours are dropped a little before that. */
const TOKEN_TTL_MARGIN_MS = 5 * 60_000;
/** How long "which account is the default" is remembered: a media range request must not hit the database every time. */
const ACTIVE_TTL_MS = 30_000;
const ERROR_MAX = 500;

export type DriveIdentitySource = 'OAUTH' | 'SERVICE_ACCOUNT';

export interface ActiveDriveAccount {
  id: string;
  email: string;
  /** Changes whenever the account is reconnected, so a stale token is never reused. */
  version: number;
}

let active: { value: ActiveDriveAccount | null; expiresAt: number } | null = null;
const tokens = new Map<string, { version: number; token: string; expiresAt: number }>();

const configError = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFIG_ERROR' } });

/** Forget what was remembered — after a connect, a disconnect or a new default. */
export function resetDriveCredential(): void {
  active = null;
  tokens.clear();
}

/** The default connected account, or null when Drive signs in as the service account. */
export async function activeDriveAccount(): Promise<ActiveDriveAccount | null> {
  if (active && active.expiresAt > Date.now()) return active.value;
  const doc = await GoogleDriveAccountModel.findOne({ is_default: true }, { email: 1, updated_at: 1 }).lean<Pick<IGoogleDriveAccount, '_id' | 'email' | 'updated_at'>>();
  const value = doc ? { id: String(doc._id), email: doc.email, version: doc.updated_at.getTime() } : null;
  active = { value, expiresAt: Date.now() + ACTIVE_TTL_MS };
  return value;
}

async function recordError(id: string, message: string): Promise<void> {
  await GoogleDriveAccountModel.updateOne({ _id: id }, { $set: { last_error: message.slice(0, ERROR_MAX), last_error_at: new Date() } }, { timestamps: false }).catch((error: unknown) => {
    logs.server.warn('google-drive', 'record-error', { error, account_id: id });
  });
}

async function clearError(id: string): Promise<void> {
  await GoogleDriveAccountModel.updateOne({ _id: id, last_error: { $ne: '' } }, { $set: { last_error: '', last_error_at: null } }, { timestamps: false });
}

/**
 * An access token for a connected account, refreshed when it is about to run
 * out. A refresh Google refuses (the person revoked Duncit, changed password,
 * or an admin removed the app) is kept on the account and reported in words
 * that say how to fix it — never a silent fall back to another identity.
 */
export async function accountAccessToken(account: ActiveDriveAccount): Promise<string> {
  const held = tokens.get(account.id);
  if (held?.version === account.version && held.expiresAt > Date.now()) return held.token;
  const doc = await GoogleDriveAccountModel.findById(account.id).select('+refresh_token').lean<IGoogleDriveAccount>();
  if (!doc) {
    resetDriveCredential();
    throw configError(`The Google Drive account ${account.email} is no longer connected. Connect it again in Marketing › Google Drive › Accounts.`);
  }
  try {
    const fresh = await refreshAccessToken(openToken(doc.refresh_token));
    const lifetimeMs = Math.max(60_000, fresh.expires_in * 1000 - TOKEN_TTL_MARGIN_MS);
    tokens.set(account.id, { version: account.version, token: fresh.access_token, expiresAt: Date.now() + lifetimeMs });
    await clearError(account.id);
    return fresh.access_token;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await recordError(account.id, reason);
    logs.server.error('google-drive', 'token-refresh', { error, account_id: account.id });
    throw configError(`Google would not refresh access for ${account.email}: ${reason}. Reconnect the account in Marketing › Google Drive › Accounts.`);
  }
}

/** The default account's access token, or null when there is no default account. */
export async function activeAccessToken(): Promise<string | null> {
  const account = await activeDriveAccount();
  return account ? accountAccessToken(account) : null;
}
