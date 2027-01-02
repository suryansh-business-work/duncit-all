/** The newest line of a chat room, as a chat list previews it — mWeb and the
 * app word it the same way. */

export interface ChatLastMessage {
  last_message_at?: string | null;
  last_message_type?: string | null;
  last_message_preview?: string | null;
  last_message_sender?: string | null;
}

export type ChatLineTranslate = (key: string, options?: { vars?: Record<string, string> }) => string;

const lineBody = (room: ChatLastMessage, t: ChatLineTranslate): string => {
  if (room.last_message_type === 'IMAGE') return t('mweb.chat.lastPhoto');
  if (room.last_message_type === 'STICKER') return t('mweb.chat.lastSticker');
  return room.last_message_preview ?? '';
};

/** "Neha: See you at 5!" — the sender's first name, then the words (a photo or
 * sticker by name). Empty when the room has nothing to preview. */
export function chatLastLine(room: ChatLastMessage, t: ChatLineTranslate): string {
  if (!room.last_message_at) return '';
  const line = lineBody(room, t);
  const name = room.last_message_sender?.trim().split(/\s+/)[0];
  return line && name ? t('mweb.chat.lastLineBy', { vars: { name, line } }) : line;
}

/** A pod room's line: the last message, or an invitation to write the first. */
export function podChatLine(room: ChatLastMessage, t: ChatLineTranslate): string {
  return room.last_message_at ? chatLastLine(room, t) : t('mweb.chat.noMessagesYet');
}

/** A club room's line: "Club chat · Neha: New batch open". */
export function clubChatLine(room: ChatLastMessage, t: ChatLineTranslate): string {
  if (!room.last_message_at) return t('mweb.chat.noMessagesYet');
  return [t('mweb.chat.clubChat'), chatLastLine(room, t)].filter(Boolean).join(' · ');
}
