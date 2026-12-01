import type { SocialChatLink, SocialMessage } from '../../inbox-page/dm.queries';

/** What a chat's messages shared: their tracked links, files and places, the latest first. */

export interface SharedLink extends SocialChatLink {
  /** A message that carries it: where its clicks are opened from. */
  messageId: string;
}

export interface SharedFile {
  key: string;
  type: string;
  url: string;
  name: string;
  ours: boolean;
  at: string | null;
}

export interface SharedPlace {
  key: string;
  latitude: number;
  longitude: number;
  label: string;
}

const latestFirst = (messages: readonly SocialMessage[]): SocialMessage[] => [...messages].reverse().filter((message) => message.deleted_at === null);

/** Each tracked link once: sent twice, it still counts on one. */
export function sharedLinks(messages: readonly SocialMessage[]): SharedLink[] {
  const byId = new Map<string, SharedLink>();
  for (const message of latestFirst(messages)) {
    for (const link of message.links) {
      if (!byId.has(link.id)) byId.set(link.id, { ...link, messageId: message.id });
    }
  }
  return [...byId.values()];
}

export const sharedFiles = (messages: readonly SocialMessage[]): SharedFile[] =>
  latestFirst(messages).flatMap((message) =>
    message.attachments
      .filter((file) => file.url !== '')
      .map((file, at) => ({ ...file, key: `${message.id}:${at}`, ours: message.direction === 'OUT', at: message.sent_at }))
  );

export const sharedPlaces = (messages: readonly SocialMessage[]): SharedPlace[] =>
  latestFirst(messages).flatMap((message) => (message.location ? [{ key: message.id, ...message.location }] : []));

/** A picture the pane can show where it is; anything else is a link. */
export const isPicture = ({ type }: Pick<SharedFile, 'type'>): boolean => type === 'image' || type === 'sticker' || type.startsWith('image/');
