import { inSequence } from '@utils/in-sequence';
import type { SocialAccountHandle } from '../social.types';
import { SocialApiError, bearer, downloadImage, postJson, socialFetch, socialJson, withQuery } from './http';
import type { FetchedConversation, FetchedMessage, ParticipantProfile } from './meta.messaging';
import { X_API, X_SERVICE } from './x';

/**
 * Direct messages on X (API v2, the account's user token with dm.read and
 * dm.write): the last 30 days' events read as conversations, a message or one
 * file sent to a person by their id, and our own copy of a message deleted.
 * X has no messaging window and no webhook here, so DMs arrive with the sync.
 * Group conversations are left alone: the Inbox works one person at a time.
 */
interface XDmEvent {
  id: string;
  text?: string;
  created_at?: string;
  sender_id?: string;
  dm_conversation_id?: string;
  attachments?: { media_keys?: string[] };
}

interface XDmUser {
  id: string;
  name?: string;
  username?: string;
}

interface XDmMedia {
  media_key: string;
  type?: string;
  url?: string;
  preview_image_url?: string;
  variants?: { url?: string; content_type?: string; bit_rate?: number }[];
}

interface XDmPage {
  data?: XDmEvent[];
  includes?: { users?: XDmUser[]; media?: XDmMedia[] };
  meta?: { next_token?: string };
}

const EVENT_QUERY = {
  event_types: 'MessageCreate',
  'dm_event.fields': 'id,text,created_at,sender_id,dm_conversation_id,attachments',
  expansions: 'sender_id,participant_ids,attachments.media_keys',
  'user.fields': 'name,username',
  'media.fields': 'type,url,preview_image_url,variants',
  max_results: '100',
};
/** X answers at most 100 events a page; a sync reads this many pages. */
const MAX_PAGES = 5;
/** A one-to-one conversation's id is its two people's ids joined by a dash; a group's is one number. */
const ONE_TO_ONE = /^(\d+)-(\d+)$/;

/** The other person in a one-to-one conversation, or null for a group or someone else's. */
export function otherPersonOf(conversationId: string, ownId: string): string | null {
  const pair = ONE_TO_ONE.exec(conversationId);
  if (!pair) return null;
  if (pair[1] === ownId) return pair[2];
  return pair[2] === ownId ? pair[1] : null;
}

function attachmentOf(media: XDmMedia): { type: string; url: string } {
  if (media.type === 'photo') return { type: 'image', url: media.url ?? '' };
  const playable = (media.variants ?? []).filter((variant) => variant.content_type === 'video/mp4');
  playable.sort((a, b) => (b.bit_rate ?? 0) - (a.bit_rate ?? 0));
  return { type: 'video', url: playable[0]?.url ?? media.preview_image_url ?? '' };
}

interface XEvents {
  events: XDmEvent[];
  users: Map<string, XDmUser>;
  media: Map<string, XDmMedia>;
}

function keep(page: XDmPage, into: XEvents): void {
  into.events.push(...(page.data ?? []));
  for (const user of page.includes?.users ?? []) into.users.set(user.id, user);
  for (const item of page.includes?.media ?? []) into.media.set(item.media_key, item);
}

/** Pages of events, newest first, until one reaches back past `since` (or the cap), with the people and media they name. */
async function readEvents(account: SocialAccountHandle, path: string, since: Date): Promise<XEvents> {
  const read: XEvents = { events: [], users: new Map(), media: new Map() };
  let token = '';
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = withQuery(`${X_API}${path}`, { ...EVENT_QUERY, pagination_token: token });
    const res = await socialJson<XDmPage>(X_SERVICE, url, { headers: bearer(account.access_token) });
    keep(res, read);
    token = res.meta?.next_token ?? '';
    const oldest = read.events.at(-1)?.created_at;
    if (!token || !oldest || new Date(oldest).getTime() < since.getTime()) break;
  }
  return read;
}

function messageOf(event: XDmEvent, sentAt: Date, media: XEvents['media']): FetchedMessage {
  const attachments = (event.attachments?.media_keys ?? []).flatMap((key) => {
    const item = media.get(key);
    return item ? [attachmentOf(item)] : [];
  });
  return {
    external_id: event.id,
    from_id: event.sender_id ?? '',
    text: event.text ?? '',
    attachments: attachments.filter((attachment) => attachment.url),
    sent_at: sentAt,
  };
}

/** The events as the sync stores them: one conversation per person, each with its messages since `since`. */
async function conversationsOf(account: SocialAccountHandle, path: string, since: Date): Promise<FetchedConversation[]> {
  const { events, users, media } = await readEvents(account, path, since);
  const byPerson = new Map<string, FetchedConversation>();
  for (const event of events) {
    const sentAt = new Date(event.created_at ?? Date.now());
    const threadId = event.dm_conversation_id ?? '';
    const person = otherPersonOf(threadId, account.external_id);
    if (!person || sentAt.getTime() < since.getTime()) continue;
    const conversation = byPerson.get(person) ?? { external_thread_id: threadId, participant: users.get(person) ?? { id: person }, messages: [] };
    conversation.messages.push(messageOf(event, sentAt, media));
    byPerson.set(person, conversation);
  }
  return [...byPerson.values()];
}

