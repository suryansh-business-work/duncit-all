import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { blankEmailCampaign, copyOfEmailCampaign, emailCampaignSchema, fromEmailCampaign, starterMjml, toDraftInput, toPreviewInput, type EmailCampaignValues } from '.';
import type { EmailCampaignSource } from '../queries';

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const schema = emailCampaignSchema(t);

const valid: EmailCampaignValues = {
  ...blankEmailCampaign(t),
  name: 'Diwali offer',
  subject: 'New pods are live',
  audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids: [] },
};

/** What the form says, by the field it says it under. */
const problems = (over: Partial<EmailCampaignValues>): Record<string, string> => {
  const result = schema.safeParse({ ...valid, ...over });
  return Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join('.'), issue.message]));
};

const source = (over: Partial<EmailCampaignSource['campaign']> = {}, email: Partial<NonNullable<EmailCampaignSource['email']>> | null = {}): EmailCampaignSource => ({
  campaign: { id: 'c1', name: 'Diwali offer', description: 'Early booking', state: 'DRAFT', scheduled_at: null, ...over },
  email: email && {
    subject: 'Hi',
    preheader: 'Book early',
    reply_to: '',
    body_mode: 'MJML',
    body: '<mjml><mj-body>Stored</mj-body></mjml>',
    html: '',
    ignore_quiet: true,
    audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] },
    ...email,
  },
});

describe('emailCampaignSchema', () => {
  it('lets an email that can be sent through', () => {
    expect(problems({})).toEqual({});
  });

  it('needs an audience', () => {
    expect(problems({ audience: { kind: '', list_id: '', exclude_list_ids: [] } })).toEqual({ audience: 'Pick an audience' });
  });

  it('leaves out at most as many lists as the server does', () => {
    const exclude_list_ids = Array.from({ length: 21 }, (_, index) => `l${index}`);
    expect(problems({ audience: { kind: 'ALL_USERS', list_id: '', exclude_list_ids } })).toEqual({ 'audience.exclude_list_ids': 'Leave out at most 20 lists' });
  });

  it.each([
    ['ab', 'Use at least 3 characters'],
    ['   ab   ', 'Use at least 3 characters'],
    ['x'.repeat(121), 'Use at most 120 characters'],
  ])('refuses the name %j', (name, message) => {
    expect(problems({ name })).toEqual({ name: message });
  });

  it('bounds the description, the subject and the preheader', () => {
    expect(problems({ description: 'x'.repeat(601) })).toEqual({ description: 'Use at most 600 characters' });
    expect(problems({ subject: 'ab' })).toEqual({ subject: 'Use at least 3 characters' });
    expect(problems({ subject: 'x'.repeat(181) })).toEqual({ subject: 'Use at most 180 characters' });
    expect(problems({ preheader: 'x'.repeat(201) })).toEqual({ preheader: 'Use at most 200 characters' });
    expect(problems({ name: 'x'.repeat(120), description: 'x'.repeat(600), subject: 'x'.repeat(180), preheader: 'x'.repeat(200) })).toEqual({});
  });

  it('takes no reply-to, or one that is an address', () => {
    expect(problems({ reply_to: '' })).toEqual({});
    expect(problems({ reply_to: 'care@duncit.com' })).toEqual({});
    expect(problems({ reply_to: 'care' })).toEqual({ reply_to: 'Enter a valid email address' });
  });

  it.each([
    ['CODE', { mjml: 'plain words that go on' }, 'mjml'],
    ['CODE', { mjml: '<mjml></mjml>' }, 'mjml'],
    ['DESIGN', { mjml: '' }, 'mjml'],
    ['RICH', { rich: '<p> </p>' }, 'rich'],
    ['TEXT', { text: '   ' }, 'text'],
  ] as const)('%s needs something to send', (editor, body, field) => {
    expect(Object.keys(problems({ editor, ...body }))).toEqual([field]);
  });

  it.each([
    ['RICH', { rich: '<p>Hello</p>' }],
    ['RICH', { rich: '<p><img src="https://duncit.com/a.png"></p>' }],
    ['TEXT', { text: 'Hello' }],
    ['DESIGN', { mjml: '<MJML><mj-body>Hello</mj-body></MJML>' }],
  ] as const)('%s with something to send goes', (editor, body) => {
    expect(problems({ editor, ...body })).toEqual({});
  });

  it('only looks at the body in the editor that is on', () => {
    expect(problems({ editor: 'TEXT', text: 'Hello', mjml: '', rich: '' })).toEqual({});
  });

  it('needs a time to come when it is for later', () => {
    expect(problems({ when: 'LATER', at: '' })).toEqual({ at: 'Pick a date and time' });
    expect(problems({ when: 'LATER', at: '2020-01-01T00:00:00.000Z' }).at).toContain('That time has passed');
    expect(problems({ when: 'LATER', at: '2099-01-01T00:00:00.000Z' })).toEqual({});
  });

  it('says everything that is missing at once', () => {
    expect(Object.keys(problems({ name: '', subject: '', mjml: '', reply_to: 'x' })).sort((a, b) => a.localeCompare(b))).toEqual(['mjml', 'name', 'reply_to', 'subject']);
  });
});

