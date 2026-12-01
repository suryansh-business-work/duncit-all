import { WaConnectionModel, WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { SocialAccountModel, SocialPostModel } from '../../../social/social.model';
import { sealToken } from '../../../social/social.tokens';
import type { ReadableSource, ReadOptions, SourceKind } from '../../competitor.types';
import { readConnectedAccount, readWhatsappGroup, withoutPeople } from '../../readers/own.reader';
import { daysBefore, gone, NOW } from '../fixtures';

/** What Duncit reads from inside: its own connected accounts, and the groups its linked numbers are already in. */

const OPTIONS: ReadOptions = { posts: 2, pages: 3, messages: 40, now: NOW };
const source = (kind: SourceKind, over: Partial<ReadableSource> = {}): ReadableSource => ({ id: 's1', kind, url: '', handle: '', social_account_id: '', subject: 'Pods', city: '', ...over });

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: 'ig1', name: 'Duncit', handle: 'duncit', avatar_url: 'https://cdn/a.jpg', profile_url: 'https://instagram.com/duncit', followers: 500, ...over });
const post = (account_id: unknown, external_id: string, days: number, over: Record<string, unknown> = {}) =>
  SocialPostModel.create({ account_id: String(account_id), platform: 'INSTAGRAM', external_id, text: `Post ${external_id}`, permalink: `https://instagram.com/p/${external_id}`, published_at: daysBefore(days), likes: 20, comments: 5, ...over });

describe('a connected account', () => {
  it('is read from what its own sync stored, the newest posts first', async () => {
    const doc = await account();
    await post(doc._id, 'old', 20);
    await post(doc._id, 'new', 1, { views: 300 });
    await post(doc._id, 'mid', 8);
    await post(gone(), 'another account’s', 0);
    const read = await readConnectedAccount(source('INSTAGRAM', { social_account_id: String(doc._id) }), OPTIONS);
    expect(read).toMatchObject({ status: 'OK', read_by: 'CONNECTED_ACCOUNT', message: '', profile: { name: 'Duncit', picture_url: 'https://cdn/a.jpg', website: 'https://instagram.com/duncit' } });
    expect(read.metrics).toMatchObject({ followers: 500, posts_total: null, avg_likes: 20, avg_comments: 5, engagement_rate_pct: 5, avg_views: 300, formats: null });
    expect(read.items.map(({ external_id, kind, views, media_type }) => [external_id, kind, views, media_type])).toEqual([
      ['new', 'POST', 300, ''],
      ['mid', 'POST', null, ''],
    ]);
  });

  it('counts a YouTube channel’s posts as videos', async () => {
    const doc = await account({ provider: 'YOUTUBE', platform: 'YOUTUBE', external_id: 'yt1' });
    await post(doc._id, 'v1', 2, { platform: 'YOUTUBE' });
    const read = await readConnectedAccount(source('YOUTUBE', { social_account_id: String(doc._id) }), OPTIONS);
    expect(read.items[0]).toMatchObject({ kind: 'VIDEO', media_type: 'VIDEO' });
    expect(read.metrics).toMatchObject({ video_share_pct: 100, formats: 1 });
  });

  it('says its figures are old when it needs reconnecting', async () => {
    const doc = await account({ status: 'EXPIRED' });
    expect(await readConnectedAccount(source('INSTAGRAM', { social_account_id: String(doc._id) }), OPTIONS)).toMatchObject({ status: 'PARTIAL', message: expect.stringContaining('needs reconnecting'), metrics: { followers: 500 } });
  });

  it('has unknown followers, not none, when the network never said how many', async () => {
    const doc = await account({ followers: 0 });
    await post(doc._id, 'new', 1);
    expect((await readConnectedAccount(source('INSTAGRAM', { social_account_id: String(doc._id) }), OPTIONS)).metrics).toMatchObject({ followers: null, engagement_rate_pct: null, avg_likes: 20 });
  });

  it.each([gone(), 'not-an-id'])('is FAILED once it is no longer connected (%s)', async (social_account_id) => {
    expect(await readConnectedAccount(source('INSTAGRAM', { social_account_id }), OPTIONS)).toMatchObject({ status: 'FAILED', message: expect.stringContaining('no longer connected'), items: [] });
  });
});

