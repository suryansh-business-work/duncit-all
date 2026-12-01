import { GraphQLError } from 'graphql';
import { checkAttachment } from './social.chat.channels';
import { trackLinks, type TrackedLink } from './social.chat.links';
import type { OutgoingAttachment } from './providers/meta.messaging';
import type { SocialConversationDoc } from './social.conversation.model';
import type { SocialChatAttachmentKind, SocialPlatform } from './social.types';
import { DM_LIMIT } from './social.window';

/**
 * What one send into a chat carries: words, one file (social.chat.channels.ts
 * says which a network takes) or a place, or any of them together. Each goes
 * as a message of its own, file first, because Meta takes one thing a message;
 * a place goes as a map link, which every network shows. Links in the words
 * go out tracked (social.chat.links.ts).
 */
export interface ChatLocation {
  latitude: number;
  longitude: number;
  label?: string | null;
}

/** What a person sends in one go. */
export interface ChatContent {
  text?: string | null;
  attachment?: { kind: SocialChatAttachmentKind; url: string; name?: string | null } | null;
  location?: ChatLocation | null;
}

/** One message as it goes to the network and is kept. */
export interface ChatPart {
  text: string;
  attachment: OutgoingAttachment | null;
  attachmentName: string;
  links: TrackedLink[];
  location: { latitude: number; longitude: number; label: string } | null;
}

const ATTACHMENT_TYPE = { IMAGE: 'image', VIDEO: 'video', AUDIO: 'audio', FILE: 'file' } as const;
const MAX_PLACE_LABEL = 200;
const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

function bad(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

/** The longest message a network takes; a conversation exists only on one that takes any. */
export const limitOf = (platform: SocialPlatform): number => DM_LIMIT[platform] ?? 1000;

const trimmed = (value: string | null | undefined): string => value?.trim() ?? '';
const tooLong = (text: string, platform: SocialPlatform): boolean => [...text].length > limitOf(platform);

/** The (trimmed) message has words and fits the network it goes to; checked before anything reaches Meta. */
export function checkDmText(text: string, platform: SocialPlatform): void {
  if (!text) bad('Write the message first.');
  if (tooLong(text, platform)) bad(`A message on ${platform} is at most ${limitOf(platform)} characters.`);
}

const inRange = (value: number, limit: number): boolean => Number.isFinite(value) && Math.abs(value) <= limit;

/** A place on the map, with a short name at most. */
function checkLocation(place: ChatLocation): void {
  if (!inRange(place.latitude, MAX_LATITUDE) || !inRange(place.longitude, MAX_LONGITUDE)) bad('The location is not a place on the map.');
  if (trimmed(place.label).length > MAX_PLACE_LABEL) bad(`Name the place in at most ${MAX_PLACE_LABEL} characters.`);
}

/** Everything asked for is there and fits the network, before anything reaches it. */
export function checkContent(content: ChatContent, platform: SocialPlatform): void {
  if (content.attachment) checkAttachment(platform, content.attachment);
  if (content.location) checkLocation(content.location);
  const text = trimmed(content.text);
  const others = Boolean(content.attachment || content.location);
  if (text || !others) checkDmText(text, platform);
}

const mapUrl = (place: ChatLocation): string => `https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}`;

/** The words with their links tracked, or as typed when the short links would not fit. */
async function trackedText(text: string, conversation: SocialConversationDoc, userId: string | null): Promise<Pick<ChatPart, 'text' | 'links'>> {
  const tracked = await trackLinks(text, conversation, userId);
  return tooLong(tracked.text, conversation.platform) ? { text, links: [] } : tracked;
}

const part = (over: Partial<ChatPart>): ChatPart => ({ text: '', attachment: null, attachmentName: '', links: [], location: null, ...over });

async function placePart(place: ChatLocation, conversation: SocialConversationDoc, userId: string | null): Promise<ChatPart> {
  const label = trimmed(place.label);
  const words = [label, mapUrl(place)].filter(Boolean).join('\n');
  const tracked = await trackedText(words, conversation, userId);
  return part({ ...tracked, location: { latitude: place.latitude, longitude: place.longitude, label } });
}

/** The messages a send becomes, in the order they go: the file, the words, the place. */
export async function partsOf(content: ChatContent, conversation: SocialConversationDoc, userId: string | null): Promise<ChatPart[]> {
  const parts: ChatPart[] = [];
  const { attachment, location } = content;
  const text = trimmed(content.text);
  if (attachment) parts.push(part({ attachment: { type: ATTACHMENT_TYPE[attachment.kind], url: attachment.url }, attachmentName: trimmed(attachment.name) }));
  if (text) parts.push(part(await trackedText(text, conversation, userId)));
  if (location) parts.push(await placePart(location, conversation, userId));
  return parts;
}
