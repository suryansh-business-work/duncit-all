import type { GatewayAnswer } from '@modules/crm/whatsapp/whatsapp.client';
import { evidenceFromAnswer, evidenceIdsOf, pageOf } from '../../openwa.answer';
import { EMPTY_SCOPE } from '../../openwa.envelope';
import { LIST_MAX } from '../../openwa.redact';

/** A gateway answer as evidence: what it holds, how complete it is, and the ids it can be checked by. */
const answer = (over: Partial<GatewayAnswer>): GatewayAnswer => ({ status: 200, contentType: 'application/json', data: null, byteLength: 0, error: null, ...over });
const base = { scope: EMPTY_SCOPE, capability: null };
const rows = (n: number) => Array.from({ length: n }, (_v, i) => ({ id: `m${i}` }));

describe('pageOf', () => {
  it('is null for an answer that is not a list', () => {
    expect(pageOf(null, {})).toBeNull();
    expect(pageOf('text', {})).toBeNull();
    expect(pageOf({ name: 'x', items: 'not a list' }, {})).toBeNull();
  });

  it('says a full page of a bare list may have more', () => {
    expect(pageOf(rows(10), { limit: 10, offset: 20 })).toEqual({ limit: 10, offset: 20, returned: 10, has_more: true, complete: false });
    expect(pageOf(rows(4), { limit: 10 })).toEqual({ limit: 10, offset: null, returned: 4, has_more: false, complete: true });
  });

  it('cannot tell for a list with no limit: complete while short of the cut, not past it', () => {
    expect(pageOf(rows(3), {})).toEqual({ limit: null, offset: null, returned: 3, has_more: null, complete: true });
    expect(pageOf(rows(LIST_MAX), { limit: 'many', offset: Number.NaN })).toEqual({ limit: null, offset: null, returned: LIST_MAX, has_more: null, complete: false });
  });

  it('reads a wrapped list against its total, from the offset asked', () => {
    expect(pageOf({ messages: rows(5), total: 12 }, { offset: 5 })).toMatchObject({ returned: 5, has_more: true, complete: false });
    expect(pageOf({ items: rows(2), total: 12 }, { offset: 10 })).toMatchObject({ returned: 2, has_more: false, complete: true });
    expect(pageOf({ groups: rows(2), total: 'two' }, {})).toMatchObject({ returned: 2, has_more: null, complete: true });
  });
});

describe('evidenceIdsOf', () => {
  it('quotes the ids a created or sent record answers', () => {
    expect(evidenceIdsOf({ messageId: 'true_1', id: 'x', batchId: 'b', waMessageId: 'w', inviteCode: 'i', deliveryId: 'd', other: 'no' })).toEqual([
      'true_1',
      'x',
      'b',
      'w',
      'i',
      'd',
    ]);
  });

  it('skips empty, overlong and non-text ids, and anything that is not one record', () => {
    expect(evidenceIdsOf({ messageId: '', id: 'y'.repeat(200), batchId: 7 })).toEqual([]);
    expect(evidenceIdsOf([{ id: 'a' }])).toEqual([]);
    expect(evidenceIdsOf('id')).toEqual([]);
    expect(evidenceIdsOf(null)).toEqual([]);
  });
});

describe('evidenceFromAnswer — refusals', () => {
  it('turns a refusal into an unverified failure with the gateway’s words and status', () => {
    const evidence = evidenceFromAnswer(answer({ status: 404, error: 'Chat not found' }), {}, base);
    expect(evidence).toMatchObject({ status: 'ERROR', verification: 'UNVERIFIED', live: true, error: { code: 'NOT_FOUND', http_status: 404 } });
    expect(evidence.reasons[0]).toContain('may still exist on WhatsApp');
    expect(evidence.reasons[0]).toContain('The gateway said: Chat not found');
  });

  it('treats a redirect as a refusal too', () => {
    expect(evidenceFromAnswer(answer({ status: 302 }), {}, base).error?.code).toBe('GATEWAY_ERROR');
  });
});

describe('evidenceFromAnswer — answers', () => {
  it('verifies a whole answer and quotes its ids', () => {
    const evidence = evidenceFromAnswer(answer({ status: 201, data: { messageId: 'true_9', status: 'sent' } }), {}, base);
    expect(evidence).toMatchObject({ status: 'OK', verification: 'VERIFIED', source: 'OPENWA_LIVE', live: true, evidence_ids: ['true_9'], page: null, error: null, reasons: [] });
    expect(evidence.data).toEqual({ messageId: 'true_9', status: 'sent' });
  });

  it('passes a file as its type and size only, never its bytes', () => {
    const typed = evidenceFromAnswer(answer({ contentType: 'image/png', byteLength: 2048 }), {}, base);
    expect(typed).toMatchObject({ verification: 'VERIFIED', data: { mime_type: 'image/png', size_bytes: 2048 } });
    expect(typed.reasons[0]).toContain('its bytes are not passed through');
    expect(evidenceFromAnswer(answer({ contentType: '', byteLength: 5 }), {}, base).data).toEqual({ mime_type: 'application/octet-stream', size_bytes: 5 });
  });

  it.each([null, undefined, '', {}, { messages: [] }, []])('calls %p an answered empty request NO_DATA', (data) => {
    const evidence = evidenceFromAnswer(answer({ data }), {}, base);
    expect(evidence.verification).toBe('NO_DATA');
    expect(evidence.reasons).toContain('The gateway answered and holds nothing for this request.');
  });

  it('verifies a plain text or number answer', () => {
    expect(evidenceFromAnswer(answer({ contentType: 'text/plain', data: 'up 3 days' }), {}, base).verification).toBe('VERIFIED');
    expect(evidenceFromAnswer(answer({ data: 0 }), {}, base).verification).toBe('VERIFIED');
  });

  it('is partly verified when more pages exist, and says to page on', () => {
    const evidence = evidenceFromAnswer(answer({ data: rows(5) }), { limit: 5 }, base);
    expect(evidence.verification).toBe('PARTIALLY_VERIFIED');
    expect(evidence.reasons).toContain('More rows exist; ask for the next page (offset).');
  });

  it('is partly verified when the answer was cut, without inventing a next page', () => {
    const evidence = evidenceFromAnswer(answer({ data: rows(LIST_MAX + 1) }), {}, base);
    expect(evidence.verification).toBe('PARTIALLY_VERIFIED');
    expect(evidence.reasons).toEqual([`A list of ${LIST_MAX + 1} was cut to ${LIST_MAX}; page for the rest.`]);
    expect(evidence.data).toHaveLength(LIST_MAX);
  });

  it('takes credentials out of the answer and says so', () => {
    const evidence = evidenceFromAnswer(answer({ data: { id: 'wh1', secret: 'shh' } }), {}, base);
    expect(evidence.data).toEqual({ id: 'wh1', secret: '[redacted]' });
    expect(evidence.reasons).toContain('Credentials in the answer were redacted.');
  });
});