describe('a group message without the people in it', () => {
  it.each([
    ['Call +91 98765 43210 or 9876543210 today', 'Call [removed] or [removed] today'],
    ['Write to asha.rao@duncit.com, ok?', 'Write to [removed], ok?'],
    ['Thanks @919876543210 and @12345!', 'Thanks @[removed] and [removed]!'],
    ['Call 98765.43210 or +91.98765.43210 or (0522) 400-1234', 'Call [removed] or [removed] or ([removed]'],
    ['98765-43210', '[removed]'],
    ['https://wa.me/919876543210', 'https://wa.me/[removed]'],
    ['Game on 5 Dec at 7 pm, Rs 199', 'Game on 5 Dec at 7 pm, Rs 199'],
    ['Entry 1.500, 20.5 km, 12 seats', 'Entry 1.500, 20.5 km, 12 seats'],
    ['', ''],
  ])('%s', (text, kept) => {
    expect(withoutPeople(text)).toBe(kept);
  });

  it.each(['98765\u00A043210', '98765\u201143210', '98765\u202F43210', '९८७६५४३२१०', '+९१ ९८७६५ ४३२१०', '@९८७६५४'])('and "%s", whatever its digits, spaces and dashes are', (number) => {
    expect(withoutPeople(`Call ${number} now`)).toBe('Call [removed] now');
  });
});

