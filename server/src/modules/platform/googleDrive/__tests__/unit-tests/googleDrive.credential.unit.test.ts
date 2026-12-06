/**
 * Which Google identity Drive is reached as: the default connected account,
 * remembered briefly so a stream of media range requests does not hit the
 * database each time; its token refreshed when it runs out; and a refresh
 * Google refuses kept on the account and reported, never hidden.
 */
import { openToken } from '@modules/crm/marketing/social/social.tokens';
import { refreshAccessToken } from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { accountAccessToken, activeAccessToken, activeDriveAccount, resetDriveCredential } from '../../googleDrive.credential';
import { GoogleDriveAccountModel } from '../../googleDriveAccount.model';

jest.mock('@modules/crm/marketing/social/social.tokens', () => ({ openToken: jest.fn((sealed: string) => `open:${sealed}`) }));
jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({ refreshAccessToken: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn(), warn: jest.fn() } } }));
jest.mock('../../googleDriveAccount.model', () => ({ GoogleDriveAccountModel: { findOne: jest.fn(), findById: jest.fn(), updateOne: jest.fn() } }));

const model = GoogleDriveAccountModel as unknown as { findOne: jest.Mock; findById: jest.Mock; updateOne: jest.Mock };
const refresh = refreshAccessToken as jest.Mock;
const UPDATED = new Date('2026-12-06T10:00:00.000Z');
const ACCOUNT = { id: 'a1', email: 'admin@duncit.test', version: UPDATED.getTime() };

const lean = (value: unknown) => ({ lean: jest.fn().mockResolvedValue(value) });
const withToken = (value: unknown) => ({ select: jest.fn().mockReturnValue(lean(value)) });

beforeEach(() => {
  jest.clearAllMocks();
  resetDriveCredential();
  model.updateOne.mockResolvedValue({});
  jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
});

afterEach(() => jest.restoreAllMocks());

describe('activeDriveAccount', () => {
  it('is the default account, with a version that changes on every reconnect', async () => {
    model.findOne.mockReturnValue(lean({ _id: 'a1', email: 'admin@duncit.test', updated_at: UPDATED }));
    await expect(activeDriveAccount()).resolves.toEqual(ACCOUNT);
    expect(model.findOne).toHaveBeenCalledWith({ is_default: true }, { email: 1, updated_at: 1 });
  });

  it('is null when no account is the default, so Drive uses the service account', async () => {
    model.findOne.mockReturnValue(lean(null));
    await expect(activeDriveAccount()).resolves.toBeNull();
  });

  it('is remembered for 30 seconds, then read again', async () => {
    model.findOne.mockReturnValue(lean(null));
    await activeDriveAccount();
    await activeDriveAccount();
    expect(model.findOne).toHaveBeenCalledTimes(1);
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000 + 30_001);
    await activeDriveAccount();
    expect(model.findOne).toHaveBeenCalledTimes(2);
  });

  it('is read again at once after a reset (a connect, a disconnect or a new default)', async () => {
    model.findOne.mockReturnValue(lean(null));
    await activeDriveAccount();
    resetDriveCredential();
    await activeDriveAccount();
    expect(model.findOne).toHaveBeenCalledTimes(2);
  });
});

