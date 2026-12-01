/**
 * The Followers list against a real database: kept once a person however they
 * were found, read from X, YouTube and Instagram's chats, added from a file,
 * who left, the logs, and what the list says of each person. The networks are
 * faked at their followers provider.
 */
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/followers', () => ({
  xFollowers: jest.fn(),
  youtubeSubscribers: jest.fn(),
  instagramFollow: jest.fn(),
}));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { instagramFollow, xFollowers, youtubeSubscribers } from '../../providers/followers';
import { SocialApiError } from '../../providers/http';
import { FOLLOWER_FILE_LIMITS } from '../../followers/follower.config';
import { importFollowers } from '../../followers/follower.import';
import { SocialFollowerModel, SocialFollowerReadModel } from '../../followers/follower.model';
import { openRead, readDueAccounts, startRead } from '../../followers/follower.read';
import { socialFollowerResolvers } from '../../followers/follower.resolver';
import { startSocialFollowersScheduler } from '../../followers/follower.scheduler';
import { FOLLOWER_SETTINGS_DEFAULTS, SocialFollowerSettingsModel, loadFollowerSettings, saveFollowerSettings } from '../../followers/follower.settings';
import { storeFollowers, storeNotFollowing } from '../../followers/follower.store';
import { followerAccounts, followerReadsTable, followersTable } from '../../followers/follower.table';
import type { FoundFollower } from '../../followers/follower.types';
import { SocialConversationModel } from '../../social.conversation.model';
import { socialCredentials } from '../../social.credentials';
import { SocialAccountModel } from '../../social.model';
import { resetSocialSettingsCache } from '../../social.settings';

jest.setTimeout(30_000);

const m = (fn: unknown) => fn as jest.Mock;
const CREDS = { clientId: 'app', clientSecret: 's', redirectUri: 'https://api/cb', version: 'v23.0', configId: '' };
const HOUR = 3_600_000;
const USER = { id: new Types.ObjectId().toHexString(), email: 'dee@duncit.com' };
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'X',
    platform: 'X',
    external_id: new Types.ObjectId().toHexString(),
    name: 'Duncit X',
    followers: 900,
    access_token: 'tok',
    scopes: ['dm.read', 'dm.write', 'follows.read'],
    ...over,
  });
