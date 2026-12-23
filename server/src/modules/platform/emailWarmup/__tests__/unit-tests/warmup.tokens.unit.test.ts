/**
 * Access tokens for pool mailboxes: cached until a minute before expiry, and a
 * refused refresh marks the mailbox ERROR (with the reason) before rethrowing.
 */
import { openToken } from '@modules/crm/marketing/social/social.tokens';
import { refreshAccessToken } from '@modules/platform/mailAutomation/gmail.oauth';
import { WarmupMailboxModel } from '../../warmup.model';
import { accessTokenFor, forgetAccessToken } from '../../warmup.tokens';

jest.mock('@modules/crm/marketing/social/social.tokens', () => ({ openToken: jest.fn((sealed: string) => `open:${sealed}`) }));
jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({ refreshAccessToken: jest.fn() }));
jest.mock('../../warmup.model', () => ({ WarmupMailboxModel: { findById: jest.fn(), updateOne: jest.fn() } }));

const refresh = refreshAccessToken as jest.Mock;
const findById = WarmupMailboxModel.findById as jest.Mock;
const updateOne = WarmupMailboxModel.updateOne as jest.Mock;

const returnsDoc = (doc: unknown) => {
  const lean = jest.fn().mockResolvedValue(doc);
  const select = jest.fn(() => ({ lean }));
  findById.mockReturnValue({ select });
  return select;
};

const NOW = 1_700_000_000_000;

beforeEach(() => {
  jest.clearAllMocks();
  forgetAccessToken();
});

describe('accessTokenFor', () => {
  it('refreshes with the opened refresh token and reads the hidden field', async () => {
    const select = returnsDoc({ _id: 'm1', refresh_token: 'sealed' });
    refresh.mockResolvedValue({ access_token: 'tok-1', expires_in: 3600 });

    await expect(accessTokenFor('m1', NOW)).resolves.toBe('tok-1');
    expect(select).toHaveBeenCalledWith('+refresh_token');
    expect(openToken).toHaveBeenCalledWith('sealed');
    expect(refresh).toHaveBeenCalledWith('open:sealed');
  });

  it('serves the cached token until a minute before it expires, then refreshes again', async () => {
    returnsDoc({ _id: 'm1', refresh_token: 'sealed' });
    refresh.mockResolvedValueOnce({ access_token: 'tok-1', expires_in: 3600 }).mockResolvedValueOnce({ access_token: 'tok-2', expires_in: 3600 });

    await accessTokenFor('m1', NOW);
    await expect(accessTokenFor('m1', NOW + 3600_000 - 60_001)).resolves.toBe('tok-1');
    expect(refresh).toHaveBeenCalledTimes(1);
    await expect(accessTokenFor('m1', NOW + 3600_000 - 60_000)).resolves.toBe('tok-2');
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('forgets one mailbox only when given its id', async () => {
    returnsDoc({ _id: 'x', refresh_token: 'sealed' });
    refresh.mockResolvedValue({ access_token: 'tok', expires_in: 3600 });
    await accessTokenFor('m1', NOW);
    await accessTokenFor('m2', NOW);
    forgetAccessToken('m1');
    await accessTokenFor('m1', NOW);
    await accessTokenFor('m2', NOW);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it('refuses a mailbox that is missing or has no Google connection', async () => {
    returnsDoc(null);
    await expect(accessTokenFor('gone', NOW)).rejects.toThrow('This mailbox has no Google connection. Connect it with Google again.');
    returnsDoc({ _id: 'm1' });
    await expect(accessTokenFor('m1', NOW)).rejects.toThrow('no Google connection');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('marks the mailbox ERROR with the reason when Google refuses, and rethrows', async () => {
    returnsDoc({ _id: 'm1', refresh_token: 'sealed' });
    const refused = new Error(`invalid_grant ${'x'.repeat(600)}`);
    refresh.mockRejectedValue(refused);

    await expect(accessTokenFor('m1', NOW)).rejects.toBe(refused);
    const [filter, update] = updateOne.mock.calls[0];
    expect(filter).toEqual({ _id: 'm1' });
    expect(update.$set.status).toBe('ERROR');
    expect(update.$set.last_error).toHaveLength(500);
    expect(update.$set.last_error.startsWith('invalid_grant')).toBe(true);
    expect(update.$set.last_error_at).toEqual(new Date(NOW));
  });

  it('records a non-Error refusal as text', async () => {
    returnsDoc({ _id: 'm1', refresh_token: 'sealed' });
    refresh.mockRejectedValue('network down');
    await expect(accessTokenFor('m1', NOW)).rejects.toBe('network down');
    expect(updateOne.mock.calls[0][1].$set.last_error).toBe('network down');
  });

  it('uses the current time by default', async () => {
    returnsDoc({ _id: 'm1', refresh_token: 'sealed' });
    refresh.mockResolvedValue({ access_token: 'tok', expires_in: 3600 });
    await expect(accessTokenFor('m1')).resolves.toBe('tok');
  });
});
