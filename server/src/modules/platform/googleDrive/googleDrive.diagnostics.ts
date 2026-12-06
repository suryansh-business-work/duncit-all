import { driveAccountEmail, driveIdentity, driveToken, type DriveIdentity } from '@modules/ai/reel/reel.drive';
import { googleDriveAccounts, type GoogleDriveAccountPub } from './googleDrive.accounts';
import { DRIVE_MANAGE_SCOPE, driveRequest } from './googleDrive.client';
import { about } from './googleDrive.insights';

/**
 * Why Drive works or does not, one check at a time, each with what to do about
 * it. Read only: nothing is changed, and a failing check never stops the
 * report — the checks that cannot run after it say SKIPPED instead.
 */

export type CheckStatus = 'PASS' | 'WARN' | 'FAIL' | 'SKIPPED';

export interface DriveCheck {
  key: string;
  status: CheckStatus;
  detail: string;
  /** What to do; '' when nothing is needed. */
  fix: string;
}

const pass = (key: string, detail: string): DriveCheck => ({ key, status: 'PASS', detail, fix: '' });
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function oauthCheck(configured: boolean, redirectUri: string, usingOAuth: boolean): DriveCheck {
  if (configured) return pass('oauth_client', `Google OAuth is set up. Its redirect URI must list ${redirectUri}.`);
  return {
    key: 'oauth_client',
    status: usingOAuth ? 'FAIL' : 'WARN',
    detail: 'No Google OAuth client, so no Google account can be connected.',
    fix: `Add a Client ID and Client Secret in Tech › Environment › Google OAuth, enable the Google Drive API in that Google Cloud project, add the Drive scope to its consent screen and list ${redirectUri} as a redirect URI.`,
  };
}

function serviceAccountCheck(saEmail: string, usingOAuth: boolean): DriveCheck {
  if (saEmail) return pass('service_account', `Service account ${saEmail} is set up${usingOAuth ? ' (not in use while a Google account is the default)' : ''}.`);
  if (usingOAuth) return pass('service_account', 'No service account; not needed while a Google account is the default.');
  return { key: 'service_account', status: 'WARN', detail: 'No Google Drive service account in Tech › Environment.', fix: 'Connect a Google account, or add a service account key in Tech › Environment › Google Drive.' };
}

function accountsCheck(accounts: GoogleDriveAccountPub[]): DriveCheck {
  const failing = accounts.filter((account) => account.last_error);
  if (failing.length === 0) return pass('accounts', accounts.length === 0 ? 'No Google account connected.' : `${accounts.length} Google account(s) connected and working.`);
  return {
    key: 'accounts',
    status: failing.some((account) => account.is_default) ? 'FAIL' : 'WARN',
    detail: failing.map((account) => `${account.email}: ${account.last_error}`).join(' · '),
    fix: 'Reconnect each account named here (Accounts › Reconnect).',
  };
}

function scopeCheck(active: GoogleDriveAccountPub): DriveCheck {
  if (active.scopes.includes(DRIVE_MANAGE_SCOPE)) return pass('scope', `${active.email} granted full Google Drive access.`);
  return { key: 'scope', status: 'FAIL', detail: `${active.email} did not grant full Google Drive access.`, fix: 'Reconnect it and allow "See, edit, create and delete all of your Google Drive files".' };
}

function identityChecks(identity: DriveIdentity): DriveCheck[] {
  if (!identity.email) return [{ key: 'identity', status: 'FAIL', detail: 'Drive is not set up.', fix: 'Connect a Google Workspace account in Accounts, or add a service account in Tech › Environment.' }];
  if (identity.source === 'OAUTH') return [pass('identity', `Drive is reached as ${identity.email}: everything that account can open is available.`)];
  return [
    pass('identity', `Drive is reached as the service account ${identity.email}: only what is shared with it is available.`),
    {
      key: 'reach',
      status: 'WARN',
      detail: 'A service account cannot see anyone’s My Drive or Shared with me, only files and folders shared with its own address.',
      fix: 'To reach a whole Google Workspace Drive, connect that account in Accounts and make it the default.',
    },
  ];
}

async function setupChecks(): Promise<{ checks: DriveCheck[]; source: string; email: string }> {
  const [setup, saEmail, identity, accounts] = await Promise.all([googleDriveAccounts.oauthSetup(), driveAccountEmail(), driveIdentity(), googleDriveAccounts.list()]);
  const usingOAuth = identity.source === 'OAUTH';
  const active = accounts.find((account) => account.is_default);
  const checks = [oauthCheck(setup.configured, setup.redirect_uri, usingOAuth), serviceAccountCheck(saEmail, usingOAuth), accountsCheck(accounts)];
  if (usingOAuth && active) checks.push(scopeCheck(active));
  checks.push(...identityChecks(identity));
  return { checks, source: identity.source, email: identity.email };
}

async function liveCheck(key: string, run: () => Promise<string>, fix: string): Promise<DriveCheck> {
  try {
    return pass(key, await run());
  } catch (error) {
    return { key, status: 'FAIL', detail: reasonOf(error), fix };
  }
}

const skipped = (key: string): DriveCheck => ({ key, status: 'SKIPPED', detail: 'Not run: an earlier check failed.', fix: '' });

export async function diagnostics() {
  const setup = await setupChecks();
  const checks = [...setup.checks];
  if (!setup.email) return { checked_at: new Date().toISOString(), source: setup.source, account_email: '', checks: [...checks, skipped('token'), skipped('drive_api'), skipped('listing')] };
  const token = await liveCheck('token', async () => {
    await driveToken(DRIVE_MANAGE_SCOPE);
    return 'Google issued an access token.';
  }, 'Reconnect the account, or replace the service account key in Tech › Environment.');
  checks.push(token);
  if (token.status !== 'PASS') return { checked_at: new Date().toISOString(), source: setup.source, account_email: setup.email, checks: [...checks, skipped('drive_api'), skipped('listing')] };
  checks.push(
    await liveCheck('drive_api', async () => {
      const me = await about();
      return `Google Drive answers as ${me.email || setup.email}.`;
    }, 'Enable the Google Drive API in the Google Cloud project of this OAuth client or service account.')
  );
  checks.push(
    await liveCheck('listing', async () => {
      const page = await driveRequest<{ files?: unknown[]; incompleteSearch?: boolean }>('/files', {
        query: { q: 'trashed = false', pageSize: '1', corpora: 'allDrives', includeItemsFromAllDrives: 'true', fields: 'files(id),incompleteSearch' },
        what: 'that search',
      });
      return (page.files ?? []).length > 0 ? 'Drive lists files.' : 'Drive answers, but this identity sees no files at all.';
    }, 'Share the folders with this identity, or connect the Google account that owns them.')
  );
  return { checked_at: new Date().toISOString(), source: setup.source, account_email: setup.email, checks };
}
