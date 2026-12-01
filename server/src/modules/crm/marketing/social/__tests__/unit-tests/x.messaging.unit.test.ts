/**
 * Direct messages on X: the events read as one conversation per person, a
 * message and a file sent, our own copy deleted, and which provider each
 * network's chats go through. The outbound fetch is faked; every URL, header,
 * body and mapped value is asserted.
 */
jest.mock('@utils/outboundFetch', () => ({ outboundFetch: jest.fn() }));

import { outboundFetch } from '@utils/outboundFetch';
import { sendChat, recentChats, chatWith } from '../../providers/messaging';
import { X_DM_SCOPES, X_SCOPES, xConnector } from '../../providers/x';
import { deleteXMessage, otherPersonOf, recentXConversations, sendXMessage, xConversationWith } from '../../providers/x.messaging';
import type { SocialAccountHandle } from '../../social.types';

const mockFetch = outboundFetch as jest.Mock;
const CREDS = { clientId: 'x-app', clientSecret: 'shh', redirectUri: 'https://api.duncit.test/social/callback', version: '' };
const API = 'https://api.x.com/2';
const FILE = 'https://ik.imagekit.io/duncit/chats/a.png';

const me: SocialAccountHandle = { provider: 'X', platform: 'X', external_id: '42', handle: 'duncit', access_token: 'x-tok', refresh_token: 'r', meta: {} };

let bytes = new Uint8Array([1, 2, 3]);
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
  arrayBuffer: async () => bytes.buffer,
  headers: new Headers(headers),
});
const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) => mockFetch.mockResolvedValueOnce(reply(body, status, headers));
const urlOf = (call: number): URL => new URL(mockFetch.mock.calls[call][1]);
const initOf = (call: number): RequestInit => mockFetch.mock.calls[call][2];

const event = (over: Record<string, unknown>) => ({ id: 'e1', text: 'Hi', created_at: '2026-11-29T10:00:00.000Z', sender_id: '7', dm_conversation_id: '7-42', ...over });

beforeEach(() => {
  mockFetch.mockReset();
  bytes = new Uint8Array([1, 2, 3]);
});
afterEach(() => jest.useRealTimers());

describe('the X connect link', () => {
  const scopesOf = (url: string) => new URL(url).searchParams.get('scope')?.split(' ');
  it('asks for the DM permissions only when Social settings turned X messages on', () => {
    const input = { creds: CREDS, state: 's', challenge: 'c' };
    expect(scopesOf(xConnector.authorizeUrl(input))).toEqual(X_SCOPES);
    expect(scopesOf(xConnector.authorizeUrl({ ...input, directMessages: true }))).toEqual([...X_SCOPES, ...X_DM_SCOPES]);
  });
});

describe('otherPersonOf', () => {
  it('names the other of the two people, whichever side we are on, and nobody in a group or someone else’s chat', () => {
    expect(otherPersonOf('7-42', '42')).toBe('7');
    expect(otherPersonOf('42-9', '42')).toBe('9');
    expect(otherPersonOf('1582103724607971332', '42')).toBeNull();
    expect(otherPersonOf('7-8', '42')).toBeNull();
  });
});

