import { fromCrm, fromLive, fromStore, isoTime, type CrmMessageRow } from '../../openwa.history-map';

/** One message in the shape every history answer uses, whichever source it was read from. */
describe('isoTime', () => {
  it('reads epoch seconds and epoch milliseconds as ISO 8601 UTC', () => {
    expect(isoTime(1_790_000_000)).toBe('2026-09-21T14:13:20.000Z');
    expect(isoTime(1_790_000_000_000)).toBe('2026-09-21T14:13:20.000Z');
  });

  it('is null for a time it cannot read', () => {
    expect([0, -5, Number.NaN, Number.POSITIVE_INFINITY, '1790000000', null, undefined].map(isoTime)).toEqual([null, null, null, null, null, null, null]);
  });
});

describe('fromLive', () => {
  it('maps a received message with its sender, quote, mentions and media', () => {
    expect(
      fromLive(
        {
          id: 'in1',
          chatId: '120363@g.us',
          from: '120363@g.us',
          author: '919811112222@c.us',
          contact: { name: 'Asha', number: '919811112222' },
          type: 'image',
          body: 'Look',
          timestamp: 1_790_000_000,
          quotedMessage: { id: 'q1', body: 'q'.repeat(600) },
          mentionedIds: ['1@c.us', 5],
          isForwarded: true,
          media: { mimetype: 'image/jpeg', filename: 'a.jpg', sizeBytes: 1200 },
        },
        'ignored@g.us'
      )
    ).toEqual({
      id: 'in1',
      chat_id: '120363@g.us',
      direction: 'IN',
      sender_id: '919811112222@c.us',
      sender_name: 'Asha',
      sender_phone: '919811112222',
      type: 'image',
      text: 'Look',
      timestamp: '2026-09-21T14:13:20.000Z',
      quoted_id: 'q1',
      quoted_text: 'q'.repeat(500),
      mentions: ['1@c.us'],
      forwarded: true,
      has_media: true,
      media_mime_type: 'image/jpeg',
      media_file_name: 'a.jpg',
      media_size_bytes: 1200,
      delivery_status: null,
      reactions: [],
    });
  });

  it('fills what a bare row leaves out: the chat asked for, no sender name, unknown type, empty text', () => {
    expect(fromLive('not a row', '919811112222@c.us')).toMatchObject({
      id: '',
      chat_id: '919811112222@c.us',
      direction: 'IN',
      sender_id: null,
      sender_name: null,
      sender_phone: null,
      type: 'unknown',
      text: '',
      timestamp: null,
      quoted_id: null,
      quoted_text: null,
      mentions: [],
      forwarded: false,
      has_media: false,
      media_size_bytes: null,
    });
  });

  it('gives a message sent from the account no sender, and takes a pushed name or the sender’s number', () => {
    expect(fromLive({ id: 'o1', fromMe: true, from: '919800000000@c.us' }, 'c')).toMatchObject({ direction: 'OUT', sender_id: null });
    expect(fromLive({ id: 'i1', from: '919811112222@c.us', contact: { pushName: 'asha' } }, 'c')).toMatchObject({
      sender_name: 'asha',
      sender_phone: '919811112222',
    });
    expect(fromLive({ id: 'i2', from: '98765@lid', senderPhone: '919833334444' }, 'c').sender_phone).toBe('919833334444');
    expect(fromLive({ id: 'i3', from: '98765@lid' }, 'c').sender_phone).toBeNull();
  });

  it('cuts a long text', () => {
    expect(fromLive({ body: 'x'.repeat(5_000) }, 'c').text).toHaveLength(4_000);
  });
});

