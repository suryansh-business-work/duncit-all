/**
 * Reading a delivery receipt out of whatever AiSensy posts. Nothing is ever
 * invented: a missing field stays empty, and a post without both a status word
 * and a message id is not a receipt.
 */
import { momentOf, parseDeliveryReceipt } from '../../delivery.receipt';

const SECONDS = '1764936000';
const AT = new Date(1_764_936_000_000);

describe('momentOf', () => {
  it('reads unix seconds, unix milliseconds and ISO dates', () => {
    expect(momentOf(SECONDS)).toEqual(AT);
    expect(momentOf('1764936000000')).toEqual(AT);
    expect(momentOf('2026-12-05T12:00:00.000Z')).toEqual(new Date('2026-12-05T12:00:00.000Z'));
  });

  it('is null for nothing, words, and numbers no date can hold', () => {
    expect(momentOf('')).toBeNull();
    expect(momentOf('soon')).toBeNull();
    expect(momentOf('99999999999999999999')).toBeNull();
  });
});

describe('parseDeliveryReceipt', () => {
  it('reads AiSensy’s flat receipt, with its time from a plain timestamp', () => {
    expect(parseDeliveryReceipt({ status: 'delivered', messageId: 'm1', timestamp: SECONDS })).toEqual({
      message_id: 'm1',
      wamid: '',
      state: 'DELIVERED',
      provider_status: 'delivered',
      at: AT,
      failure_code: '',
      failure_reason: '',
      event_id: '',
    });
  });

  it('prefers a time named for the status over a plain timestamp, and reads a numeric one', () => {
    expect(parseDeliveryReceipt({ status: 'READ', msgId: 'm1', read_at: '2026-12-01T10:00:00Z', timestamp: SECONDS })?.at).toEqual(new Date('2026-12-01T10:00:00Z'));
    expect(parseDeliveryReceipt({ deliveryStatus: 'Seen', message_id: 'm1', seenAt: 1_764_936_000 })).toMatchObject({ state: 'READ', at: AT });
    expect(parseDeliveryReceipt({ status: 'READ', messageId: 'm1', updatedAt: 'not a time' })?.at).toBeNull();
  });

  it('reads a receipt nested inside AiSensy’s envelope, and keeps the post’s own id', () => {
    const body = { event_id: 'ev-9', topic: 'message.status.updated', data: { message: { message_status: 'READ', submitted_message_id: 'm2' } } };
    expect(parseDeliveryReceipt(body)).toMatchObject({ message_id: 'm2', state: 'READ', event_id: 'ev-9' });
    expect(parseDeliveryReceipt({ webhookId: 'w-1', data: { status: 'SENT', messageId: 'm3' } })).toMatchObject({ state: 'SENT', event_id: 'w-1' });
  });

  it('reads Meta’s status object: its id is the wamid, and it stands in for the message id', () => {
    const value = {
      statuses: [
        {
          id: 'wamid.HBgM',
          status: 'failed',
          timestamp: SECONDS,
          errors: [{ code: 131026, title: 'Message undeliverable', error_data: { details: 'Unable to deliver message' } }],
        },
      ],
    };
    expect(parseDeliveryReceipt({ value })).toEqual({
      message_id: 'wamid.HBgM',
      wamid: 'wamid.HBgM',
      state: 'FAILED',
      provider_status: 'failed',
      at: AT,
      failure_code: '131026',
      failure_reason: 'Unable to deliver message',
      event_id: '',
    });
  });

  it('keeps AiSensy’s id and Meta’s side by side when the post carries both', () => {
    expect(parseDeliveryReceipt({ status: 'DELIVERED', submittedMessageId: 'as-1', whatsapp_message_id: 'wamid.X' })).toMatchObject({ message_id: 'as-1', wamid: 'wamid.X' });
  });

  it('reads a failure from AiSensy’s failureResponse, Meta’s errors, a nested error or flat fields', () => {
    expect(parseDeliveryReceipt({ status: 'FAILED', messageId: 'm', failureResponse: { code: '131049', reason: 'Healthy ecosystem' } })).toMatchObject({
      failure_code: '131049',
      failure_reason: 'Healthy ecosystem',
    });
    expect(parseDeliveryReceipt({ status: 'FAILED', messageId: 'm', error: { message: 'Template paused' } })).toMatchObject({ failure_code: '', failure_reason: 'Template paused' });
    expect(parseDeliveryReceipt({ status: 'UNDELIVERED', messageId: 'm', failedReason: 'Number not on WhatsApp', errorCode: 131026 })).toMatchObject({
      state: 'FAILED',
      failure_code: '131026',
      failure_reason: 'Number not on WhatsApp',
    });
    expect(parseDeliveryReceipt({ status: 'REJECTED', messageId: 'm', error: ' Spam ' })).toMatchObject({ state: 'REJECTED', failure_reason: 'Spam' });
    expect(parseDeliveryReceipt({ status: 'EXPIRED', messageId: 'm', errors: [{}, { title: 'TTL passed' }] })).toMatchObject({ state: 'EXPIRED', failure_reason: 'TTL passed' });
    expect(parseDeliveryReceipt({ status: 'FAILED', messageId: 'm', errors: 'not a list', failure: { nothing: true } })).toMatchObject({ failure_code: '', failure_reason: '' });
  });

  it('never reads a failure off a receipt that did not fail', () => {
    expect(parseDeliveryReceipt({ status: 'DELIVERED', messageId: 'm', reason: 'stale text', errorCode: 1 })).toMatchObject({ failure_code: '', failure_reason: '' });
  });

  it('is no receipt without a status word it knows, or without an id', () => {
    expect(parseDeliveryReceipt({ status: 'submitted', messageId: 'm' })).toBeNull();
    expect(parseDeliveryReceipt({ status: 'READ' })).toBeNull();
    expect(parseDeliveryReceipt({ status: 'READ', id: 'not-a-wamid' })).toBeNull();
    expect(parseDeliveryReceipt({ status: 'READ', messageId: '   ' })).toBeNull();
  });

  it('finds a receipt in a list, at the top or inside', () => {
    expect(parseDeliveryReceipt([{ ignored: true }, { status: 'READ', messageId: 'm6' }])).toMatchObject({ message_id: 'm6' });
    expect(parseDeliveryReceipt({ list: [{ status: 'READ', messageId: 'm7' }] })).toMatchObject({ message_id: 'm7' });
    expect(parseDeliveryReceipt([])).toBeNull();
  });

  it('looks four objects down and no further; a list is not a level of its own', () => {
    expect(parseDeliveryReceipt({ a: { b: { c: { d: { status: 'READ', messageId: 'deep' } } } } })).toMatchObject({ message_id: 'deep' });
    expect(parseDeliveryReceipt({ a: { b: { c: { d: { e: { status: 'READ', messageId: 'too-deep' } } } } } })).toBeNull();
    expect(parseDeliveryReceipt([[[[[{ status: 'READ', messageId: 'deep-list' }]]]]])).toMatchObject({ message_id: 'deep-list' });
  });

  it('reads a receipt in Meta’s full webhook envelope: entry[].changes[].value.statuses[]', () => {
    const body = { object: 'whatsapp_business_account', entry: [{ id: 'waba', changes: [{ field: 'messages', value: { statuses: [{ id: 'wamid.FULL', status: 'delivered', timestamp: SECONDS }] } }] }] };
    expect(parseDeliveryReceipt(body)).toMatchObject({ message_id: 'wamid.FULL', wamid: 'wamid.FULL', state: 'DELIVERED', at: AT });
  });

  it('is null for anything that is not an object', () => {
    for (const body of [null, undefined, 'READ', 42, true]) expect(parseDeliveryReceipt(body)).toBeNull();
  });
});