const igAccount = (over: Record<string, unknown> = {}) =>
  account({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', name: 'Duncit IG', scopes: ['instagram_manage_messages'], meta: { login: 'FACEBOOK', page_id: 'page-1' }, ...over });

const person = (over: Partial<FoundFollower> = {}): FoundFollower => ({
  external_id: '',
  username: '',
  name: '',
  avatar_url: '',
  followers_count: null,
  verified: false,
  receives_dm: null,
  followed_at: null,
  ...over,
});
const chat = (accountId: unknown, externalId: string, over: Record<string, unknown> = {}) =>
  SocialConversationModel.create({ account_id: String(accountId), platform: 'INSTAGRAM', participant: { external_id: externalId }, last_inbound_at: new Date(Date.now() - HOUR), ...over });
const settings = (over: Record<string, unknown>) => SocialFollowerSettingsModel.updateOne({ key: 'default' }, { $set: over }, { upsert: true });
const listed = (accountId: unknown) => SocialFollowerModel.find({ account_id: String(accountId) }).sort({ _id: 1 }).lean();
const reads = () => SocialFollowerReadModel.find().sort({ _id: 1 }).lean();
const ref = (doc: { _id: unknown; platform: string }) => ({ id: String(doc._id), platform: doc.platform as 'X' });

beforeAll(() => Promise.all([SocialFollowerModel.init(), SocialFollowerReadModel.init(), SocialConversationModel.init(), SocialAccountModel.init()]), 60_000);
beforeEach(() => {
  resetSocialSettingsCache();
  for (const fn of [xFollowers, youtubeSubscribers, instagramFollow, socialCredentials]) m(fn).mockReset();
  m(socialCredentials).mockResolvedValue(CREDS);
});

describe('a follower kept', () => {
  it('is one row by id, whose empty answers never replace what is known', async () => {
    const x = await account();
    const first = new Date('2026-11-01T00:00:00Z');
    const again = new Date('2026-11-02T00:00:00Z');
    await expect(storeFollowers(ref(x), [person({ external_id: '1', username: 'Asha', name: 'Asha K', receives_dm: true, followers_count: 5 })], 'NETWORK', first)).resolves.toEqual({ added: 1, returned: 0 });
    await expect(storeFollowers(ref(x), [person({ external_id: '1', username: 'asha' })], 'NETWORK', again)).resolves.toEqual({ added: 0, returned: 0 });
    expect(await listed(x._id)).toEqual([
      expect.objectContaining({ external_id: '1', username: 'asha', username_key: 'asha', name: 'Asha K', receives_dm: true, followers_count: 5, state: 'FOLLOWING', sources: ['NETWORK'], first_seen_at: first, last_seen_at: again }),
    ]);
  });

  it('from a file is the same person once the network names them, with both sources', async () => {
    const x = await account();
    await storeFollowers(ref(x), [person({ username: 'asha', followed_at: new Date('2026-01-01T00:00:00Z') })], 'FILE', new Date());
    await expect(storeFollowers(ref(x), [person({ external_id: '1', username: 'Asha' })], 'NETWORK', new Date())).resolves.toEqual({ added: 0, returned: 0 });
    expect(await listed(x._id)).toEqual([expect.objectContaining({ external_id: '1', sources: ['FILE', 'NETWORK'], followed_at: new Date('2026-01-01T00:00:00Z') })]);
  });

  it('who took a name somebody on a file had is two rows become one, and “Do not message” is not lost', async () => {
    const x = await account();
    await storeFollowers(ref(x), [person({ external_id: '1', username: 'old.name' }), person({ username: 'new.name' })], 'FILE', new Date());
    await SocialFollowerModel.updateOne({ username_key: 'new.name' }, { $set: { do_not_message: true } });
    await storeFollowers(ref(x), [person({ external_id: '1', username: 'new.name' })], 'NETWORK', new Date());
    expect(await listed(x._id)).toEqual([expect.objectContaining({ external_id: '1', username_key: 'new.name', do_not_message: true })]);
  });

  it('whose username is somebody else’s now keeps their row without it, even when two swap', async () => {
    const x = await account();
    await storeFollowers(ref(x), [person({ external_id: '1', username: 'a' }), person({ external_id: '2', username: 'b' })], 'NETWORK', new Date());
    await storeFollowers(ref(x), [person({ external_id: '1', username: 'b' }), person({ external_id: '2', username: 'a' })], 'NETWORK', new Date());
    expect((await listed(x._id)).map((row) => [row.external_id, row.username_key])).toEqual([
      ['1', 'b'],
      ['2', 'a'],
    ]);
    await storeFollowers(ref(x), [person({ external_id: '3', username: 'b' })], 'NETWORK', new Date());
    expect((await listed(x._id)).map((row) => [row.external_id, row.username_key])).toEqual([
      ['1', ''],
      ['2', 'a'],
      ['3', 'b'],
    ]);
  });

  it('is one account’s own: the same person on another account is another row', async () => {
    const [a, b] = [await account(), await account()];
    await storeFollowers(ref(a), [person({ external_id: '1', username: 'asha' })], 'NETWORK', new Date());
    await storeFollowers(ref(b), [person({ external_id: '1', username: 'asha' })], 'NETWORK', new Date());
    expect(await SocialFollowerModel.countDocuments()).toBe(2);
  });

  it('who wrote and never followed is kept aside, and one who followed has left', async () => {
    const ig = await igAccount();
    const at = new Date();
    await expect(storeNotFollowing(ref(ig), person({ external_id: 'p1', username: 'asha' }), at)).resolves.toBe(false);
    await storeFollowers(ref(ig), [person({ external_id: 'p2' })], 'CHAT', new Date(at.getTime() - HOUR));
    await expect(storeNotFollowing(ref(ig), person({ external_id: 'p2' }), at)).resolves.toBe(true);
    await expect(storeNotFollowing(ref(ig), person({ external_id: 'p2' }), at)).resolves.toBe(false);
    expect((await listed(ig._id)).map((row) => [row.external_id, row.state, row.left_at])).toEqual([
      ['p1', 'NOT_FOLLOWING', null],
      ['p2', 'LEFT', at],
    ]);
    // Following now is new for one who never did, and a return for one who left.
    await expect(storeFollowers(ref(ig), [person({ external_id: 'p1' }), person({ external_id: 'p2' })], 'CHAT', new Date())).resolves.toEqual({ added: 1, returned: 1 });
  });
});

describe('reading X', () => {
  beforeEach(() => settings({ x_followers: true, x_read_limit: 200 }));

  it('stores the list up to the limit, marks who left of a whole one, and logs it under whoever asked', async () => {
    const x = await account();
    await storeFollowers(ref(x), [person({ external_id: 'gone', username: 'gone' })], 'FILE', new Date(Date.now() - HOUR));
    m(xFollowers).mockResolvedValue({ found: [person({ external_id: '1', username: 'asha' })], complete: true });
    const { done } = await startRead(String(x._id), USER);
    await done;
    expect(m(xFollowers).mock.calls[0][1]).toBe(200);
    expect((await listed(x._id)).map((row) => [row.external_id, row.state])).toEqual([
      ['gone', 'LEFT'],
      ['1', 'FOLLOWING'],
    ]);
    expect(await reads()).toEqual([expect.objectContaining({ source: 'NETWORK', status: 'DONE', found: 1, added: 1, left: 1, account_name: 'Duncit X', by_user_id: USER.id, finished_at: expect.any(Date) })]);
  });

  it('takes nobody to have left when the list was cut short', async () => {
    const x = await account();
    await storeFollowers(ref(x), [person({ external_id: 'kept' })], 'NETWORK', new Date(Date.now() - HOUR));
    m(xFollowers).mockResolvedValue({ found: [person({ external_id: '1' })], complete: false });
    await (await startRead(String(x._id), USER)).done;
    expect((await listed(x._id)).map((row) => row.state)).toEqual(['FOLLOWING', 'FOLLOWING']);
    expect(await reads()).toEqual([expect.objectContaining({ status: 'PARTIAL', left: 0 })]);
  });

  it('keeps X’s own words of a refusal, and a dead token marks the account for reconnecting', async () => {
    const x = await account();
    m(xFollowers).mockRejectedValueOnce(new SocialApiError('X', 403, 'Client Forbidden', false));
    await (await startRead(String(x._id), USER)).done;
    expect(await reads()).toEqual([expect.objectContaining({ status: 'FAILED', error: 'X: Client Forbidden' })]);
    expect((await SocialAccountModel.findById(x._id).lean())?.status).toBe('CONNECTED');
    m(xFollowers).mockRejectedValueOnce(new SocialApiError('X', 401, 'Unauthorized', true));
    await (await startRead(String(x._id), USER)).done;
    expect((await SocialAccountModel.findById(x._id).lean())?.status).toBe('EXPIRED');
  });

  it('says the app is not set up, and that an account disconnected meanwhile is gone', async () => {
    const x = await account();
    m(socialCredentials).mockResolvedValueOnce(null);
    await (await startRead(String(x._id), USER)).done;
    expect((await reads())[0].error).toContain('not set up yet');
    m(xFollowers).mockImplementationOnce(async () => {
      await SocialAccountModel.deleteOne({ _id: x._id });
      throw new Error('socket hang up');
    });
    await (await startRead(String(x._id), USER)).done;
    expect((await reads())[1].error).toBe('This account was disconnected.');
  });

  it('refuses while one of the account is running, and takes over one a crash left', async () => {
    const x = await account();
    await openRead({ account: x as never, source: 'NETWORK', user: null });
    await expect(startRead(String(x._id), USER)).rejects.toEqual(refusal('CONFLICT'));
    await SocialFollowerReadModel.updateOne({}, { $set: { started_at: new Date(Date.now() - HOUR) } });
    m(xFollowers).mockResolvedValue({ found: [], complete: true });
    await (await startRead(String(x._id), USER)).done;
    expect((await reads()).map((row) => [row.status, row.error])).toEqual([
      ['FAILED', 'The server stopped before this finished.'],
      ['DONE', ''],
    ]);
  });

  it.each([
    ['the setting is off', { x_followers: false }, {}, 'BAD_USER_INPUT'],
    ['the permission is missing', {}, { scopes: ['tweet.read'] }, 'NOT_CONFIGURED'],
    ['the token is dead', {}, { status: 'EXPIRED' }, 'NOT_CONFIGURED'],
    ['the network has no list', {}, { provider: 'FACEBOOK', platform: 'FACEBOOK' }, 'NOT_CONFIGURED'],
  ])('refuses when %s, with nothing logged', async (_why, set, over, code) => {
    await settings(set);
    const x = await account(over);
    await expect(startRead(String(x._id), USER)).rejects.toEqual(refusal(code));
    expect(await reads()).toEqual([]);
  });

  it('refuses an account that is none', async () => {
    await expect(startRead('nope', USER)).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(startRead(new Types.ObjectId().toHexString(), USER)).rejects.toEqual(refusal('NOT_FOUND'));
  });
});

describe('reading YouTube and Instagram', () => {
  it('lists YouTube’s public subscribers and never says who left', async () => {
    const channel = await account({ provider: 'YOUTUBE', platform: 'YOUTUBE', name: 'Duncit TV', scopes: [] });
    m(youtubeSubscribers).mockResolvedValue({ found: [person({ external_id: 'UCa', name: 'Asha' })], complete: false });
    await (await startRead(String(channel._id), USER)).done;
    expect(await reads()).toEqual([expect.objectContaining({ platform: 'YOUTUBE', status: 'PARTIAL', found: 1, added: 1 })]);
  });

  it('asks Instagram only about people who wrote, once in the hours set, and counts whom it will not answer about', async () => {
    const ig = await igAccount();
    await Promise.all([
      chat(ig._id, 'p1'),
      chat(ig._id, 'p2'),
      chat(ig._id, 'p3'),
      chat(ig._id, 'p4'),
      chat(ig._id, 'silent', { last_inbound_at: null }),
    ]);
    m(instagramFollow).mockImplementation(async (_handle: unknown, id: string) => {
      if (id === 'p3') throw new SocialApiError('Facebook', 400, 'User consent is required', false, { code: 230 });
      return { person: person({ external_id: id, username: id }), follows: { p1: true, p2: false, p4: null }[id] ?? null };
    });
    await (await startRead(String(ig._id), USER)).done;
    expect(m(instagramFollow).mock.calls.map((call) => call[1]).sort()).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(await reads()).toEqual([expect.objectContaining({ source: 'CHAT', status: 'DONE', found: 1, added: 1, left: 0, skipped: 2 })]);
    expect((await listed(ig._id)).map((row) => [row.external_id, row.state]).sort()).toEqual([
      ['p1', 'FOLLOWING'],
      ['p2', 'NOT_FOLLOWING'],
    ]);
    // Those it answered about are not asked again until the hours are over.
    m(instagramFollow).mockClear();
    await (await startRead(String(ig._id), USER)).done;
    expect(m(instagramFollow).mock.calls.map((call) => call[1]).sort()).toEqual(['p3', 'p4']);
  });

  it('stops at a dead token instead of asking about everybody else', async () => {
    const ig = await igAccount();
    await Promise.all([chat(ig._id, 'p1'), chat(ig._id, 'p2')]);
    m(instagramFollow).mockRejectedValue(new SocialApiError('Facebook', 401, 'expired', true, { code: 190 }));
    await (await startRead(String(ig._id), USER)).done;
    expect(instagramFollow).toHaveBeenCalledTimes(1);
    expect(await reads()).toEqual([expect.objectContaining({ status: 'FAILED', error: expect.stringContaining('expired') })]);
  });
});

describe('the scheduled readings', () => {
  it('read what can be read and was not for the hours set, under nobody’s name', async () => {
    await settings({ x_followers: true, read_every_hours: 6 });
    const [x] = [await account(), await account({ provider: 'FACEBOOK', platform: 'FACEBOOK' })];
    m(xFollowers).mockResolvedValue({ found: [], complete: true });
    await expect(readDueAccounts()).resolves.toBe(1);
    await expect(readDueAccounts()).resolves.toBe(0);
    await expect(readDueAccounts(new Date(Date.now() + 7 * HOUR))).resolves.toBe(1);
    expect((await reads()).map((row) => [row.account_id, row.by_name])).toEqual([
      [String(x._id), ''],
      [String(x._id), ''],
    ]);
  });

  it('are not put off by a file, and one that is already running is left to run', async () => {
    await settings({ x_followers: true });
    const x = await account();
    await importFollowers({ account_id: String(x._id), whole_list: false, rows: [{ username: 'asha' }] }, USER);
    m(xFollowers).mockResolvedValue({ found: [], complete: false });
    await expect(readDueAccounts()).resolves.toBe(1);
    await SocialFollowerReadModel.deleteMany({});
    await openRead({ account: x as never, source: 'FILE', user: null });
    await expect(readDueAccounts()).resolves.toBe(0);
  });

  it('do nothing when they are off, and the clocks stay still under test', async () => {
    await settings({ auto_read: false, x_followers: true });
    await account();
    await expect(readDueAccounts()).resolves.toBe(0);
    const stop = startSocialFollowersScheduler();
    expect(stop()).toBeUndefined();
  });
});

describe('a file of followers', () => {
  const add = (accountId: unknown, over: Record<string, unknown> = {}) =>
    importFollowers({ account_id: String(accountId), file_name: 'followers_1.json', whole_list: false, rows: [{ username: '@Asha.K', name: ' Asha ', followed_at: '2026-01-02T00:00:00Z' }], ...over }, USER);

  it('puts each usable line on the list, and counts the ones left out', async () => {
    const ig = await igAccount();
    await add(ig._id, {
      rows: [{ username: '@Asha.K', name: ' Asha ', followed_at: '2026-01-02T00:00:00Z' }, { username: 'asha.k' }, { username: 'ravi', followed_at: 'soon' }, { username: 'two words' }, { username: 'late', followed_at: '2999-01-01T00:00:00Z' }],
    });
    expect((await listed(ig._id)).map((row) => [row.username, row.name, row.followed_at, row.sources])).toEqual([
      ['Asha.K', 'Asha', new Date('2026-01-02T00:00:00Z'), ['FILE']],
      ['ravi', '', null, ['FILE']],
      ['late', '', null, ['FILE']],
    ]);
    expect(await reads()).toEqual([expect.objectContaining({ source: 'FILE', status: 'PARTIAL', found: 3, added: 3, skipped: 1, file_name: 'followers_1.json', by_user_id: USER.id })]);
  });

  it('says who left only when it is the whole list and every line of it could be used', async () => {
    const ig = await igAccount();
    await add(ig._id, { rows: [{ username: 'asha' }, { username: 'ravi' }] });
    await add(ig._id, { whole_list: true, rows: [{ username: 'asha' }, { username: 'not a name' }] });
    expect((await listed(ig._id)).map((row) => row.state)).toEqual(['FOLLOWING', 'FOLLOWING']);
    await add(ig._id, { whole_list: true, rows: [{ username: 'asha' }] });
    expect((await listed(ig._id)).map((row) => [row.username, row.state])).toEqual([
      ['asha', 'FOLLOWING'],
      ['ravi', 'LEFT'],
    ]);
    expect((await reads()).map((row) => [row.status, row.left])).toEqual([
      ['PARTIAL', 0],
      ['PARTIAL', 0],
      ['DONE', 1],
    ]);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['no lines', { rows: [] }, 'BAD_USER_INPUT'],
    ['no usable line', { rows: [{ username: '  ' }] }, 'BAD_USER_INPUT'],
    ['a field it does not know', { rows: [{ username: 'asha', email: 'a@b.c' }] }, 'BAD_USER_INPUT'],
    ['too many lines', { rows: Array.from({ length: FOLLOWER_FILE_LIMITS.rows + 1 }, (_, n) => ({ username: `u${n}` })) }, 'BAD_USER_INPUT'],
    ['an account that is none', { account_id: 'nope' }, 'NOT_FOUND'],
  ])('is refused with %s, and nothing is kept', async (_what, over, code) => {
    const ig = await igAccount();
    await expect(add(ig._id, over)).rejects.toEqual(refusal(code));
    expect(await SocialFollowerModel.countDocuments()).toBe(0);
    expect(await reads()).toEqual([]);
  });

  it('is refused for YouTube, whose own list is read, and while the account is being read', async () => {
    const channel = await account({ provider: 'YOUTUBE', platform: 'YOUTUBE' });
    await expect(add(channel._id)).rejects.toEqual(refusal('NOT_SUPPORTED'));
    const ig = await igAccount();
    await openRead({ account: ig as never, source: 'CHAT', user: null });
    await expect(add(ig._id)).rejects.toEqual(refusal('CONFLICT'));
  });

  it('that could not be saved is logged as failed, and the account is free again', async () => {
    const ig = await igAccount();
    const broken = jest.spyOn(SocialFollowerModel, 'bulkWrite').mockRejectedValueOnce(new Error('disk full'));
    await expect(add(ig._id)).rejects.toThrow('disk full');
    broken.mockRestore();
    expect(await reads()).toEqual([expect.objectContaining({ status: 'FAILED', error: 'The file could not be saved.' })]);
    await expect(add(ig._id)).resolves.toEqual(expect.any(String));
  });
});

describe('the list', () => {
  it('shows followers of the network asked for, newest first, with what can be done about each', async () => {
    const [x, ig] = [await account(), await igAccount()];
    await storeFollowers(ref(x), [person({ external_id: '1', username: 'asha', receives_dm: true })], 'NETWORK', new Date(Date.now() - HOUR));
    await storeFollowers(ref(ig), [person({ external_id: 'p1', username: 'ravi' }), person({ username: 'mia' })], 'FILE', new Date());
    await SocialFollowerModel.updateOne({ username: 'mia' }, { $set: { state: 'LEFT', left_at: new Date() } });
    const conversation = await chat(ig._id, 'p1');
    const all = await followersTable({});
    expect(all.rows.map((row) => [row.username, row.platform, row.reach, row.reason, row.account_name])).toEqual([
      ['ravi', 'INSTAGRAM', 'NOW', 'READY', 'Duncit IG'],
      ['asha', 'X', 'NOW', 'READY', 'Duncit X'],
    ]);
    expect(all.rows[0]).toMatchObject({ conversation_id: String(conversation._id), window_state: 'OPEN', window_closes_at: expect.any(String), max_length: 1000, profile_url: 'https://www.instagram.com/ravi/' });
    expect((await followersTable({ platform: 'X' })).rows.map((row) => row.username)).toEqual(['asha']);
    const left = await followersTable({ query: { filters: [{ field: 'state', op: 'in', values: ['LEFT'] }] } });
    expect(left.rows.map((row) => [row.username, row.reach, row.reason])).toEqual([['mia', 'NONE', 'LEFT']]);
    expect((await followersTable({ query: { search: 'RAV' } })).total).toBe(1);
  });

  it('never shows people who wrote and do not follow, whatever is asked', async () => {
    const ig = await igAccount();
    await storeNotFollowing(ref(ig), person({ external_id: 'p1' }), new Date());
    expect((await followersTable({})).total).toBe(0);
    expect((await followersTable({ query: { filters: [{ field: 'state', op: 'in', values: ['NOT_FOLLOWING'] }] } })).total).toBe(0);
  });

  it('counts what the network counts beside what is listed, with the way and the state of each list', async () => {
    await settings({ x_followers: true });
    const x = await account();
    await account({ provider: 'LINKEDIN', platform: 'LINKEDIN', name: 'Duncit LI', followers: 40, scopes: [] });
    await storeFollowers(ref(x), [person({ external_id: '1', receives_dm: true }), person({ external_id: '2', receives_dm: false })], 'NETWORK', new Date());
    await storeFollowers(ref(x), [person({ external_id: '3' })], 'NETWORK', new Date());
    await SocialFollowerModel.updateOne({ external_id: '3' }, { $set: { state: 'LEFT', left_at: new Date() } });
    await openRead({ account: x as never, source: 'NETWORK', user: null });
    const [li, xRow] = await followerAccounts();
    expect(xRow).toMatchObject({ platform: 'X', followers: 900, listed: 2, reachable: 1, left_30_days: 1, list_source: 'NETWORK', can_message: true, block: null, reading: true, last_read: { status: 'RUNNING', by_name: null } });
    expect(li).toMatchObject({ name: 'Duncit LI', followers: 40, listed: 0, list_source: 'FILE', can_message: false, block: 'FILE_ONLY', reading: false, last_read: null });
  });

  it('has its updates in a log of their own', async () => {
    const ig = await igAccount();
    await importFollowers({ account_id: String(ig._id), whole_list: true, rows: [{ username: 'asha' }] }, USER);
    const { rows, total } = await followerReadsTable({ filters: [{ field: 'source', op: 'in', values: ['FILE'] }] });
    expect(total).toBe(1);
    expect(rows[0]).toMatchObject({ account_name: 'Duncit IG', status: 'DONE', found: 1, added: 1, returned: 0, left: 0, skipped: 0, file_name: '', error: '' });
  });
});

describe('settings', () => {
  const input = (over: Record<string, unknown> = {}) => ({ ...FOLLOWER_SETTINGS_DEFAULTS, ...over });

  it('start at the defaults, are kept whole, and read whole from before a field existed', async () => {
    await expect(loadFollowerSettings()).resolves.toEqual(FOLLOWER_SETTINGS_DEFAULTS);
    await expect(saveFollowerSettings(input({ bulk_max: 10 }), 'u-1')).resolves.toEqual(input({ bulk_max: 10 }));
    await SocialFollowerSettingsModel.collection.updateOne({ key: 'default' }, { $unset: { bulk_max: '' } });
    expect((await loadFollowerSettings()).bulk_max).toBe(FOLLOWER_SETTINGS_DEFAULTS.bulk_max);
    expect(await SocialFollowerSettingsModel.countDocuments()).toBe(1);
  });

  it.each<[string, Record<string, unknown>]>([
    ['bulk_max', { bulk_max: 101 }],
    ['bulk_gap_seconds', { bulk_gap_seconds: 9 }],
    ['read_every_hours', { read_every_hours: 1.5 }],
    ['account_daily_limit', { account_daily_limit: 0 }],
    ['x_read_limit', { x_read_limit: 99 }],
    ['bulk_person_gap_days', { bulk_person_gap_days: -1 }],
    ['bulk_from', { bulk_from: '25:00' }],
    ['bulk_to', { bulk_from: '10:00', bulk_to: '10:00' }],
    ['settings', { other: true }],
  ])('refuse %s outside its bounds, naming it', async (field, over) => {
    await expect(saveFollowerSettings(input(over), 'u')).rejects.toThrow(`${field}: `);
    expect(await SocialFollowerSettingsModel.countDocuments()).toBe(0);
  });

  it('take the same two times when the hours are not kept', async () => {
    await expect(saveFollowerSettings(input({ bulk_schedule: 'ALWAYS', bulk_from: '10:00', bulk_to: '10:00' }), 'u')).resolves.toMatchObject({ bulk_schedule: 'ALWAYS' });
  });
});

describe('who may do what', () => {
  const { Query, Mutation } = socialFollowerResolvers;
  const as = (role: string) => makeContext({ roles: [role] });

  it.each(['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'])('%s reads the list, its logs and its settings', async (role) => {
    const ctx = as(role);
    await expect(Query.socialFollowerAccounts(undefined, {}, ctx)).resolves.toEqual([]);
    await expect(Query.socialFollowersTable(undefined, {}, ctx)).resolves.toMatchObject({ total: 0 });
    await expect(Query.socialFollowerMessagesTable(undefined, {}, ctx)).resolves.toMatchObject({ total: 0 });
    await expect(Query.socialFollowerReadsTable(undefined, {}, ctx)).resolves.toMatchObject({ total: 0 });
    await expect(Query.socialFollowerSettings(undefined, {}, ctx)).resolves.toEqual(FOLLOWER_SETTINGS_DEFAULTS);
  });

  it('nobody outside marketing reads anything', () => {
    const ctx = as('CLUB_ADMIN');
    for (const read of [Query.socialFollowerAccounts, Query.socialFollowersTable, Query.socialFollowerMessagesTable, Query.socialFollowerReadsTable, Query.socialFollowerSettings]) {
      expect(() => read(undefined, {}, ctx)).toThrow(refusal('FORBIDDEN'));
    }
  });

  it.each(['CITY_ADMIN', 'MARKETING_EDITOR', 'CLUB_ADMIN'])('%s neither reads a list from a network, adds a file, sends to several nor changes Settings', async (role) => {
    const ctx = as(role);
    const id = new Types.ObjectId().toHexString();
    await expect(Mutation.readSocialFollowers(undefined, { account_id: id }, ctx)).rejects.toEqual(refusal('FORBIDDEN'));
    await expect(Mutation.importSocialFollowers(undefined, { input: {} }, ctx)).rejects.toEqual(refusal('FORBIDDEN'));
    expect(() => Mutation.queueSocialFollowerMessages(undefined, { input: { follower_ids: [id], text: 'Hi' } }, ctx)).toThrow(refusal('FORBIDDEN'));
    expect(() => Query.socialFollowerBulkPreview(undefined, { follower_ids: [id] }, ctx)).toThrow(refusal('FORBIDDEN'));
    expect(() => Mutation.updateSocialFollowerSettings(undefined, { input: {} }, ctx)).toThrow(refusal('FORBIDDEN'));
  });

  it('a manager does, and the reading answers at once with the account being read', async () => {
    await settings({ x_followers: true });
    const x = await account();
    let finish: (list: unknown) => void = () => undefined;
    m(xFollowers).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const manager = as('MARKETING_MANAGER');
    const [row] = await Mutation.readSocialFollowers(undefined, { account_id: String(x._id) }, manager);
    expect(row).toMatchObject({ id: String(x._id), reading: true });
    finish({ found: [], complete: true });
    // The reading goes on by itself: wait for its row of the log to close.
    const closed = async (triesLeft: number): Promise<string | undefined> => {
      const [read] = await reads();
      if (read.status !== 'RUNNING' || triesLeft === 0) return read.status;
      await new Promise((resolve) => setTimeout(resolve, 50));
      return closed(triesLeft - 1);
    };
    await expect(closed(100)).resolves.toBe('DONE');
    await expect(Mutation.importSocialFollowers(undefined, { input: { account_id: String(x._id), whole_list: false, rows: [{ username: 'asha' }] } }, manager)).resolves.toMatchObject({ source: 'FILE', found: 1 });
    await expect(Mutation.updateSocialFollowerSettings(undefined, { input: FOLLOWER_SETTINGS_DEFAULTS }, manager)).resolves.toEqual(FOLLOWER_SETTINGS_DEFAULTS);
  });
});