describe('recentXConversations', () => {
  const since = new Date('2026-11-28T00:00:00.000Z');

  it('reads the events since the cursor into one conversation per person, with their name, pictures and videos', async () => {
    answer({
      data: [
        event({ id: 'e3', attachments: { media_keys: ['p1', 'v1', 'v2', 'gone', 'p2'] } }),
        event({ id: 'e2', sender_id: '42', text: 'Hello' }),
        event({ id: 'e1', dm_conversation_id: '42-9', sender_id: '9' }),
        event({ id: 'group', dm_conversation_id: '1582103724607971332' }),
        event({ id: 'bare', dm_conversation_id: undefined, sender_id: undefined, text: undefined }),
        event({ id: 'old', created_at: '2026-11-01T00:00:00.000Z' }),
      ],
      includes: {
        users: [{ id: '7', name: 'Asha', username: 'asha_k' }],
        media: [
          { media_key: 'p1', type: 'photo', url: 'https://pbs/p.jpg' },
          { media_key: 'p2', type: 'photo' },
          {
            media_key: 'v1',
            type: 'video',
            variants: [
              { content_type: 'video/mp4', url: 'https://v/plain.mp4' },
              { content_type: 'video/mp4', bit_rate: 100, url: 'https://v/low.mp4' },
              { content_type: 'application/x-mpegURL', url: 'https://v/list.m3u8' },
              { content_type: 'video/mp4', bit_rate: 900, url: 'https://v/high.mp4' },
              { content_type: 'video/mp4', url: 'https://v/plain2.mp4' },
            ],
          },
          { media_key: 'v2', type: 'animated_gif', preview_image_url: 'https://pbs/preview.jpg' },
        ],
      },
      meta: { next_token: 'more' },
    });

    const found = await recentXConversations(me, since);

    const url = urlOf(0);
    expect(`${url.origin}${url.pathname}`).toBe(`${API}/dm_events`);
    expect(url.searchParams.get('event_types')).toBe('MessageCreate');
    expect(url.searchParams.has('pagination_token')).toBe(false);
    expect(initOf(0).headers).toEqual({ Authorization: 'Bearer x-tok' });
    // The last event is older than the cursor, so the next page is not asked for.
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(found).toHaveLength(2);
    expect(found[0]).toMatchObject({ external_thread_id: '7-42', participant: { id: '7', name: 'Asha', username: 'asha_k' } });
    expect(found[0].messages.map((m) => [m.external_id, m.from_id, m.text])).toEqual([['e3', '7', 'Hi'], ['e2', '42', 'Hello']]);
    expect(found[0].messages[0].attachments).toEqual([
      { type: 'image', url: 'https://pbs/p.jpg' },
      { type: 'video', url: 'https://v/high.mp4' },
      { type: 'video', url: 'https://pbs/preview.jpg' },
    ]);
    expect(found[1]).toMatchObject({ participant: { id: '9' }, messages: [{ external_id: 'e1' }] });
  });

  it('follows pages while there are more inside the window, and stops at the cap', async () => {
    for (let page = 0; page < 5; page += 1) answer({ data: [event({ id: `p${page}` })], meta: { next_token: `t${page + 1}` } });
    const found = await recentXConversations(me, since);
    expect(mockFetch).toHaveBeenCalledTimes(5);
    expect(urlOf(1).searchParams.get('pagination_token')).toBe('t1');
    expect(found[0].messages).toHaveLength(5);
  });

  it('treats an event without a time as new, one without a sender or words as blank, and an empty answer as no conversations', async () => {
    answer({ data: [event({ created_at: undefined, sender_id: undefined, text: undefined })], meta: { next_token: 'x' } });
    const [conversation] = await recentXConversations(me, since);
    expect(conversation.messages[0]).toMatchObject({ from_id: '', text: '', attachments: [] });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    answer({});
    await expect(recentXConversations(me, since)).resolves.toEqual([]);
  });

  it('reads a video with neither a file nor a preview as no attachment', async () => {
    answer({ data: [event({ attachments: { media_keys: ['v'] } })], includes: { media: [{ media_key: 'v', type: 'video' }] } });
    expect((await recentXConversations(me, since))[0].messages[0].attachments).toEqual([]);
  });
});

describe('xConversationWith', () => {
  it('reads the conversation with one person, however old', async () => {
    answer({ data: [event({ created_at: '2026-01-01T00:00:00.000Z' })] });
    await expect(xConversationWith(me, '7')).resolves.toMatchObject({ participant: { id: '7' }, messages: [{ external_id: 'e1' }] });
    expect(urlOf(0).pathname).toBe('/2/dm_conversations/with/7/dm_events');
  });
  it('is null when X has no conversation with them', async () => {
    answer({ data: [] });
    await expect(xConversationWith(me, '7')).resolves.toBeNull();
  });
});

