/**
 * Why Drive works or not: each check says what it found and what to do, a
 * failing check never stops the report, and the live checks after a failure
 * say SKIPPED instead of running.
 */
import { driveAccountEmail, driveIdentity, driveToken } from '@modules/ai/reel/reel.drive';
import { googleDriveAccounts } from '../../googleDrive.accounts';
import { DRIVE_MANAGE_SCOPE, driveRequest } from '../../googleDrive.client';
import { diagnostics } from '../../googleDrive.diagnostics';
import { about } from '../../googleDrive.insights';

jest.mock('@modules/ai/reel/reel.drive', () => ({ driveAccountEmail: jest.fn(), driveIdentity: jest.fn(), driveToken: jest.fn() }));
jest.mock('../../googleDrive.accounts', () => ({ googleDriveAccounts: { oauthSetup: jest.fn(), list: jest.fn() } }));
jest.mock('../../googleDrive.client', () => ({ DRIVE_MANAGE_SCOPE: 'https://www.googleapis.com/auth/drive', driveRequest: jest.fn() }));
jest.mock('../../googleDrive.insights', () => ({ about: jest.fn() }));

const REDIRECT = 'https://api.duncit.test/gmail/oauth/callback';
const account = (over: Record<string, unknown> = {}) => ({ id: 'a1', email: 'admin@duncit.test', is_default: true, scopes: [DRIVE_MANAGE_SCOPE], last_error: '', ...over });

function setUp({ oauth = true, sa = 'sa@proj.iam.test', source = 'OAUTH', email = 'admin@duncit.test', accounts = [account()] }: Record<string, unknown> = {}) {
  (googleDriveAccounts.oauthSetup as jest.Mock).mockResolvedValue({ configured: oauth, redirect_uri: REDIRECT });
  (googleDriveAccounts.list as jest.Mock).mockResolvedValue(accounts);
  (driveAccountEmail as jest.Mock).mockResolvedValue(sa);
  (driveIdentity as jest.Mock).mockResolvedValue({ source, email });
  (driveToken as jest.Mock).mockResolvedValue('tok');
  (about as jest.Mock).mockResolvedValue({ email: 'admin@duncit.test' });
  (driveRequest as jest.Mock).mockResolvedValue({ files: [{ id: 'x' }] });
}

const byKey = async () => Object.fromEntries((await diagnostics()).checks.map((check) => [check.key, check]));

beforeEach(() => jest.clearAllMocks());