describe('what an untouched email starts as', () => {
  it('is MJML that says what to write, in the reader’s words and not a key', () => {
    const mjml = starterMjml(t);
    expect(mjml).toContain('A short headline');
    expect(mjml).not.toContain('t(');
    expect(mjml).not.toContain('marketing.');
    expect(problems({ mjml })).toEqual({});
  });
});

describe('a stored campaign', () => {
  it('opens in the editor it was written in', () => {
    expect(fromEmailCampaign(t, source())).toMatchObject({ editor: 'CODE', mjml: '<mjml><mj-body>Stored</mj-body></mjml>', rich: '', when: 'NOW', ignore_quiet: true, audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'] } });
    expect(fromEmailCampaign(t, source({}, { body_mode: 'RICH', body: '<p>Hi</p>' }))).toMatchObject({ editor: 'RICH', rich: '<p>Hi</p>', mjml: starterMjml(t) });
    expect(fromEmailCampaign(t, source({}, { body_mode: 'TEXT', body: 'Hi' }))).toMatchObject({ editor: 'TEXT', text: 'Hi' });
  });

  it('with nothing written yet starts where a new one does', () => {
    expect(fromEmailCampaign(t, source({}, { body: '' })).mjml).toBe(starterMjml(t));
    expect(fromEmailCampaign(t, source({}, null))).toEqual({ ...blankEmailCampaign(t), name: 'Diwali offer', description: 'Early booking' });
  });

  it('keeps the time it was booked for', () => {
    expect(fromEmailCampaign(t, source({ scheduled_at: '2030-12-12T04:30:00.000Z' }))).toMatchObject({ when: 'LATER', at: '2030-12-12T04:30:00.000Z' });
  });

  it('copied is named so, within the limit, and booked for nothing', () => {
    const copy = copyOfEmailCampaign(t, source({ name: 'x'.repeat(120), scheduled_at: '2030-12-12T04:30:00.000Z' }));
    expect(copy.name).toHaveLength(120);
    expect(copy.name.startsWith('Copy of x')).toBe(true);
    expect(copy).toMatchObject({ when: 'NOW', at: '', ignore_quiet: true, subject: 'Hi' });
  });
});

describe('what is sent to the server', () => {
  it('is the body of the editor that is on, under the mode it belongs to', () => {
    const body = (over: Partial<EmailCampaignValues>) => {
      const { body_mode, body: text } = toPreviewInput({ ...valid, mjml: 'M', rich: 'R', text: 'T', ...over });
      return [body_mode, text];
    };
    expect(body({ editor: 'CODE' })).toEqual(['MJML', 'M']);
    expect(body({ editor: 'DESIGN' })).toEqual(['MJML', 'M']);
    expect(body({ editor: 'RICH' })).toEqual(['RICH', 'R']);
    expect(body({ editor: 'TEXT' })).toEqual(['TEXT', 'T']);
  });

  it('is a draft, trimmed, over the campaign it changes', () => {
    const input = toDraftInput({ ...valid, name: ' Diwali offer ', description: ' x ', subject: ' Hi ', reply_to: ' care@duncit.com ' }, 'c1');
    expect(input).toMatchObject({ id: 'c1', name: 'Diwali offer', description: 'x', subject: 'Hi', reply_to: 'care@duncit.com', schedule: { when: 'DRAFT' }, audience: { kind: 'ALL_USERS', exclude_list_ids: [] } });
    expect(toDraftInput(valid, undefined)).not.toHaveProperty('id');
  });

  it('is nothing without an audience, which the server needs even of a draft', () => {
    expect(toDraftInput({ ...valid, audience: { kind: '', list_id: '', exclude_list_ids: [] } }, undefined)).toBeNull();
  });
});
