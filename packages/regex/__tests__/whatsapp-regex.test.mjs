import { describe, expect, it } from 'vitest';
import { WHATSAPP_CHAT_ID, isWhatsappChatId } from '../regex.mjs';

describe('WHATSAPP_CHAT_ID', () => {
  it('takes a full number with country code, with or without a leading +', () => {
    for (const id of ['919812345678', '+919812345678', '14155552671', `1${'2'.repeat(14)}`]) expect(isWhatsappChatId(id)).toBe(true);
  });

  it('takes every JID suffix the gateway accepts, in any case', () => {
    const ids = [
      '919812345678@c.us',
      '919812345678@s.whatsapp.net',
      '120363025555555555@g.us',
      '919812345678-1612345678@g.us',
      '123456789012345@lid',
      '120363000000000000@newsletter',
      'status@broadcast',
      '919812345678:12@c.us',
      '120363025555555555@G.US',
    ];
    for (const id of ids) expect(isWhatsappChatId(id)).toBe(true);
  });

  it('refuses a short or zero-led number, an unknown suffix, spaces, a second @ and an empty value', () => {
    const ids = ['9812345', '0919812345678', '++919812345678', '91 98123 45678', '919812345678@gmail.com', '@g.us', '-abc@g.us', 'a@b@g.us', `a${'1'.repeat(64)}@g.us`, ''];
    for (const id of ids) expect(isWhatsappChatId(id)).toBe(false);
  });

  it('carries no global flag, so the same pattern answers twice alike', () => {
    expect(WHATSAPP_CHAT_ID.global).toBe(false);
    expect(WHATSAPP_CHAT_ID.test('919812345678@c.us')).toBe(true);
    expect(WHATSAPP_CHAT_ID.test('919812345678@c.us')).toBe(true);
  });
});