export const recentXConversations = (account: SocialAccountHandle, since: Date) => conversationsOf(account, '/dm_events', since);

/** The conversation with one person, or null when there is none in the 30 days X keeps. */
export async function xConversationWith(account: SocialAccountHandle, userId: string): Promise<FetchedConversation | null> {
  const found = await conversationsOf(account, `/dm_conversations/with/${encodeURIComponent(userId)}/dm_events`, new Date(0));
  return found.find((conversation) => conversation.participant.id === userId) ?? null;
}

/** The person's name, username and picture. */
export async function xPerson(account: SocialAccountHandle, userId: string): Promise<ParticipantProfile> {
  const url = withQuery(`${X_API}/users/${encodeURIComponent(userId)}`, { 'user.fields': 'name,username,profile_image_url' });
  const { data } = await socialJson<{ data?: XDmUser & { profile_image_url?: string } }>(X_SERVICE, url, { headers: bearer(account.access_token) });
  return { username: data?.username ?? '', name: data?.name ?? '', avatar_url: data?.profile_image_url ?? '' };
}

/** Bytes go up in pieces of at most this size (X's own limit is 5 MB a piece). */
const CHUNK_BYTES = 4 * 1024 * 1024;
const STATUS_TRIES = 20;
const STATUS_WAIT_S = 3;

interface XUpload {
  data?: { id?: string; processing_info?: { state?: string; check_after_secs?: number; error?: { message?: string } } };
}

function categoryOf(type: string): string {
  if (type === 'image/gif') return 'dm_gif';
  return type.startsWith('video/') ? 'dm_video' : 'dm_image';
}

const pause = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** X processes a video after it is uploaded; the message may name it only once that has succeeded, asked again at most `triesLeft` times. */
async function waitUntilReady(account: SocialAccountHandle, mediaId: string, upload: XUpload, triesLeft = STATUS_TRIES): Promise<void> {
  const processing = upload.data?.processing_info;
  if (!processing || processing.state === 'succeeded') return;
  if (processing.state === 'failed') throw new SocialApiError(X_SERVICE, 400, processing.error?.message ?? 'the file could not be processed', false);
  if (triesLeft === 0) throw new SocialApiError(X_SERVICE, 504, 'the file is still being processed. Try again in a minute', false);
  await pause(processing.check_after_secs ?? STATUS_WAIT_S);
  const url = withQuery(`${X_API}/media/upload`, { command: 'STATUS', media_id: mediaId });
  await waitUntilReady(account, mediaId, await socialJson<XUpload>(X_SERVICE, url, { headers: bearer(account.access_token) }), triesLeft - 1);
}

/** Upload a file's bytes and resolve to the id a message names it by. */
async function uploadDmMedia(account: SocialAccountHandle, fileUrl: string): Promise<string> {
  const { bytes, type } = await downloadImage(X_SERVICE, fileUrl);
  const headers = bearer(account.access_token);
  const start = { media_type: type, total_bytes: bytes.byteLength, media_category: categoryOf(type) };
  const started = await postJson<XUpload>(X_SERVICE, `${X_API}/media/upload/initialize`, start, headers);
  const id = started.body.data?.id;
  if (!id) throw new SocialApiError(X_SERVICE, 502, 'the upload did not start', false);
  const segments = Array.from({ length: Math.ceil(bytes.byteLength / CHUNK_BYTES) }, (_, at) => bytes.slice(at * CHUNK_BYTES, (at + 1) * CHUNK_BYTES));
  await inSequence(segments, async (piece, at) => {
    const form = new FormData();
    form.append('segment_index', String(at));
    form.append('media', new Blob([piece], { type }), 'chunk');
    await socialFetch(X_SERVICE, `${X_API}/media/upload/${id}/append`, { method: 'POST', headers, body: form });
  });
  const done = await socialJson<XUpload>(X_SERVICE, `${X_API}/media/upload/${id}/finalize`, { method: 'POST', headers });
  await waitUntilReady(account, id, done);
  return id;
}

export async function sendXMessage(
  account: SocialAccountHandle,
  personId: string,
  message: { text: string; attachment?: { url: string } }
): Promise<{ external_id: string; recipient_id: string }> {
  const body = message.attachment ? { attachments: [{ media_id: await uploadDmMedia(account, message.attachment.url) }] } : { text: message.text };
  const url = `${X_API}/dm_conversations/with/${encodeURIComponent(personId)}/messages`;
  const { body: sent } = await postJson<{ data?: { dm_event_id?: string } }>(X_SERVICE, url, body, bearer(account.access_token));
  return { external_id: sent.data?.dm_event_id ?? '', recipient_id: personId };
}

/** Delete our own copy of a message; X refuses one the account did not send. */
export async function deleteXMessage(account: SocialAccountHandle, messageId: string): Promise<void> {
  await socialJson(X_SERVICE, `${X_API}/dm_events/${encodeURIComponent(messageId)}`, { method: 'DELETE', headers: bearer(account.access_token) });
}