describe('a WhatsApp group', () => {
  const JID = '120363@g.us';
  const GROUP = source('WHATSAPP_GROUP', { handle: JID });
  const realFetch = globalThis.fetch;
  const gateway = jest.fn();
  const seconds = (days: number) => Math.floor(daysBefore(days).getTime() / 1000);
  const answer = (rows: unknown, status = 200) => gateway.mockImplementation(async () => new Response(JSON.stringify(rows), { status, headers: { 'content-type': 'application/json' } }));

  const group = (over: Record<string, unknown> = {}) => WaGroupModel.create({ group_jid: JID, name: 'Lucknow Runners', description: 'Ask Asha on 98765 43210', members_count: 240, accounts: [{ phone: '918791234693' }], ...over });
  const linked = (over: Record<string, unknown> = {}) => WaConnectionModel.create({ key: 'default', base_url: 'https://wa.test', api_key: 'k', session_id: 'sess1', status: 'CONNECTED', phone: '918791234693', ...over });

  beforeEach(() => {
    gateway.mockReset();
    globalThis.fetch = gateway as typeof fetch;
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
  });

  it('is read by the number that is in it, without who said what', async () => {
    await group();
    await linked();
    answer([
      { id: 'm1', body: 'Run on Sunday? Call 9876543210 #run', type: 'chat', timestamp: seconds(2), author: '919876543210@c.us' },
      { id: 'm2', body: '   ', type: 'image', timestamp: seconds(3) },
      { body: 'no id', timestamp: seconds(3) },
      { id: 'm3', body: 'See you', timestamp: seconds(20) },
      { id: 'm4' },
    ]);
    const read = await readWhatsappGroup(GROUP, OPTIONS);
    expect(String(gateway.mock.calls[0][0])).toContain(`/sessions/sess1/messages/${encodeURIComponent(JID)}/history?limit=40`);
    expect(read).toMatchObject({ status: 'OK', read_by: 'WHATSAPP', profile: { name: 'Lucknow Runners', bio: 'Ask Asha on [removed]' }, metrics: { members: 240, messages_per_week: 0.5, followers: null } });
    expect(read.items.map(({ external_id, kind, text, media_type, hashtags }) => [external_id, kind, text, media_type, hashtags])).toEqual([
      ['m1', 'MESSAGE', 'Run on Sunday? Call [removed] #run', 'chat', ['run']],
      ['m3', 'MESSAGE', 'See you', '', []],
    ]);
    expect(JSON.stringify(read)).not.toContain('9876543210');
  });

  it('has unknown members, not none, when WhatsApp did not say how many', async () => {
    await group({ members_count: 0, accounts: [], description: '' });
    await linked();
    answer([]);
    expect(await readWhatsappGroup(GROUP, OPTIONS)).toMatchObject({ status: 'OK', profile: { bio: '' }, metrics: { members: null, messages_per_week: null }, items: [] });
  });

  it('is UNREADABLE when no linked number is in it', async () => {
    await linked();
    expect(await readWhatsappGroup(GROUP, OPTIONS)).toMatchObject({ status: 'UNREADABLE', message: expect.stringContaining('None of the linked WhatsApp numbers is in this group') });
    expect(gateway).not.toHaveBeenCalled();
  });

  it('is FAILED while WhatsApp is not connected', async () => {
    await group();
    await linked({ status: 'DISCONNECTED' });
    expect(await readWhatsappGroup(GROUP, OPTIONS)).toMatchObject({ status: 'FAILED', message: expect.stringContaining('not connected') });
    expect(gateway).not.toHaveBeenCalled();
  });

  const second = (over: Record<string, unknown> = {}) => WaConnectionModel.create({ key: 'acc2', session_id: 'sess2', status: 'CONNECTED', phone: '919000000001', ...over });
  /** Each call the gateway got: where, and with which key. */
  const calls = () => gateway.mock.calls.map(([url, init]) => [new URL(String(url)).pathname.split('/messages/')[0], init.headers['X-API-Key']]);

  it('is asked for with the gateway’s own key, which is kept sealed', async () => {
    await group();
    await linked({ api_key: sealToken('real-key') });
    answer([]);
    expect(await readWhatsappGroup(GROUP, OPTIONS)).toMatchObject({ status: 'OK' });
    expect(calls()).toEqual([['/api/sessions/sess1', 'real-key']]);
  });

  it('is read by the second linked number when that is the one in it', async () => {
    await group({ accounts: [{ phone: '919000000001' }] });
    await linked({ api_key: sealToken('real-key') });
    await second();
    answer([{ id: 'm1', body: 'Hello', timestamp: seconds(1) }]);
    expect(await readWhatsappGroup(GROUP, OPTIONS)).toMatchObject({ status: 'OK', items: [{ external_id: 'm1' }] });
    expect(calls()).toEqual([['/api/sessions/sess2', 'real-key']]);
  });

  it('is FAILED when only a number that is not in it is connected, and nobody is asked', async () => {
    await group({ accounts: [{ phone: '919000000001' }] });
    await linked();
    await second({ status: 'DISCONNECTED' });
    await second({ key: 'acc3', session_id: 'sess3', phone: null });
    expect(await readWhatsappGroup(GROUP, OPTIONS)).toMatchObject({ status: 'FAILED', message: expect.stringContaining('not connected'), items: [] });
    expect(gateway).not.toHaveBeenCalled();
  });

  it('is read by the first connected number when it names nobody', async () => {
    await group({ accounts: [{ phone: '' }] });
    await linked({ status: 'DISCONNECTED' });
    await second();
    answer([]);
    expect(await readWhatsappGroup(GROUP, OPTIONS)).toMatchObject({ status: 'OK' });
    expect(calls().map(([path]) => path)).toEqual(['/api/sessions/sess2']);
  });

  it('fails in the gateway’s own words', async () => {
    await group();
    await linked();
    answer({ message: 'Session is gone' }, 500);
    await expect(readWhatsappGroup(GROUP, OPTIONS)).rejects.toThrow('Session is gone');
  });
});