describe('fromStore', () => {
  it('maps an outgoing stored message with its status and no sender', () => {
    expect(
      fromStore({ waMessageId: 'w1', id: 'db1', chatId: '919811112222@c.us', direction: 'outgoing', from: 'me', type: 'chat', body: 'Hi', timestamp: 1_790_000_000_000, status: 'read' })
    ).toMatchObject({ id: 'w1', chat_id: '919811112222@c.us', direction: 'OUT', sender_id: null, delivery_status: 'read', has_media: false, timestamp: '2026-09-21T14:13:20.000Z' });
  });

  it('maps an incoming group message with the name, quote and mentions in its metadata', () => {
    expect(
      fromStore({
        id: 'db2',
        chatId: '120363@g.us',
        direction: 'incoming',
        author: '919811112222@c.us',
        mediaMimetype: 'image/png',
        metadata: { pushName: 'Asha', quotedMessage: { id: 'q', body: 'earlier' }, mentionedIds: ['a@c.us', 1], isForwarded: true },
      })
    ).toMatchObject({
      id: 'db2',
      direction: 'IN',
      sender_id: '919811112222@c.us',
      sender_name: 'Asha',
      sender_phone: '919811112222',
      quoted_id: 'q',
      quoted_text: 'earlier',
      mentions: ['a@c.us'],
      forwarded: true,
      has_media: true,
      media_mime_type: 'image/png',
      media_file_name: null,
    });
  });

  it('knows a file by its stored path too, and fills the gaps of a bare row', () => {
    expect(fromStore({ from: '919811112222@c.us', mediaPath: '/data/a.jpg', metadata: { senderName: 'Ravi' } })).toMatchObject({
      id: '',
      chat_id: '',
      sender_id: '919811112222@c.us',
      sender_name: 'Ravi',
      has_media: true,
      type: 'unknown',
      text: '',
      mentions: [],
      delivery_status: null,
    });
    expect(fromStore(null)).toMatchObject({ id: '', direction: 'IN', sender_id: null, has_media: false });
  });
});

describe('fromCrm', () => {
  const row: CrmMessageRow = {
    gateway_message_id: 'g1',
    chat_jid: '919811112222@c.us',
    phone: '919811112222',
    direction: 'IN',
    kind: 'IMAGE',
    text: 'Photo',
    has_media: true,
    mime_type: 'image/jpeg',
    file_name: 'p.jpg',
    status: 'RECEIVED',
    sent_at: new Date('2026-11-01T10:00:00Z'),
  };

  it('maps a received message with its sender, kind and status in lower case', () => {
    expect(fromCrm(row)).toMatchObject({
      id: 'g1',
      chat_id: '919811112222@c.us',
      direction: 'IN',
      sender_id: '919811112222@c.us',
      sender_name: null,
      sender_phone: '919811112222',
      type: 'image',
      timestamp: '2026-11-01T10:00:00.000Z',
      has_media: true,
      media_mime_type: 'image/jpeg',
      media_file_name: 'p.jpg',
      delivery_status: 'received',
    });
  });

  it('maps a sent group message under the group, named by who sent it', () => {
    expect(fromCrm({ ...row, direction: 'OUT', group_jid: '120363@g.us', sent_by_name: 'Agent', status: 'SENT' })).toMatchObject({
      chat_id: '120363@g.us',
      sender_id: null,
      sender_name: 'Agent',
      sender_phone: null,
      delivery_status: 'sent',
    });
  });

  it('fills what an old row leaves out', () => {
    const bare: CrmMessageRow = { chat_jid: 'c@c.us', phone: '1', direction: 'OUT', kind: 'TEXT', text: 't'.repeat(4_500), status: 'SENT', sent_at: new Date(0) };
    expect(fromCrm(bare)).toMatchObject({ id: '', sender_name: null, has_media: false, media_mime_type: null, media_file_name: null, text: 't'.repeat(4_000) });
    expect(fromCrm({ ...bare, gateway_message_id: null, has_media: null, mime_type: null, file_name: null, group_jid: null, sent_by_name: null })).toMatchObject({
      id: '',
      chat_id: 'c@c.us',
      sender_name: null,
    });
  });
});
