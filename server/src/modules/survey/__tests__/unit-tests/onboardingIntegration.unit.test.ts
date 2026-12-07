/**
 * The pure halves of the onboarding integration layer: log masking, callback
 * signing and backoff, WhatsApp message filling, the bot's menu matching, the
 * onboarding step's exits in the flow graph, and the callback body — which must
 * never carry an applicant's email or number.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));

import { createHmac } from 'node:crypto';
import { exitsOf, validateGraph } from '@modules/ai/automation/automation.graph';
import type { AutomationGraph, AutomationNode } from '@modules/ai/automation/automation.model';
import { ONBOARDING_ACTIONS, ONBOARDING_ACTION_EXITS, isOnboardingAction, onboardingActionOptions } from '@modules/ai/automation/bot/bot.onboarding.actions';
import { menuText, pickOption, splitWhatsappNumber, type MenuOption } from '@modules/ai/automation/bot/bot.onboarding.menu';
import { fillText } from '../../integration/onboardingChannels';
import { backoffMs, signBody } from '../../integration/onboardingDelivery';
import { localDate } from '../../integration/onboardingEngine';
import { applicantPhone, webhookPayload } from '../../integration/onboardingEvents';
import { BACKOFF_BASE_MS, BACKOFF_CAP_MS, isOnboardingEvent } from '../../integration/onboardingIntegration.constants';
import { maskForLog, maskText } from '../../integration/onboardingLog';

describe('maskText', () => {
  it('masks emails, phone numbers and six-digit codes in free text', () => {
    expect(maskText('Asha asha.rao@example.com called from +91 98765 43210 with code 482913')).toBe(
      'Asha a***@example.com called from ******3210 with code ******'
    );
  });

  it('leaves ordinary words and short numbers alone', () => {
    expect(maskText('Slot 3 of 12 at 11:30')).toBe('Slot 3 of 12 at 11:30');
  });
});

describe('maskForLog', () => {
  it('redacts credentials, codes and signatures by key, at any depth', () => {
    const out = JSON.parse(
      maskForLog({ email_token: 'tok_abc', nested: { api_key: 'dk_live_x', authorization: 'Bearer y', code: '123456' }, signature: 't=1,v1=ff' })
    );
    expect(out).toEqual({ email_token: '[redacted]', nested: { api_key: '[redacted]', authorization: '[redacted]', code: '[redacted]' }, signature: '[redacted]' });
  });

  it('keeps a status code readable — only a key named exactly "code" is a secret', () => {
    expect(JSON.parse(maskForLog({ status_code: 404 }))).toEqual({ status_code: 404 });
  });

  it('keeps enough of an email or phone to recognise it, by key or by shape', () => {
    const out = JSON.parse(maskForLog({ email: 'asha@example.com', phone: '919876543210', to: 'ravi@example.com', note: 'x' }));
    expect(out).toEqual({ email: 'a***@example.com', phone: '******3210', to: 'r***@example.com', note: 'x' });
  });

  it('masks every item of a list, keeping at most fifty', () => {
    const out = JSON.parse(maskForLog({ phones: Array.from({ length: 60 }, () => '9876543210') }));
    expect(out.phones).toHaveLength(50);
    expect(new Set(out.phones)).toEqual(new Set(['******3210']));
  });

  it('stops at the depth limit instead of walking a deep object forever', () => {
    let deep: Record<string, unknown> = { leaf: 'v' };
    for (let i = 0; i < 12; i += 1) deep = { child: deep };
    expect(maskForLog(deep)).toContain('"[nested]"');
  });

  it('cuts a huge body and says how long it was', () => {
    const text = maskForLog({ summary: 'a'.repeat(5_000) });
    expect(text.length).toBeLessThan(4_100);
    expect(text).toMatch(/… \(\d+ characters\)$/);
  });

  it('writes nothing for nothing, and masks a plain string as free text', () => {
    expect(maskForLog(null)).toBe('');
    expect(maskForLog(undefined)).toBe('');
    expect(maskForLog('mail me at asha@example.com')).toBe('mail me at a***@example.com');
  });
});

describe('callback delivery maths', () => {
  it('doubles the wait from one minute and never passes the cap', () => {
    expect(backoffMs(1)).toBe(BACKOFF_BASE_MS);
    expect(backoffMs(2)).toBe(BACKOFF_BASE_MS * 2);
    expect(backoffMs(4)).toBe(BACKOFF_BASE_MS * 8);
    expect(backoffMs(40)).toBe(BACKOFF_CAP_MS);
    expect(backoffMs(0)).toBe(BACKOFF_BASE_MS);
  });

  it('signs "<timestamp>.<body>" with HMAC-SHA256 so a receiver can recompute it', () => {
    const body = JSON.stringify({ event: 'onboarding.meeting.booked' });
    const expected = createHmac('sha256', 'whsec_test').update(`1700000000.${body}`).digest('hex');
    expect(signBody('whsec_test', 1700000000, body)).toBe(`t=1700000000,v1=${expected}`);
    expect(signBody('another', 1700000000, body)).not.toBe(signBody('whsec_test', 1700000000, body));
  });
});

describe('fillText', () => {
  it('fills placeholders, blanks unknown ones and tidies the spaces they leave', () => {
    expect(fillText('Hi {{name}}, call on {{ date }} at {{time}}. {{unknown}} Ref {{request_no}}', { name: 'Asha', date: '9 Dec', time: '11:00 am', request_no: 'DUN-1' })).toBe(
      'Hi Asha, call on 9 Dec at 11:00 am. Ref DUN-1'
    );
  });
});

describe('bot menus', () => {
  const kinds: MenuOption[] = [
    { value: 'HOST', label: 'Host' },
    { value: 'VENUE', label: 'Venue' },
    { value: 'ECOMM', label: 'E-commerce Brand', aliases: ['brand'] },
    { value: 'CLUB_ADMIN', label: 'Club Admin' },
  ];

  it('numbers the options', () => {
    expect(menuText(kinds.slice(0, 2))).toBe('1. Host\n2. Venue');
  });

  it('picks by number, in Latin or Devanagari digits', () => {
    expect(pickOption('2', kinds)?.value).toBe('VENUE');
    expect(pickOption(' ३ ', kinds)?.value).toBe('ECOMM');
  });

  it('refuses a number that is not on the menu', () => {
    expect(pickOption('9', kinds)).toBeNull();
    expect(pickOption('0', kinds)).toBeNull();
  });

  it('picks by label, code or alias, ignoring case and punctuation', () => {
    expect(pickOption('club admin!', kinds)?.value).toBe('CLUB_ADMIN');
    expect(pickOption('ecomm', kinds)?.value).toBe('ECOMM');
    expect(pickOption('Brand', kinds)?.value).toBe('ECOMM');
  });

  it('accepts a part of one option, but not a part that fits two', () => {
    expect(pickOption('commerce', kinds)?.value).toBe('ECOMM');
    expect(pickOption('n', kinds)).toBeNull();
  });

  it('picks nothing from an empty or symbol-only reply', () => {
    expect(pickOption('  ', kinds)).toBeNull();
    expect(pickOption('?!', kinds)).toBeNull();
  });

  it('splits a WhatsApp sender into its country code and number', () => {
    expect(splitWhatsappNumber('919876543210')).toEqual({ phone_extension: '+91', phone_number: '9876543210' });
    expect(splitWhatsappNumber('+1 (415) 555-0100')).toEqual({ phone_extension: '+1', phone_number: '4155550100' });
    expect(splitWhatsappNumber('9876543210')).toEqual({ phone_extension: '+91', phone_number: '9876543210' });
  });
});

describe('the onboarding step in a flow', () => {
  const node = (data: Record<string, unknown>): AutomationNode => ({ id: 'o1', kind: 'onboarding_action', x: 0, y: 0, data });
  const graph = (data: Record<string, unknown>): AutomationGraph => ({
    nodes: [{ id: 't', kind: 'trigger', x: 0, y: 0, data: { match: 'ANY' } }, node(data)],
    edges: [{ id: 'e', source: 't', target: 'o1', source_handle: 'next' }],
  });

  it('offers exactly the exits its action declares', () => {
    for (const action of ONBOARDING_ACTIONS) expect(exitsOf(node({ action }))).toEqual([...ONBOARDING_ACTION_EXITS[action]]);
    expect(exitsOf(node({ action: 'nonsense' }))).toEqual(['next']);
  });

  it('is refused until an action is picked, and never offered on an AiSensy bot', () => {
    const issues = validateGraph(graph({}), 'WHATSAPP', 'OPENWA').map((issue) => issue.message);
    expect(issues).toContain('Pick an onboarding action');
    const aisensy = validateGraph(graph({ action: 'list_kinds' }), 'WHATSAPP', 'AISENSY').map((issue) => issue.message);
    expect(aisensy).toContain('This step is not available on an AiSensy bot');
  });

  it('lists every action for the builder with its exits and variable mapping', () => {
    const options = onboardingActionOptions();
    expect(options.map((option) => option.action)).toEqual([...ONBOARDING_ACTIONS]);
    expect(options.find((option) => option.action === 'book')).toMatchObject({ exits: ['ok', 'failed'], writes: expect.arrayContaining(['onboarding.request_no']) });
    expect(isOnboardingAction('book')).toBe(true);
    expect(isOnboardingAction('drop_table')).toBe(false);
  });
});

describe('dates and callback bodies', () => {
  it('reads an instant on the portal wall clock', () => {
    expect(localDate('2026-12-08T20:00:00.000Z', 330)).toBe('2026-12-09');
    expect(localDate('2026-12-08T20:00:00.000Z', -300)).toBe('2026-12-08');
  });

  it('takes the typed contact number first, else the guest number with its code', () => {
    expect(applicantPhone({ contact_phone: '+91 98765-43210', guest: null })).toBe('919876543210');
    expect(applicantPhone({ contact_phone: '', guest: { phone_extension: '+91', phone_number: '9876543210' } })).toBe('919876543210');
    expect(applicantPhone({ contact_phone: null, guest: null })).toBe('');
  });

  it('names the meeting in a callback but never the applicant’s email or number', () => {
    const at = new Date('2026-12-09T05:30:00.000Z');
    const body = webhookPayload(
      'onboarding.meeting.booked',
      { _id: 'm1', kind: 'HOST', request_no: 'DUN-HOST-1', status: 'REQUESTED', source: 'WHATSAPP', requested_at: at, contact_phone: '919876543210', contact_name: 'Asha', guest: { name: 'Asha', phone_number: '9876543210' } },
      'key-1',
      ''
    );
    expect(body).toMatchObject({ id: 'key-1', event: 'onboarding.meeting.booked', data: { meeting_id: 'm1', request_no: 'DUN-HOST-1', scheduled_at: at.toISOString(), reason: null, meeting_link: null } });
    expect(JSON.stringify(body)).not.toMatch(/9876543210|Asha/);
    expect(isOnboardingEvent(body.event)).toBe(true);
  });
});