describe('diagnostics', () => {
  it('passes every check for a connected Workspace account that lists files', async () => {
    setUp();
    const report = await diagnostics();
    expect(report).toMatchObject({ source: 'OAUTH', account_email: 'admin@duncit.test' });
    expect(report.checks.map((c) => [c.key, c.status])).toEqual([
      ['oauth_client', 'PASS'],
      ['service_account', 'PASS'],
      ['accounts', 'PASS'],
      ['scope', 'PASS'],
      ['identity', 'PASS'],
      ['token', 'PASS'],
      ['drive_api', 'PASS'],
      ['listing', 'PASS'],
    ]);
    expect(report.checks.every((c) => c.fix === '')).toBe(true);
    expect(report.checks[0].detail).toContain(REDIRECT);
    expect(report.checks[1].detail).toContain('not in use while a Google account is the default');
    expect(Number.isNaN(Date.parse(report.checked_at))).toBe(false);
    expect((driveToken as jest.Mock).mock.calls[0][0]).toBe(DRIVE_MANAGE_SCOPE);
  });

  it('warns that a service account sees only what is shared with it', async () => {
    setUp({ source: 'SERVICE_ACCOUNT', email: 'sa@proj.iam.test', accounts: [] });
    const checks = await byKey();
    expect(checks.reach).toMatchObject({ status: 'WARN', fix: expect.stringContaining('connect that account') });
    expect(checks.identity.detail).toContain('the service account sa@proj.iam.test');
    expect(checks.accounts.detail).toBe('No Google account connected.');
    expect(checks.scope).toBeUndefined();
  });

  it('fails the OAuth check while a Google account is in use, and only warns otherwise', async () => {
    setUp({ oauth: false });
    expect((await byKey()).oauth_client).toMatchObject({ status: 'FAIL', fix: expect.stringContaining(REDIRECT) });
    setUp({ oauth: false, source: 'SERVICE_ACCOUNT', email: 'sa@proj.iam.test', accounts: [] });
    expect((await byKey()).oauth_client.status).toBe('WARN');
  });

  it('needs no service account while a Google account is the default, and asks for one otherwise', async () => {
    setUp({ sa: '' });
    expect((await byKey()).service_account).toMatchObject({ status: 'PASS', detail: expect.stringContaining('not needed') });
    setUp({ sa: '', source: 'SERVICE_ACCOUNT', email: '', accounts: [] });
    expect((await byKey()).service_account.status).toBe('WARN');
  });

  it('names each account Google stopped refreshing: FAIL for the default, WARN for another', async () => {
    setUp({ accounts: [account({ last_error: 'invalid_grant' }), account({ id: 'a2', email: 'b@duncit.test', is_default: false, last_error: 'revoked' })] });
    expect((await byKey()).accounts).toMatchObject({ status: 'FAIL', detail: 'admin@duncit.test: invalid_grant · b@duncit.test: revoked' });
    setUp({ accounts: [account(), account({ id: 'a2', email: 'b@duncit.test', is_default: false, last_error: 'revoked' })] });
    expect((await byKey()).accounts.status).toBe('WARN');
  });

  it('fails the scope check when the account did not grant full Drive access', async () => {
    setUp({ accounts: [account({ scopes: ['openid'] })] });
    expect((await byKey()).scope).toMatchObject({ status: 'FAIL', fix: expect.stringContaining('Reconnect') });
  });

  it('skips the live checks when Drive is not set up at all', async () => {
    setUp({ oauth: false, sa: '', source: 'SERVICE_ACCOUNT', email: '', accounts: [] });
    const report = await diagnostics();
    expect(report.account_email).toBe('');
    expect(report.checks.find((c) => c.key === 'identity')?.status).toBe('FAIL');
    expect(report.checks.slice(-3).map((c) => [c.key, c.status])).toEqual([
      ['token', 'SKIPPED'],
      ['drive_api', 'SKIPPED'],
      ['listing', 'SKIPPED'],
    ]);
    expect(driveToken).not.toHaveBeenCalled();
  });

  it('reports a token Google would not issue in its words and skips the rest', async () => {
    setUp();
    (driveToken as jest.Mock).mockRejectedValue(new Error('invalid_grant'));
    const checks = await byKey();
    expect(checks.token).toMatchObject({ status: 'FAIL', detail: 'invalid_grant', fix: expect.stringContaining('Reconnect') });
    expect([checks.drive_api.status, checks.listing.status]).toEqual(['SKIPPED', 'SKIPPED']);
    expect(about).not.toHaveBeenCalled();
  });

  it('runs the listing even when the Drive API check fails, and says when nothing is visible', async () => {
    setUp();
    (about as jest.Mock).mockRejectedValue('API disabled');
    (driveRequest as jest.Mock).mockResolvedValue({});
    const checks = await byKey();
    expect(checks.drive_api).toMatchObject({ status: 'FAIL', detail: 'API disabled', fix: expect.stringContaining('Enable the Google Drive API') });
    expect(checks.listing).toMatchObject({ status: 'PASS', detail: 'Drive answers, but this identity sees no files at all.' });
  });

  it('falls back to the identity’s address when Drive does not say who it is, and reports a refused listing', async () => {
    setUp();
    (about as jest.Mock).mockResolvedValue({ email: '' });
    (driveRequest as jest.Mock).mockRejectedValue(new Error('HTTP 403'));
    const checks = await byKey();
    expect(checks.drive_api.detail).toBe('Google Drive answers as admin@duncit.test.');
    expect(checks.listing).toMatchObject({ status: 'FAIL', detail: 'HTTP 403' });
  });
});
