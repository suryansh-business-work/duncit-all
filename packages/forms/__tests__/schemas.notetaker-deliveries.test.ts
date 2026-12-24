/**
 * The Meeting Notetaker's send rules: who gets which part of a meeting's notes, on which channel and when.
 * Assertions on messages are on KEYS (with their vars).
 */
import { describe, expect, it } from 'vitest';

import {
  NOTETAKER_DELIVERY_LIMITS,
  blankDeliveryRule,
  makeNotetakerDeliveryRuleSchema,
  newDeliveryRuleId,
  splitTargets,
  targetProblemKey,
  toDeliveryRuleValues,
  whatsappDigits,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const schema = makeNotetakerDeliveryRuleSchema(t);
const issuesOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}=${issue.message}`);
const rule = (over: Record<string, unknown> = {}) => ({ ...blankDeliveryRule([]), enabled: true, targets: 'sales@duncit.com', ...over });

describe('splitTargets', () => {
  it('splits on lines, commas and semicolons, trims, and drops blanks', () => {
    expect(splitTargets(' a@x.com,\n b@x.com ;; \n\n c@x.com ')).toEqual(['a@x.com', 'b@x.com', 'c@x.com']);
    expect(splitTargets('   ')).toEqual([]);
    expect(splitTargets('')).toEqual([]);
  });
});

describe('whatsappDigits', () => {
  it('keeps only the digits of a number as it is typed', () => {
    expect(whatsappDigits('+91 98765-43210')).toBe('919876543210');
    expect(whatsappDigits('abc')).toBe('');
  });
});

describe('targetProblemKey', () => {
  it('judges an email address, a Slack channel and a WhatsApp number each by its own rule', () => {
    expect(targetProblemKey('EMAIL', 'a@duncit.com')).toBe('');
    expect(targetProblemKey('EMAIL', 'nope')).toBe('notetaker.validation.target.email');
    expect(targetProblemKey('SLACK', '#sales-notes')).toBe('');
    expect(targetProblemKey('SLACK', 'C0123ABCD')).toBe('');
    expect(targetProblemKey('SLACK', 'two words')).toBe('notetaker.validation.target.slack');
    expect(targetProblemKey('WHATSAPP', '+91 98765 43210')).toBe('');
    expect(targetProblemKey('WHATSAPP', '12345')).toBe('notetaker.validation.target.whatsapp');
  });
});

describe('newDeliveryRuleId', () => {
  it('gives the next free rule-N, never one a rule already has', () => {
    expect(newDeliveryRuleId([])).toBe('rule-1');
    expect(newDeliveryRuleId(['rule-1'])).toBe('rule-2');
    expect(newDeliveryRuleId(['rule-2'])).toBe('rule-2'.replace('2', '3'));
    expect(newDeliveryRuleId(['rule-1', 'rule-3'])).toBe('rule-4');
    expect(newDeliveryRuleId(['custom', 'rule-2'])).toBe('rule-3');
  });
});

describe('blankDeliveryRule', () => {
  it('is off, to nobody, and sends the full minutes by email once the owner reviewed them', () => {
    expect(blankDeliveryRule(['rule-1'])).toEqual({
      id: 'rule-2',
      label: '',
      enabled: false,
      channel: 'EMAIL',
      content: 'MOM',
      targets: '',
      include_owner: false,
      trigger: 'AFTER_REVIEW',
      schedule: 'NOW',
      delay_minutes: NOTETAKER_DELIVERY_LIMITS.defaultDelay,
      at_time: NOTETAKER_DELIVERY_LIMITS.defaultAtTime,
      whatsapp_campaign: '',
    });
  });

  it('is a rule the form accepts as it is', () => {
    expect(issuesOf(schema.safeParse(blankDeliveryRule([])))).toEqual([]);
  });
});

describe('toDeliveryRuleValues', () => {
  it('opens the recipients as one per line', () => {
    const stored = { ...rule(), targets: ['a@x.com', 'b@x.com'] } as never;
    expect(toDeliveryRuleValues(stored).targets).toBe('a@x.com\nb@x.com');
  });
});

describe('makeNotetakerDeliveryRuleSchema', () => {
  it('gives back the recipients as a list and the delay as a number', () => {
    expect(schema.parse(rule({ targets: 'a@duncit.com, b@duncit.com', delay_minutes: '45' }))).toMatchObject({ targets: ['a@duncit.com', 'b@duncit.com'], delay_minutes: 45 });
  });

  it('lets an off rule be empty: no recipient, no template', () => {
    expect(issuesOf(schema.safeParse(rule({ enabled: false, targets: '' })))).toEqual([]);
    expect(issuesOf(schema.safeParse(rule({ enabled: false, channel: 'WHATSAPP', targets: '', whatsapp_campaign: '' })))).toEqual([]);
  });

  it('asks an on rule for somebody, but an email rule may be for the owner alone', () => {
    expect(issuesOf(schema.safeParse(rule({ targets: '' })))).toEqual(['targets=notetaker.validation.targets.none']);
    expect(issuesOf(schema.safeParse(rule({ targets: '', include_owner: true })))).toEqual([]);
    expect(issuesOf(schema.safeParse(rule({ channel: 'SLACK', targets: '', include_owner: true })))).toEqual(['targets=notetaker.validation.targets.none']);
  });

  it('asks a WhatsApp rule for the approved template, only when it is on', () => {
    const wa = { channel: 'WHATSAPP', targets: '919876543210' };
    expect(issuesOf(schema.safeParse(rule({ ...wa })))).toEqual(['whatsapp_campaign=notetaker.validation.campaign']);
    expect(issuesOf(schema.safeParse(rule({ ...wa, whatsapp_campaign: ' notetaker_minutes ' })))).toEqual([]);
  });

  it('names each recipient that does not suit the channel, whether the rule is on or off', () => {
    expect(issuesOf(schema.safeParse(rule({ targets: 'a@duncit.com, nope' })))).toEqual(['targets=notetaker.validation.target.email:{"target":"nope"}']);
    expect(issuesOf(schema.safeParse(rule({ enabled: false, channel: 'SLACK', targets: 'two words' })))).toEqual(['targets=notetaker.validation.target.slack:{"target":"two words"}']);
    expect(issuesOf(schema.safeParse(rule({ channel: 'WHATSAPP', whatsapp_campaign: 'x', targets: '123' })))).toEqual(['targets=notetaker.validation.target.whatsapp:{"target":"123"}']);
  });

  it('refuses a recipient listed twice: emails by case, WhatsApp numbers by digits', () => {
    expect(issuesOf(schema.safeParse(rule({ targets: 'a@duncit.com, A@duncit.com' })))).toEqual(['targets=notetaker.validation.targets.duplicate:{"target":"A@duncit.com"}']);
    expect(issuesOf(schema.safeParse(rule({ channel: 'WHATSAPP', whatsapp_campaign: 'x', targets: '+91 98765 43210\n919876543210' })))).toEqual([
      'targets=notetaker.validation.targets.duplicate:{"target":"919876543210"}',
    ]);
  });

  it('allows twenty recipients, not twenty-one', () => {
    const emails = (n: number) => Array.from({ length: n }, (_, i) => `p${i}@duncit.com`).join('\n');
    expect(issuesOf(schema.safeParse(rule({ targets: emails(20) })))).toEqual([]);
    expect(issuesOf(schema.safeParse(rule({ targets: emails(21) })))).toEqual(['targets=notetaker.validation.targets.tooMany:{"max":20}']);
  });

  it('holds the wait to 1 minute … 7 days, whole minutes', () => {
    const message = 'delay_minutes=notetaker.validation.number:{"min":1,"max":10080}';
    expect(issuesOf(schema.safeParse(rule({ schedule: 'DELAY', delay_minutes: 1 })))).toEqual([]);
    expect(issuesOf(schema.safeParse(rule({ delay_minutes: 10080 })))).toEqual([]);
    for (const bad of [0, 10081, 1.5, 'abc']) expect(issuesOf(schema.safeParse(rule({ delay_minutes: bad })))).toEqual([message]);
  });

  it('wants the time of day as HH:mm', () => {
    expect(issuesOf(schema.safeParse(rule({ at_time: '09:30' })))).toEqual([]);
    for (const bad of ['', '9:30', '24:00', '18:60', 'noon']) expect(issuesOf(schema.safeParse(rule({ at_time: bad })))).toEqual(['at_time=notetaker.validation.atTime']);
  });

  it('keeps the name to 80 characters and the template to 120', () => {
    expect(issuesOf(schema.safeParse(rule({ label: 'x'.repeat(81) })))).toEqual(['label=notetaker.validation.tooLong:{"max":80}']);
    expect(issuesOf(schema.safeParse(rule({ whatsapp_campaign: 'x'.repeat(121) })))).toEqual(['whatsapp_campaign=notetaker.validation.tooLong:{"max":120}']);
  });

  it('knows only the channels, contents, triggers and schedules the server knows', () => {
    for (const field of ['channel', 'content', 'trigger', 'schedule']) expect(issuesOf(schema.safeParse(rule({ [field]: 'FAX' })))).toHaveLength(1);
  });
});
