import { describe, expect, it } from 'vitest';
import { chatLastLine, clubChatLine, podChatLine, type ChatLineTranslate } from '../src/chat-last-line';

const COPY: Record<string, string> = {
  'mweb.chat.lastPhoto': 'Photo',
  'mweb.chat.lastSticker': 'Sticker',
  'mweb.chat.noMessagesYet': 'No messages yet. Say hello!',
  'mweb.chat.clubChat': 'Club chat',
};
const t: ChatLineTranslate = (key, options) =>
  key === 'mweb.chat.lastLineBy' ? `${options?.vars?.name}: ${options?.vars?.line}` : (COPY[key] ?? key);

const at = '2026-05-01T10:00:00Z';

describe('chat last line', () => {
  it('names the sender by first name and words a photo or sticker', () => {
    const text = { last_message_at: at, last_message_type: 'TEXT', last_message_preview: 'See you at 5!' };
    expect(chatLastLine({ ...text, last_message_sender: 'Neha Rao' }, t)).toBe('Neha: See you at 5!');
    expect(chatLastLine({ last_message_at: at, last_message_type: 'IMAGE', last_message_sender: 'Rohan' }, t)).toBe(
      'Rohan: Photo'
    );
    expect(chatLastLine({ last_message_at: at, last_message_type: 'STICKER', last_message_sender: 'Sana K' }, t)).toBe(
      'Sana: Sticker'
    );
  });

  it('shows the words alone without a sender, and nothing without words', () => {
    expect(chatLastLine({ last_message_at: at, last_message_type: 'SYSTEM', last_message_preview: 'Welcome' }, t)).toBe(
      'Welcome'
    );
    expect(chatLastLine({ last_message_at: at, last_message_type: 'TEXT', last_message_sender: 'Neha' }, t)).toBe('');
    expect(chatLastLine({ last_message_preview: 'ignored' }, t)).toBe('');
  });

  it('words an empty pod room and prefixes a club room', () => {
    const line = { last_message_at: at, last_message_preview: 'New batch open', last_message_sender: 'Neha' };
    expect(podChatLine({}, t)).toBe('No messages yet. Say hello!');
    expect(podChatLine(line, t)).toBe('Neha: New batch open');
    expect(clubChatLine({}, t)).toBe('No messages yet. Say hello!');
    expect(clubChatLine(line, t)).toBe('Club chat · Neha: New batch open');
    expect(clubChatLine({ last_message_at: at }, t)).toBe('Club chat');
  });
});
