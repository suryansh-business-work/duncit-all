/**
 * In-app calling presence: what each agent's CRM web or app last said about
 * its Vobiz sign-in, as the Tech portal shows it. A report that is too old
 * reads as offline, and an error is trimmed before it is kept.
 */
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { find: jest.fn() } }));

import { UserModel } from '@modules/access/user/user.model';
import { PRESENCE_STALE_MS, VoipPresenceModel, isVoipPlatform, listVoipPresence, reportVoipPresence } from '../../vobiz/vobiz.presence';

const users = UserModel as unknown as { find: jest.Mock };
const NOW = new Date('2026-12-16T10:00:00Z');

afterEach(() => jest.restoreAllMocks());

describe('isVoipPlatform', () => {
  it('knows the three client platforms only', () => {
    expect(['WEB', 'ANDROID', 'IOS'].every(isVoipPlatform)).toBe(true);
    expect(isVoipPlatform('web')).toBe(false);
    expect(isVoipPlatform(3)).toBe(false);
  });
});

describe('reportVoipPresence', () => {
  it('keeps one row per agent and platform, with a trimmed, bounded error', async () => {
    const update = jest.spyOn(VoipPresenceModel, 'updateOne').mockResolvedValue({} as never);
    await expect(reportVoipPresence('u1', 'ANDROID', false, `  ${'x'.repeat(300)}  `)).resolves.toBe(true);
    const [filter, change, opts] = update.mock.calls[0] as unknown as [Record<string, unknown>, { $set: Record<string, unknown> }, Record<string, unknown>];
    expect(filter).toEqual({ user_id: 'u1', platform: 'ANDROID' });
    expect(change.$set).toMatchObject({ registered: false, error: 'x'.repeat(200) });
    expect(change.$set.last_seen_at).toBeInstanceOf(Date);
    expect(opts).toEqual({ upsert: true });
    await reportVoipPresence('u1', 'WEB', true);
    expect((update.mock.calls[1] as unknown as [unknown, { $set: Record<string, unknown> }])[1].$set).toMatchObject({ registered: true, error: '' });
  });
});

describe('listVoipPresence', () => {
  const rows = [
    { user_id: 'u1', platform: 'WEB', registered: true, error: '', last_seen_at: new Date(NOW.getTime() - 60_000) },
    { user_id: 'u2', platform: 'IOS', registered: true, error: '', last_seen_at: new Date(NOW.getTime() - PRESENCE_STALE_MS - 1) },
    { user_id: 'u3', platform: 'ANDROID', registered: false, error: 'Microphone blocked', last_seen_at: NOW },
  ];

  beforeEach(() => {
    jest.spyOn(VoipPresenceModel, 'find').mockReturnValue({ sort: () => ({ limit: () => ({ lean: async () => rows }) }) } as never);
    users.find.mockReturnValue({
      select: () => ({
        lean: async () => [
          { _id: 'u1', profile: { first_name: 'Asha', last_name: 'Rao' }, auth: { email: 'asha@duncit.test' } },
          { _id: 'u2', profile: { first_name: 'Ravi' } },
        ],
      }),
    });
  });

  it('names each agent, gives their SIP identity and reads a stale report as offline', async () => {
    const list = await listVoipPresence('MA9', NOW);
    expect(users.find).toHaveBeenCalledWith({ _id: { $in: ['u1', 'u2', 'u3'] } });
    expect(list).toEqual([
      { user_id: 'u1', name: 'Asha Rao', email: 'asha@duncit.test', identity: 'u1_MA9', platform: 'WEB', registered: true, error: null, last_seen_at: rows[0].last_seen_at.toISOString() },
      { user_id: 'u2', name: 'Ravi', email: '', identity: 'u2_MA9', platform: 'IOS', registered: false, error: null, last_seen_at: rows[1].last_seen_at.toISOString() },
      { user_id: 'u3', name: '', email: '', identity: 'u3_MA9', platform: 'ANDROID', registered: false, error: 'Microphone blocked', last_seen_at: NOW.toISOString() },
    ]);
  });

  it('leaves the identity empty while Vobiz is not configured', async () => {
    const list = await listVoipPresence('');
    expect(list.every((row) => row.identity === '')).toBe(true);
  });
});