describe('sendXMessage', () => {
  it('sends words to the person and hands back the event’s id', async () => {
    answer({ data: { dm_conversation_id: '7-42', dm_event_id: '900' } }, 201);
    await expect(sendXMessage(me, '7', { text: 'Hello' })).resolves.toEqual({ external_id: '900', recipient_id: '7' });
    expect(urlOf(0).pathname).toBe('/2/dm_conversations/with/7/messages');
    expect(JSON.parse(String(initOf(0).body))).toEqual({ text: 'Hello' });
    expect(initOf(0).headers).toMatchObject({ Authorization: 'Bearer x-tok' });
  });

  it('keeps a blank id when X names none', async () => {
    answer({});
    await expect(sendXMessage(me, '7', { text: 'Hello' })).resolves.toEqual({ external_id: '', recipient_id: '7' });
  });

  it('uploads a picture in pieces, then names it in the message', async () => {
    bytes = new Uint8Array(5 * 1024 * 1024);
    answer({}, 200, { 'content-type': 'image/png' });
    answer({ data: { id: 'm1' } });
    answer({});
    answer({});
    answer({ data: { id: 'm1' } });
    answer({ data: { dm_event_id: '901' } });
    await expect(sendXMessage(me, '7', { text: '', attachment: { url: FILE } })).resolves.toEqual({ external_id: '901', recipient_id: '7' });
    expect(mockFetch.mock.calls[0][1]).toBe(FILE);
    expect(urlOf(1).pathname).toBe('/2/media/upload/initialize');
    expect(JSON.parse(String(initOf(1).body))).toEqual({ media_type: 'image/png', total_bytes: bytes.byteLength, media_category: 'dm_image' });
    expect(urlOf(2).pathname).toBe('/2/media/upload/m1/append');
    expect([2, 3].map((call) => (initOf(call).body as FormData).get('segment_index'))).toEqual(['0', '1']);
    expect(((initOf(3).body as FormData).get('media') as Blob).size).toBe(1024 * 1024);
    expect(urlOf(4).pathname).toBe('/2/media/upload/m1/finalize');
    expect(JSON.parse(String(initOf(5).body))).toEqual({ attachments: [{ media_id: 'm1' }] });
  });

  /** The answers up to the finalized upload, then whatever processing says. */
  const upload = (type: string, processing: unknown) => {
    answer({}, 200, { 'content-type': type });
    answer({ data: { id: 'm1' } });
    answer({});
    answer({ data: { id: 'm1', processing_info: processing } });
  };
  const send = () => sendXMessage(me, '7', { text: '', attachment: { url: FILE } });

  it('waits for a video to be processed before the message names it', async () => {
    jest.useFakeTimers();
    upload('video/mp4', { state: 'pending', check_after_secs: 1 });
    answer({ data: { processing_info: { state: 'in_progress' } } });
    answer({ data: { processing_info: { state: 'succeeded' } } });
    answer({ data: { dm_event_id: '902' } });
    const sent = send();
    await jest.advanceTimersByTimeAsync(1000);
    expect(mockFetch).toHaveBeenCalledTimes(5);
    await jest.advanceTimersByTimeAsync(3000);
    await expect(sent).resolves.toMatchObject({ external_id: '902' });
    expect(JSON.parse(String(initOf(1).body)).media_category).toBe('dm_video');
    expect(urlOf(4).searchParams.get('command')).toBe('STATUS');
    expect(urlOf(4).searchParams.get('media_id')).toBe('m1');
  });

  it('counts a status with no processing left as ready', async () => {
    jest.useFakeTimers();
    upload('image/gif', { state: 'pending' });
    answer({});
    answer({ data: { dm_event_id: '903' } });
    const sent = send();
    await jest.advanceTimersByTimeAsync(3000);
    await expect(sent).resolves.toMatchObject({ external_id: '903' });
    expect(JSON.parse(String(initOf(1).body)).media_category).toBe('dm_gif');
  });

  it('refuses a file X could not process, with X’s reason or a plain one', async () => {
    upload('video/mp4', { state: 'failed', error: { message: 'unsupported codec' } });
    await expect(send()).rejects.toThrow('X: unsupported codec');
    upload('video/mp4', { state: 'failed' });
    await expect(send()).rejects.toThrow('could not be processed');
  });

  it('gives up on a file still processing after a minute, and on an upload that never started', async () => {
    jest.useFakeTimers();
    upload('video/mp4', { state: 'pending', check_after_secs: 1 });
    mockFetch.mockResolvedValue(reply({ data: { processing_info: { state: 'in_progress', check_after_secs: 1 } } }));
    const sent = send();
    const refused = expect(sent).rejects.toThrow('still being processed');
    await jest.advanceTimersByTimeAsync(21_000);
    await refused;
    mockFetch.mockReset();
    answer({}, 200, { 'content-type': 'image/png' });
    answer({});
    await expect(send()).rejects.toThrow('the upload did not start');
  });
});

describe('deleteXMessage', () => {
  it('deletes the event by its id', async () => {
    answer({ data: { deleted: true } });
    await deleteXMessage(me, '900');
    expect(mockFetch.mock.calls[0][1]).toBe(`${API}/dm_events/900`);
    expect(initOf(0)).toEqual({ method: 'DELETE', headers: { Authorization: 'Bearer x-tok' } });
  });
});

describe('the provider each network’s chats go through', () => {
  const page: SocialAccountHandle = { ...me, provider: 'FACEBOOK', platform: 'FACEBOOK', external_id: 'page-1' };
  const message = { text: 'Hi', messaging_type: 'RESPONSE' as const, tag: '' as const };

  it('is X itself for X, and the Page for Facebook', async () => {
    answer({ data: { dm_event_id: '1' } });
    await sendChat(me, '7', message, CREDS);
    expect(urlOf(0).hostname).toBe('api.x.com');
    answer({ message_id: 'mid.1', recipient_id: 'psid' });
    await expect(sendChat(page, 'psid', message, { ...CREDS, version: 'v23.0' })).resolves.toEqual({ external_id: 'mid.1', recipient_id: 'psid' });
    expect(urlOf(1).pathname).toBe('/v23.0/page-1/messages');

    answer({ data: [] });
    await recentChats(me, new Date(0), CREDS);
    answer({ data: [] });
    await recentChats(page, new Date(0), { ...CREDS, version: 'v23.0' });
    answer({ data: [] });
    await chatWith(me, '7', CREDS);
    answer({ data: [] });
    await chatWith(page, 'psid', { ...CREDS, version: 'v23.0' });
    expect([2, 3, 4, 5].map((call) => urlOf(call).pathname)).toEqual([
      '/2/dm_events',
      '/v23.0/page-1/conversations',
      '/2/dm_conversations/with/7/dm_events',
      '/v23.0/page-1/conversations',
    ]);
  });
});
