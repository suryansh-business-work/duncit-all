import { CHAT_ID_HELP, isGroupJid, parseChatId } from '../../whatsapp.chat-id';

/** How every Duncit WhatsApp tool reads the chat a value names. */
describe('parseChatId — people', () => {
  it('turns a bare number into a person JID, digits only', () => {
    expect(parseChatId('+91 98111 12222')).toEqual({ jid: '919811112222@c.us', kind: 'PERSON', phone: '919811112222' });
  });

  it('refuses a bare value that is not a phone number', () => {
    expect(parseChatId('12345')).toBeNull();
    expect(parseChatId('hello')).toBeNull();
  });

  it('reads both person suffixes, and drops a device part, into the @c.us form', () => {
    expect(parseChatId('919811112222@c.us')).toEqual({ jid: '919811112222@c.us', kind: 'PERSON', phone: '919811112222' });
    expect(parseChatId('919811112222:12@s.whatsapp.net')).toEqual({ jid: '919811112222@c.us', kind: 'PERSON', phone: '919811112222' });
  });

  it('refuses a person JID whose number is not valid', () => {
    expect(parseChatId('1234@c.us')).toBeNull();
    expect(parseChatId('1111111111@c.us')).toBeNull();
  });
});

describe('parseChatId — groups, privacy ids, channels, status', () => {
  it('names a group (old and new forms) with the suffix in lower case and no phone', () => {
    expect(parseChatId('120363012345678901@G.US')).toEqual({ jid: '120363012345678901@g.us', kind: 'GROUP', phone: null });
    expect(parseChatId('919811112222-1600000000@g.us')).toEqual({ jid: '919811112222-1600000000@g.us', kind: 'GROUP', phone: null });
  });

  it('names a privacy id, a channel and a broadcast list', () => {
    expect(parseChatId('987654321@lid')).toEqual({ jid: '987654321@lid', kind: 'LID', phone: null });
    expect(parseChatId('120363999@newsletter')).toEqual({ jid: '120363999@newsletter', kind: 'CHANNEL', phone: null });
    expect(parseChatId('1700000000@broadcast')).toEqual({ jid: '1700000000@broadcast', kind: 'BROADCAST', phone: null });
  });

  it('knows the status feed in any case, trimmed', () => {
    expect(parseChatId('  Status@Broadcast ')).toEqual({ jid: 'status@broadcast', kind: 'STATUS', phone: null });
  });
});

describe('parseChatId — what it never guesses', () => {
  it('answers null for nothing at all', () => {
    expect(parseChatId(null)).toBeNull();
    expect(parseChatId(undefined)).toBeNull();
    expect(parseChatId('   ')).toBeNull();
  });

  it('refuses an unknown suffix and a user part with characters a JID cannot have', () => {
    expect(parseChatId('919811112222@example.com')).toBeNull();
    expect(parseChatId('@g.us')).toBeNull();
    expect(parseChatId('a b@g.us')).toBeNull();
    expect(parseChatId(`${'1'.repeat(70)}@g.us`)).toBeNull();
  });
});

describe('isGroupJid', () => {
  it('is true for a group id only', () => {
    expect(['120363@g.us', '919811112222@c.us', '9@lid', '1@newsletter', null, 'nope'].map(isGroupJid)).toEqual([true, false, false, false, false, false]);
  });
});

describe('CHAT_ID_HELP', () => {
  it('names every accepted form', () => {
    for (const form of ['@c.us', '@g.us', '@lid', '@newsletter', 'phone number']) expect(CHAT_ID_HELP).toContain(form);
  });
});
