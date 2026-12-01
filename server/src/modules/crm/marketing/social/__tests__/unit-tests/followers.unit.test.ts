/**
 * Who follows an account, read from the networks: X's list page by page up to
 * a limit, YouTube's public subscribers, and Instagram's answer about one
 * person who wrote. The outbound fetch is faked; every URL, header and mapped
 * value is asserted.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { outboundFetch } from '@utils/outboundFetch';
import { instagramFollow, xFollowers, youtubeSubscribers } from '../../providers/followers';
import { X_DM_SCOPES, X_FOLLOWERS_SCOPE, X_SCOPES, xConnector } from '../../providers/x';
import { usernameKey } from '../../followers/follower.types';
import { oncePerPerson } from '../../followers/follower.store';
import { greetingOf, personalised } from '../../followers/follower.send';
import { followerUrl } from '../../followers/follower.table';
import { readBlock, type ReadAccount } from '../../followers/follower.read';
import { FOLLOWER_SETTINGS_DEFAULTS } from '../../followers/follower.settings';
import type { FoundFollower } from '../../followers/follower.types';
import type { SocialAccountHandle } from '../../social.types';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'x-app', clientSecret: 'shh', redirectUri: 'https://api.duncit.test/social/callback', version: 'v23.0' };
const me: SocialAccountHandle = { provider: 'X', platform: 'X', external_id: '42', handle: 'duncit', access_token: 'tok', refresh_token: 'r', meta: {} };

const answer = (body: unknown, status = 200) =>
  mockFetch.mockResolvedValueOnce({ ok: status >= 200 && status < 300, status, json: async () => body, headers: new Headers() });
const urlOf = (call: number): URL => new URL(mockFetch.mock.calls[call][1]);
const initOf = (call: number): RequestInit => mockFetch.mock.calls[call][2];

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

beforeEach(() => mockFetch.mockReset());

describe('the X connect link', () => {
  const scopesOf = (url: string) => new URL(url).searchParams.get('scope')?.split(' ');
  const input = { creds: CREDS, state: 's', challenge: 'c' };

  it('asks to read followers only when Followers settings turned X’s list on', () => {
    expect(scopesOf(xConnector.authorizeUrl(input))).toEqual(X_SCOPES);
    expect(scopesOf(xConnector.authorizeUrl({ ...input, followers: true }))).toEqual([...X_SCOPES, X_FOLLOWERS_SCOPE]);
    expect(scopesOf(xConnector.authorizeUrl({ ...input, directMessages: true, followers: true }))).toEqual([...X_SCOPES, ...X_DM_SCOPES, X_FOLLOWERS_SCOPE]);
  });
});

describe('xFollowers', () => {
  it('reads page after page with the account’s own token, and says the list is whole when X has no more', async () => {
    answer({
      data: [{ id: '1', username: 'asha', name: 'Asha K', profile_image_url: 'https://pbs/a.jpg', verified: true, public_metrics: { followers_count: 12 }, receives_your_dm: false }],
      meta: { next_token: 'p2' },
    });
    answer({ data: [{ id: '2' }], meta: {} });
    const list = await xFollowers(me, 1500);
    expect(list.complete).toBe(true);
    expect(list.found).toEqual([
      person({ external_id: '1', username: 'asha', name: 'Asha K', avatar_url: 'https://pbs/a.jpg', followers_count: 12, verified: true, receives_dm: false }),
      person({ external_id: '2' }),
    ]);
    expect(urlOf(0).pathname).toBe('/2/users/42/followers');
    expect(urlOf(0).searchParams.get('max_results')).toBe('1000');
    expect(urlOf(0).searchParams.get('user.fields')).toContain('receives_your_dm');
    expect(urlOf(0).searchParams.has('pagination_token')).toBe(false);
    expect(urlOf(1).searchParams.get('pagination_token')).toBe('p2');
    expect(initOf(0).headers).toEqual({ Authorization: 'Bearer tok' });
  });

  it('never asks for more than the limit, and a list it cut short is not whole', async () => {
    answer({ data: Array.from({ length: 100 }, (_, id) => ({ id: String(id) })), meta: { next_token: 'more' } });
    const list = await xFollowers(me, 100);
    expect(list).toMatchObject({ complete: false });
    expect(list.found).toHaveLength(100);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(urlOf(0).searchParams.get('max_results')).toBe('100');
  });

  it('takes an account nobody follows as a whole list of none, and hands X’s refusal on', async () => {
    answer({ meta: { result_count: 0 } });
    await expect(xFollowers(me, 100)).resolves.toEqual({ found: [], complete: true });
    answer({ title: 'Forbidden', detail: 'follows.read is missing' }, 403);
    await expect(xFollowers(me, 100)).rejects.toThrow('X: follows.read is missing');
  });
});

describe('youtubeSubscribers', () => {
  const channel: SocialAccountHandle = { ...me, provider: 'YOUTUBE', platform: 'YOUTUBE', external_id: 'UC1' };

  it('reads the public subscribers with when they subscribed, and is never the whole list', async () => {
    answer({
      items: [
        { snippet: { publishedAt: '2026-10-01T10:00:00Z' }, subscriberSnippet: { title: 'Asha', channelId: 'UCa', thumbnails: { default: { url: 'https://yt/a.jpg' } } } },
        { subscriberSnippet: { title: 'No channel' } },
      ],
      nextPageToken: 't2',
    });
    answer({ items: [{ subscriberSnippet: { channelId: 'UCb' } }] });
    const list = await youtubeSubscribers(channel);
    expect(list.complete).toBe(false);
    expect(list.found).toEqual([
      person({ external_id: 'UCa', name: 'Asha', avatar_url: 'https://yt/a.jpg', followed_at: new Date('2026-10-01T10:00:00Z') }),
      person({ external_id: 'UCb' }),
    ]);
    expect(urlOf(0).pathname).toBe('/youtube/v3/subscriptions');
    expect(Object.fromEntries(urlOf(0).searchParams)).toEqual({ part: 'snippet,subscriberSnippet', mySubscribers: 'true', maxResults: '50' });
    expect(urlOf(1).searchParams.get('pageToken')).toBe('t2');
  });

  it('takes a channel with none as none', async () => {
    answer({});
    await expect(youtubeSubscribers(channel)).resolves.toEqual({ found: [], complete: false });
  });
});

describe('instagramFollow', () => {
  const ig: SocialAccountHandle = { ...me, provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: '9' };

  it('answers whether one person who wrote follows, with what Instagram says of them', async () => {
    answer({ name: 'Asha', username: 'asha.k', profile_pic: 'https://ig/a.jpg', follower_count: 40, is_verified_user: true, is_user_follow_business: true });
    await expect(instagramFollow(ig, 'igsid-1', CREDS)).resolves.toEqual({
      person: person({ external_id: 'igsid-1', username: 'asha.k', name: 'Asha', avatar_url: 'https://ig/a.jpg', followers_count: 40, verified: true }),
      follows: true,
    });
    expect(urlOf(0).pathname).toBe('/v23.0/igsid-1');
    expect(urlOf(0).searchParams.get('fields')).toContain('is_user_follow_business');
  });

  it('says it does not know rather than no when Instagram leaves it out', async () => {
    answer({ username: 'asha.k' });
    await expect(instagramFollow(ig, 'igsid-1', CREDS)).resolves.toMatchObject({ follows: null, person: { followers_count: null, name: '' } });
  });
});

describe('a person on a list', () => {
  it('is one person by id or by username, whatever its case or @', () => {
    const asha = person({ external_id: '1', username: 'Asha.K' });
    expect(oncePerPerson([asha, person({ username: '@asha.k' }), person({ external_id: '1', username: 'other' }), person({ name: 'Nobody' }), person({ external_id: '2' })])).toEqual([
      asha,
      person({ external_id: '2' }),
    ]);
    expect(usernameKey(' @Asha.K ')).toBe('asha.k');
  });

  it('is greeted by first name, then @username, and {name} goes with its space when there is neither', () => {
    expect(greetingOf({ name: ' Asha Kumar ', username: 'asha.k' })).toBe('Asha');
    expect(greetingOf({ name: '', username: 'Asha.K' })).toBe('@asha.k');
    expect(personalised(' Hi {name}! ', { name: 'Asha Kumar', username: '' })).toBe('Hi Asha!');
    expect(personalised('Hi {name}!', { name: '', username: '' })).toBe('Hi!');
    expect(personalised('{name}, hello', { name: '', username: '' })).toBe(', hello');
  });

  it.each([
    ['INSTAGRAM', { username: 'asha.k' }, 'https://www.instagram.com/asha.k/'],
    ['X', { username: 'asha' }, 'https://x.com/asha'],
    ['THREADS', { username: 'asha' }, 'https://www.threads.com/@asha'],
    ['FACEBOOK', { username: 'asha' }, 'https://www.facebook.com/asha'],
    ['LINKEDIN', { username: 'asha' }, 'https://www.linkedin.com/in/asha'],
    ['YOUTUBE', { external_id: 'UCa' }, 'https://www.youtube.com/channel/UCa'],
    ['YOUTUBE', {}, ''],
    ['INSTAGRAM', { external_id: 'igsid' }, ''],
  ] as const)('has a page on %s when there is something to build it from: %j', (platform, over, url) => {
    expect(followerUrl({ platform, username: '', external_id: '', ...over })).toBe(url);
  });
});

describe('why a list cannot be read', () => {
  const account = (over: Partial<ReadAccount>): ReadAccount => ({ _id: 'a', platform: 'X', status: 'CONNECTED', scopes: ['follows.read'], ...over });
  const settings = { ...FOLLOWER_SETTINGS_DEFAULTS, x_followers: true };

  it.each<[string, Partial<ReadAccount>, Record<string, unknown>]>([
    ['nothing, for X with the permission and the setting on', {}, { block: null, permission: null }],
    ['a missing permission on X', { scopes: ['tweet.read'] }, { block: 'NEEDS_PERMISSION', permission: 'follows.read' }],
    ['scopes never kept on X', { scopes: null }, { block: 'NEEDS_PERMISSION', permission: 'follows.read' }],
    ['a dead token', { status: 'EXPIRED' }, { block: 'RECONNECT', permission: null }],
    ['the messaging permission on Instagram', { platform: 'INSTAGRAM', scopes: [] }, { block: 'NEEDS_PERMISSION', permission: 'instagram_manage_messages' }],
    ['nothing, on Instagram with it', { platform: 'INSTAGRAM', scopes: ['instagram_manage_messages'] }, { block: null, permission: null }],
    ['nothing, on YouTube', { platform: 'YOUTUBE', scopes: [] }, { block: null, permission: null }],
    ['a network with no list', { platform: 'FACEBOOK' }, { block: 'FILE_ONLY', permission: null }],
    ['a network with no list', { platform: 'THREADS' }, { block: 'FILE_ONLY', permission: null }],
    ['a network with no list', { platform: 'LINKEDIN' }, { block: 'FILE_ONLY', permission: null }],
  ])('is %s', (_why, over, block) => {
    expect(readBlock(account(over), settings)).toEqual(block);
  });

  it('is the setting, before anything about the account', () => {
    expect(readBlock(account({ scopes: [] }), FOLLOWER_SETTINGS_DEFAULTS)).toEqual({ block: 'SWITCHED_OFF', permission: null });
    expect(readBlock(account({ platform: 'INSTAGRAM' }), { ...settings, check_chats: false })).toEqual({ block: 'SWITCHED_OFF', permission: null });
  });
});