describe('accountAccessToken', () => {
  it('refreshes with the opened refresh token and reuses the result until shortly before it expires', async () => {
    model.findById.mockReturnValue(withToken({ _id: 'a1', refresh_token: 'sealed-rt' }));
    refresh.mockResolvedValue({ access_token: 'at-1', expires_in: 3600 });
    await expect(accountAccessToken(ACCOUNT)).resolves.toBe('at-1');
    await expect(accountAccessToken(ACCOUNT)).resolves.toBe('at-1');
    expect(openToken).toHaveBeenCalledWith('sealed-rt');
    expect(refresh).toHaveBeenCalledWith('open:sealed-rt');
    expect(refresh).toHaveBeenCalledTimes(1);
    // 55 minutes later (an hour minus the five-minute margin) a new one is fetched.
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000 + 55 * 60_000 + 1);
    refresh.mockResolvedValue({ access_token: 'at-2', expires_in: 3600 });
    await expect(accountAccessToken(ACCOUNT)).resolves.toBe('at-2');
  });

  it('never reuses a token minted before the account was reconnected', async () => {
    model.findById.mockReturnValue(withToken({ _id: 'a1', refresh_token: 'sealed-rt' }));
    refresh.mockResolvedValueOnce({ access_token: 'old', expires_in: 3600 }).mockResolvedValueOnce({ access_token: 'new', expires_in: 3600 });
    await accountAccessToken(ACCOUNT);
    await expect(accountAccessToken({ ...ACCOUNT, version: ACCOUNT.version + 1 })).resolves.toBe('new');
  });

  it('keeps a token at least a minute even when Google gives a very short one', async () => {
    model.findById.mockReturnValue(withToken({ _id: 'a1', refresh_token: 'rt' }));
    refresh.mockResolvedValue({ access_token: 'short', expires_in: 10 });
    await accountAccessToken(ACCOUNT);
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000 + 59_000);
    await accountAccessToken(ACCOUNT);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('clears an error recorded earlier once a refresh works', async () => {
    model.findById.mockReturnValue(withToken({ _id: 'a1', refresh_token: 'rt' }));
    refresh.mockResolvedValue({ access_token: 'at', expires_in: 3600 });
    await accountAccessToken(ACCOUNT);
    expect(model.updateOne).toHaveBeenCalledWith({ _id: 'a1', last_error: { $ne: '' } }, { $set: { last_error: '', last_error_at: null } }, { timestamps: false });
  });

  it('keeps Google’s refusal on the account and says to reconnect', async () => {
    model.findById.mockReturnValue(withToken({ _id: 'a1', refresh_token: 'rt' }));
    refresh.mockRejectedValue(new Error('Google token request failed: Token has been expired or revoked.'));
    await expect(accountAccessToken(ACCOUNT)).rejects.toMatchObject({
      message: 'Google would not refresh access for admin@duncit.test: Google token request failed: Token has been expired or revoked.. Reconnect the account in Marketing › Google Drive › Accounts.',
      extensions: { code: 'CONFIG_ERROR' },
    });
    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: 'a1' },
      { $set: { last_error: 'Google token request failed: Token has been expired or revoked.', last_error_at: expect.any(Date) } },
      { timestamps: false }
    );
    expect(logs.server.error).toHaveBeenCalledWith('google-drive', 'token-refresh', expect.objectContaining({ account_id: 'a1' }));
  });

  it('still reports the refusal when the error cannot be written down', async () => {
    model.findById.mockReturnValue(withToken({ _id: 'a1', refresh_token: 'rt' }));
    refresh.mockRejectedValue('offline');
    model.updateOne.mockRejectedValue(new Error('db down'));
    await expect(accountAccessToken(ACCOUNT)).rejects.toThrow('Google would not refresh access for admin@duncit.test: offline.');
    expect(logs.server.warn).toHaveBeenCalledWith('google-drive', 'record-error', expect.objectContaining({ account_id: 'a1' }));
  });

  it('says the account is gone when it was removed meanwhile, and forgets it', async () => {
    model.findById.mockReturnValue(withToken(null));
    model.findOne.mockReturnValue(lean(null));
    await expect(accountAccessToken(ACCOUNT)).rejects.toThrow('The Google Drive account admin@duncit.test is no longer connected.');
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('activeAccessToken', () => {
  it('is null with no default account', async () => {
    model.findOne.mockReturnValue(lean(null));
    await expect(activeAccessToken()).resolves.toBeNull();
  });

  it('is the default account’s token', async () => {
    model.findOne.mockReturnValue(lean({ _id: 'a1', email: 'admin@duncit.test', updated_at: UPDATED }));
    model.findById.mockReturnValue(withToken({ _id: 'a1', refresh_token: 'rt' }));
    refresh.mockResolvedValue({ access_token: 'person', expires_in: 3600 });
    await expect(activeAccessToken()).resolves.toBe('person');
  });
});
