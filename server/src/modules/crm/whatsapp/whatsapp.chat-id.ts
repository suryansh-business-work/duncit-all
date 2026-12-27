import { normalizePhone } from './whatsapp.phone';

/**
 * What a WhatsApp chat identifier names. A person can be named by their number or their JID, a group
 * by its `@g.us` JID, a person who hides their number by a privacy id (`@lid`), a channel by its
 * `@newsletter` JID. A community is a group with a flag, so its id is a group id: only the group's
 * own details say it is a community.
 */
export type WaChatKind = 'PERSON' | 'LID' | 'GROUP' | 'CHANNEL' | 'STATUS' | 'BROADCAST';

export interface WaChatRef {
  /** The JID the gateway takes. */
  jid: string;
  kind: WaChatKind;
  /** Digits of a person's number; null for groups, channels and privacy ids. */
  phone: string | null;
}

const SUFFIX_KIND: ReadonlyArray<[string, WaChatKind]> = [
  ['@c.us', 'PERSON'],
  ['@s.whatsapp.net', 'PERSON'],
  ['@g.us', 'GROUP'],
  ['@lid', 'LID'],
  ['@newsletter', 'CHANNEL'],
  ['@broadcast', 'BROADCAST'],
];

/** The user part of a JID: digits, letters, dots, hyphens (old groups are `<phone>-<time>`), colons for a device. */
const JID_USER = /^[0-9A-Za-z][0-9A-Za-z.:_-]{0,63}$/;
const STATUS_JID = 'status@broadcast';

/** The chat a value names, or null when it names none. Never guesses: a value with an unknown suffix is refused. */
export function parseChatId(raw: string | null | undefined): WaChatRef | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  if (value.toLowerCase() === STATUS_JID) return { jid: STATUS_JID, kind: 'STATUS', phone: null };
  const at = value.lastIndexOf('@');
  if (at === -1) {
    const { valid, phone } = normalizePhone(value);
    return valid ? { jid: `${phone}@c.us`, kind: 'PERSON', phone } : null;
  }
  const user = value.slice(0, at);
  const suffix = value.slice(at).toLowerCase();
  const kind = SUFFIX_KIND.find(([s]) => s === suffix)?.[1];
  if (!kind || !JID_USER.test(user)) return null;
  if (kind !== 'PERSON') return { jid: `${user}${suffix}`, kind, phone: null };
  const { valid, phone } = normalizePhone(user.split(':')[0]);
  return valid ? { jid: `${phone}@c.us`, kind, phone } : null;
}

/** The words a refusal uses, so every surface explains the same accepted forms. */
export const CHAT_ID_HELP =
  'Name the chat by a phone number with country code, or by its WhatsApp id: <number>@c.us for a person, <id>@g.us for a group or community, <id>@lid for a person who hides their number, <id>@newsletter for a channel.';

/** The same words for an argument that takes only some kinds of chat, so it never names a form it would refuse. */
const KIND_FORMS: Partial<Record<WaChatKind, string>> = {
  PERSON: 'a phone number with country code or <number>@c.us for a person',
  GROUP: '<id>@g.us for a group or community',
  LID: '<id>@lid for a person who hides their number',
  CHANNEL: '<id>@newsletter for a channel',
};
export const chatIdHelpFor = (kinds: readonly WaChatKind[]): string => `Give ${kinds.map((kind) => KIND_FORMS[kind]).join(', or ')}.`;

export const isGroupJid = (raw: string | null | undefined): boolean => parseChatId(raw)?.kind === 'GROUP';
