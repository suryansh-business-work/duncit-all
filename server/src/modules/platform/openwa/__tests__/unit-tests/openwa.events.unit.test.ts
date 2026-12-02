import { createHmac } from 'node:crypto';
import { EVENT_DATA_MAX, OPENWA_EVENTS, chatOf, eventNames, messageOf, parsePayload, storedData, validSignature } from '../../openwa.events';

/** Reading a webhook delivery: its signature, its body, the chat and message it is about, what is kept. */
const SECRET = 'webhook-secret';
const body = Buffer.from('{"event":"message.received"}');
const sign = (bytes: Buffer, secret = SECRET) => `sha256=${createHmac('sha256', secret).update(bytes).digest('hex')}`;

describe('validSignature', () => {
  it('accepts the HMAC of exactly these bytes with the server’s secret', () => {
    expect(validSignature(body, sign(body), SECRET)).toBe(true);
  });

  it('refuses another secret, other bytes, a cut signature and a header without the scheme', () => {
    expect(validSignature(body, sign(body, 'other'), SECRET)).toBe(false);
    expect(validSignature(Buffer.from('{}'), sign(body), SECRET)).toBe(false);
    expect(validSignature(body, sign(body).slice(0, -2), SECRET)).toBe(false);
    expect(validSignature(body, sign(body).replace('sha256=', ''), SECRET)).toBe(false);
  });

  it('refuses everything while the server has no secret', () => {
    expect(validSignature(body, sign(body, ''), '')).toBe(false);
  });
});

describe('parsePayload', () => {
  it('reads a delivery with an event and a session', () => {
    expect(parsePayload('{"event":"message.ack","sessionId":"s1","data":{"status":"read"}}')).toEqual({ event: 'message.ack', sessionId: 's1', data: { status: 'read' } });
  });

  it('is null for text that is not JSON, not an object, or misses the event or session', () => {
    expect(['not json', 'null', '7', '{"sessionId":"s1"}', '{"event":"x","sessionId":3}'].map(parsePayload)).toEqual([null, null, null, null, null]);
  });
});

describe('chatOf', () => {
  it('reads the chat by the fields each event family uses, in order', () => {
    expect(chatOf({ chatId: 'a@c.us', chat: { id: 'b@c.us' } })).toBe('a@c.us');
    expect(chatOf({ chat: { id: 'b@g.us' }, groupId: 'c@g.us' })).toBe('b@g.us');
    expect(chatOf({ chat: 'not an object', groupId: 'c@g.us' })).toBe('c@g.us');
    expect(chatOf({ from: 'd@c.us', to: 'e@c.us' })).toBe('d@c.us');
    expect(chatOf({ fromMe: true, from: 'd@c.us', to: 'e@c.us' })).toBe('e@c.us');
  });

  it('is null when no field names a chat, and cuts an overlong one', () => {
    expect(chatOf({ chatId: '', from: 5 })).toBeNull();
    expect(chatOf({})).toBeNull();
    expect(chatOf({ chatId: 'x'.repeat(300) })).toHaveLength(200);
  });
});

describe('messageOf', () => {
  it('reads the message of a message event or a poll vote', () => {
    expect(messageOf('message.ack', { messageId: 'm1', id: 'other' })).toBe('m1');
    expect(messageOf('message.received', { id: 'm2' })).toBe('m2');
    expect(messageOf('poll.vote', { messageId: 'm3' })).toBe('m3');
  });

  it('is null for other events, or when none is named', () => {
    expect(messageOf('group.join', { messageId: 'm1' })).toBeNull();
    expect(messageOf('message.revoked', {})).toBeNull();
  });
});

describe('storedData', () => {
  it('keeps the data as JSON, credentials out; nothing becomes an empty object', () => {
    expect(storedData({ body: 'Hi', token: 't' })).toBe('{"body":"Hi","token":"[redacted]"}');
    expect(storedData(undefined)).toBe('{}');
  });

  it('keeps only the plain fields of oversized data, marked truncated', () => {
    const data = { body: 'Hi', count: 2, seen: true, quoted: null, rows: Array.from({ length: 300 }, () => 'r'.repeat(100)) };
    expect(JSON.parse(storedData(data))).toEqual({ body: 'Hi', count: 2, seen: true, quoted: null, truncated: true });
  });

  it('never keeps more than the limit, even of plain fields', () => {
    const data = Object.fromEntries(Array.from({ length: 6 }, (_v, i) => [`f${i}`, 'x'.repeat(3_999)]));
    expect(storedData(data)).toHaveLength(EVENT_DATA_MAX);
  });
});

describe('eventNames', () => {
  it('reads one event by name', () => {
    expect(eventNames('message.ack')).toEqual(['message.ack']);
  });

  it('reads a family as every event in it', () => {
    expect(eventNames('group.*')).toEqual(['group.join', 'group.leave', 'group.update', 'group.join_request']);
    expect(eventNames('message.*')).toEqual(OPENWA_EVENTS.filter((name) => name.startsWith('message.')));
  });

  it('is null for an unknown event or family', () => {
    expect(eventNames('message.nope')).toBeNull();
    expect(eventNames('nope.*')).toBeNull();
  });
});
