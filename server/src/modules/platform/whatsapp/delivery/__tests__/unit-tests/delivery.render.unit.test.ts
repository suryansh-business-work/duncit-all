/**
 * The pure pieces of a message's drawer: which known WhatsApp failure a
 * provider's words are, the message as WhatsApp draws it, and its life as a
 * list. None of them ever replaces the provider's own words or guesses a link.
 */
jest.mock('@modules/crm/marketing/userNames', () => ({ ownerNamesOf: jest.fn() }));

import { ownerNamesOf } from '@modules/crm/marketing/userNames';
import type { AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';
import { actorOf } from '../../delivery.actor';
import { KNOWN_FAILURES, resolveFailureCode } from '../../delivery.failures';
import { fill, renderPreview } from '../../delivery.preview';
import { timelineOf } from '../../delivery.timeline';

describe('resolveFailureCode', () => {
  it('takes a known code from the code first, whatever wraps it', () => {
    expect(resolveFailureCode('131026', 'anything')).toBe('131026');
    expect(resolveFailureCode(' #131049 ', '')).toBe('131049');
  });

  it('finds a known code written in the provider’s sentence', () => {
    expect(resolveFailureCode('', 'Error 132015: try later')).toBe('132015');
  });

  it('falls back to the phrases, the most specific first', () => {
    expect(resolveFailureCode('', 'Spam Rate Limit hit')).toBe('131048');
    expect(resolveFailureCode('', 'Rate limit hit')).toBe('130429');
    expect(resolveFailureCode('', 'Recipient phone number not in allowed list')).toBe('131030');
    expect(resolveFailureCode('9999', 'User has opted out of marketing messages')).toBe('131050');
  });

  it('says nothing for a failure it does not know, or no words at all', () => {
    expect(resolveFailureCode('', '')).toBe('');
    expect(resolveFailureCode('500', '')).toBe('');
    expect(resolveFailureCode('', 'Error 139999 happened')).toBe('');
    expect(resolveFailureCode('', 'The server had a bad day')).toBe('');
  });

  it('knows every code once', () => {
    const codes = KNOWN_FAILURES.map((failure) => failure.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
});

const template = (over: Partial<AisensyTemplate> = {}): AisensyTemplate => ({
  id: 't1',
  name: 'welcome',
  status: 'APPROVED',
  category: 'UTILITY',
  language: 'en',
  body: 'Hi {{1}}, your pod {{2}} starts soon',
  param_count: 2,
  header: 'Hello {{1}}',
  header_format: 'TEXT',
  needs_media: false,
  footer: 'Team Duncit',
  buttons: ['Open', 'Call', 'Stop'],
  cta_buttons: [
    { type: 'URL', text: 'Open', url: 'https://duncit.com/pods/{{1}}', url_param: 1 },
    { type: 'PHONE_NUMBER', text: 'Call', url: 'tel:+919000000000', url_param: 0 },
  ],
  rejected_reason: '',
  quality: '',
  ...over,
});

describe('fill', () => {
  it('puts each value in its place and leaves a missing one showing, noting which', () => {
    const missing = new Set<number>();
    expect(fill('{{1}} and {{3}} and {{2}}', ['a', ''], missing)).toBe('a and {{3}} and {{2}}');
    expect([...missing].sort()).toEqual([2, 3]);
    expect(fill('no placeholders', [])).toBe('no placeholders');
  });
});

describe('renderPreview', () => {
  it('draws the approved template with the message’s values, a static link exactly as approved', () => {
    const preview = renderPreview(template(), { params: ['Asha', 'Pottery'], media_url: '', button_values: [{ index: 0, value: 'p-42' }] });
    expect(preview).toEqual({
      header: 'Hello Asha',
      header_format: 'TEXT',
      media_url: '',
      body: 'Hi Asha, your pod Pottery starts soon',
      footer: 'Team Duncit',
      buttons: [
        { type: 'URL', text: 'Open', original_url: 'https://duncit.com/pods/{{1}}', final_url: 'https://duncit.com/pods/p-42', value_known: true },
        { type: 'PHONE_NUMBER', text: 'Call', original_url: 'tel:+919000000000', final_url: 'tel:+919000000000', value_known: true },
      ],
      replies: ['Stop'],
      missing_params: [],
    });
  });

  it('says a dynamic link’s value was never recorded instead of guessing it, and lists missing body values', () => {
    const preview = renderPreview(template(), { params: ['Asha'], media_url: 'https://i/x.jpg', button_values: [{ index: 1, value: 'wrong-button' }] });
    expect(preview.buttons[0]).toEqual({ type: 'URL', text: 'Open', original_url: 'https://duncit.com/pods/{{1}}', final_url: '', value_known: false });
    expect(preview.body).toBe('Hi Asha, your pod {{2}} starts soon');
    expect(preview.missing_params).toEqual([2]);
    expect(preview.media_url).toBe('https://i/x.jpg');
  });

  it('lists every missing body value once, in number order, whatever order the body uses them in', () => {
    const preview = renderPreview(template({ body: '{{3}} then {{1}}, again {{3}}' }), { params: [], media_url: '', button_values: [] });
    expect(preview.missing_params).toEqual([1, 3]);
  });

  it('counts a header placeholder as shown but not as a missing body value', () => {
    const preview = renderPreview(template({ header: 'For {{3}}', body: 'Body' }), { params: [], media_url: '', button_values: [] });
    expect(preview.header).toBe('For {{3}}');
    expect(preview.missing_params).toEqual([]);
  });
});

describe('timelineOf', () => {
  const created = new Date('2026-12-05T10:00:00Z');
  const at = (minutes: number) => new Date(created.getTime() + minutes * 60_000);

  it('lists creation, handover and every receipt once, oldest first', () => {
    const entries = timelineOf({
      created_at: created,
      submitted_at: at(1),
      rejected_reason: '',
      stamps: { SENT: at(2), DELIVERED: at(3), READ: null },
      events: [
        { state: 'DELIVERED', at: at(4), source: 'WEBHOOK', detail: 'delivered', webhook_id: 'w1' },
        { state: 'DELIVERED', at: at(9), source: 'REPLAY', detail: 'again', webhook_id: 'w1' },
        { state: 'READ', at: at(5), source: 'RECONCILE', detail: 'READ', webhook_id: '' },
      ],
    });
    expect(entries).toEqual([
      { state: 'CREATED', at: created, source: 'RECORD', detail: '' },
      { state: 'SUBMITTED', at: at(1), source: 'SUBMIT', detail: '' },
      // A stamp with no event behind it (a row written before events existed).
      { state: 'SENT', at: at(2), source: 'RECORD', detail: '' },
      // The event wins over the stamp for the same state, and only its first.
      { state: 'DELIVERED', at: at(4), source: 'WEBHOOK', detail: 'delivered' },
      { state: 'READ', at: at(5), source: 'RECONCILE', detail: 'READ' },
    ]);
  });

  it('shows AiSensy’s refusal at the handover when it never took the message', () => {
    expect(timelineOf({ created_at: created, submitted_at: null, rejected_reason: 'Invalid number', stamps: {}, events: [] })).toEqual([
      { state: 'CREATED', at: created, source: 'RECORD', detail: '' },
      { state: 'REJECTED', at: created, source: 'SUBMIT', detail: 'Invalid number' },
    ]);
  });

  it('is creation alone for a message that went nowhere and said nothing', () => {
    expect(timelineOf({ created_at: created, submitted_at: null, rejected_reason: '', stamps: {}, events: [] })).toEqual([
      { state: 'CREATED', at: created, source: 'RECORD', detail: '' },
    ]);
  });
});

describe('actorOf', () => {
  it('is the person’s id and their name as the console shows it', async () => {
    jest.mocked(ownerNamesOf).mockResolvedValue(new Map([['u1', 'Asha Rao']]));
    await expect(actorOf({ id: 'u1' })).resolves.toEqual({ id: 'u1', name: 'Asha Rao' });
    expect(ownerNamesOf).toHaveBeenCalledWith([{ owner_user_id: 'u1' }]);
  });

  it('keeps the id with an empty name when the person cannot be found', async () => {
    jest.mocked(ownerNamesOf).mockResolvedValue(new Map());
    await expect(actorOf({ id: 'gone' })).resolves.toEqual({ id: 'gone', name: '' });
  });
});
