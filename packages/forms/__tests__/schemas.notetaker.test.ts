/**
 * The Meeting Notetaker's three forms: send the bot, edit its notes, the Tech
 * settings. Assertions on messages are on KEYS (with their vars).
 */
import { describe, expect, it } from 'vitest';

import {
  NOTETAKER_LANGUAGES,
  NOTETAKER_SETTINGS_BOUNDS,
  makeNotetakerNotesSchema,
  makeNotetakerScheduleSchema,
  makeNotetakerSettingsSchema,
  notetakerScheduleDefaults,
  toNotetakerNotesInput,
  toNotetakerNotesValues,
  toNotetakerScheduleInput,
  toNotetakerSettingsValues,
  type NotetakerNotesShape,
  type NotetakerStoredSettings,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);
const NOW = new Date('2026-12-23T10:00:00.000Z');
const MEET = 'https://meet.google.com/abc-defg-hij';

const issuesOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}=${issue.message}`);

describe('makeNotetakerScheduleSchema', () => {
  const schema = makeNotetakerScheduleSchema(t, () => NOW);
  const valid = { ...notetakerScheduleDefaults, title: '  Weekly sync ', meeting_url: ` ${MEET} `, consent_confirmed: true };

  it('takes a titled Meet link with consent, trimmed, to join now', () => {
    expect(schema.parse(valid)).toMatchObject({ title: 'Weekly sync', meeting_url: MEET, when: 'now' });
  });

  it('refuses a blank title, a long title, a link that is not Meet and an unticked consent', () => {
    const result = schema.safeParse({ ...valid, title: '  ', meeting_url: 'https://zoom.us/j/1', consent_confirmed: false });
    expect(issuesOf(result)).toEqual(['title=notetaker.validation.required', 'meeting_url=notetaker.validation.meetUrl', 'consent_confirmed=notetaker.validation.consent']);
    expect(issuesOf(schema.safeParse({ ...valid, title: 'x'.repeat(201) }))).toEqual(['title=notetaker.validation.tooLong:{"max":200}']);
    expect(issuesOf(schema.safeParse({ ...valid, title: 'x'.repeat(200) }))).toEqual([]);
  });

  it('needs a time in the future when it is for later, judged by the given clock', () => {
    expect(issuesOf(schema.safeParse({ ...valid, when: 'later', scheduled_at: null }))).toEqual(['scheduled_at=notetaker.validation.when']);
    expect(issuesOf(schema.safeParse({ ...valid, when: 'later', scheduled_at: new Date('nope') }))).toEqual(['scheduled_at=notetaker.validation.when']);
    expect(issuesOf(schema.safeParse({ ...valid, when: 'later', scheduled_at: NOW }))).toEqual(['scheduled_at=notetaker.validation.future']);
    expect(issuesOf(schema.safeParse({ ...valid, when: 'later', scheduled_at: new Date(NOW.getTime() + 60_000) }))).toEqual([]);
  });

  it('ignores a stale picked time when it joins now, and defaults to the real clock', () => {
    expect(issuesOf(schema.safeParse({ ...valid, scheduled_at: new Date('2000-01-01') }))).toEqual([]);
    const realClock = makeNotetakerScheduleSchema(t);
    expect(issuesOf(realClock.safeParse({ ...valid, when: 'later', scheduled_at: new Date('2000-01-01') }))).toEqual(['scheduled_at=notetaker.validation.future']);
  });
});

describe('toNotetakerScheduleInput', () => {
  const values = { ...notetakerScheduleDefaults, title: ' Demo ', meeting_url: ` ${MEET} `, consent_confirmed: true };

  it('sends now with no time, the Tech default language and no link', () => {
    expect(toNotetakerScheduleInput({ ...values, scheduled_at: NOW }, 'AI')).toEqual({
      source: 'AI',
      title: 'Demo',
      meeting_url: MEET,
      scheduled_at: null,
      auto_join: true,
      language: null,
      link_kind: null,
      link_entity_type: null,
      link_entity_id: null,
      consent_confirmed: true,
    });
  });

  it('sends a later time as ISO, the picked language and the record it is about', () => {
    const input = toNotetakerScheduleInput({ ...values, when: 'later', scheduled_at: NOW, language: 'mixed', auto_join: false }, 'CRM', {
      kind: 'CRM_LEAD',
      entity_type: 'VENUE_LEAD',
      entity_id: 'lead-1',
    });
    expect(input).toMatchObject({ scheduled_at: NOW.toISOString(), language: 'mixed', auto_join: false, link_kind: 'CRM_LEAD', link_entity_type: 'VENUE_LEAD', link_entity_id: 'lead-1' });
    expect(toNotetakerScheduleInput({ ...values, when: 'later', scheduled_at: null }, 'AI').scheduled_at).toBeNull();
  });
});

const NOTES: NotetakerNotesShape = {
  summary: 'We agreed the menu.',
  decisions: ['Go with plan B'],
  blockers: [],
  requirements: ['Projector'],
  objections: [],
  commitments: [],
  follow_ups: ['Send the deck'],
  completed_work: [],
  outputs: [],
  action_items: [{ text: 'Share quote', owner: 'Riya', due: 'Friday', done: false }],
};

describe('the notes form', () => {
  const schema = makeNotetakerNotesSchema(t);

  it('opens stored notes as rows and gives the API back the same notes', () => {
    const values = toNotetakerNotesValues({ ...NOTES, action_items: [{ ...NOTES.action_items[0], __typename: 'NotetakerActionItem' } as never] });
    expect(values.decisions).toEqual([{ value: 'Go with plan B' }]);
    expect(values.action_items).toEqual(NOTES.action_items);
    expect(toNotetakerNotesInput(schema.parse(values))).toEqual(NOTES);
  });

  it('opens with every box empty when there are no notes yet', () => {
    const values = toNotetakerNotesValues(null);
    expect(values.summary).toBe('');
    expect(values.outputs).toEqual([]);
    expect(values.action_items).toEqual([]);
  });

  it('drops a row left empty and trims what was typed', () => {
    const values = { ...toNotetakerNotesValues(NOTES), summary: '  S  ', blockers: [{ value: '  ' }, { value: ' Budget ' }] };
    const input = toNotetakerNotesInput(values);
    expect(input.summary).toBe('S');
    expect(input.blockers).toEqual(['Budget']);
    const item = toNotetakerNotesInput({ ...values, action_items: [{ text: ' A ', owner: ' B ', due: ' C ', done: true }] }).action_items[0];
    expect(item).toEqual({ text: 'A', owner: 'B', due: 'C', done: true });
  });

  it('needs words in an action item and keeps every box within its limit', () => {
    const values = toNotetakerNotesValues(NOTES);
    expect(issuesOf(schema.safeParse({ ...values, action_items: [{ text: ' ', owner: '', due: '', done: false }] }))).toEqual(['action_items.0.text=notetaker.validation.required']);
    expect(issuesOf(schema.safeParse({ ...values, decisions: [{ value: 'x'.repeat(1001) }] }))).toEqual(['decisions.0.value=notetaker.validation.tooLong:{"max":1000}']);
    expect(issuesOf(schema.safeParse({ ...values, action_items: [{ text: 'a', owner: 'x'.repeat(121), due: 'y'.repeat(121), done: false }] }))).toEqual([
      'action_items.0.owner=notetaker.validation.tooLong:{"max":120}',
      'action_items.0.due=notetaker.validation.tooLong:{"max":120}',
    ]);
    expect(issuesOf(schema.safeParse({ ...values, summary: 'x'.repeat(10001) }))).toEqual(['summary=notetaker.validation.tooLong:{"max":10000}']);
  });
});

const SECTIONS = ['summary', 'action_items', 'decisions'] as const;
const RULE = {
  id: 'rule-1',
  label: 'Sales team email',
  enabled: true,
  channel: 'EMAIL',
  content: 'MOM',
  targets: ['sales@duncit.com'],
  include_owner: true,
  trigger: 'AFTER_REVIEW',
  schedule: 'NOW',
  delay_minutes: 30,
  at_time: '18:00',
  whatsapp_campaign: '',
} as const;
const AI = { source: 'AI', enabled: true, bot_name: 'Duncit AI Note Taker', language: '', notes_language: 'same', consent_message: '', mom_sections: [...SECTIONS], deliveries: [] } as const;
const CRM = { ...AI, source: 'CRM', enabled: false, bot_name: 'Duncit CRM Note Taker', language: 'hi', notes_language: 'hinglish', consent_message: 'Recorded.', deliveries: [RULE] } as const;
const STORED: NotetakerStoredSettings = {
  enabled: true,
  sources: [AI, CRM],
  max_concurrent: 2,
  max_minutes: 90,
  segment_seconds: 300,
  alone_minutes: 5,
  no_show_minutes: 15,
  admission_minutes: 15,
  silence_minutes: 15,
  silence_warning_minutes: 1,
  silence_message: 'Leaving soon.',
  alert_email: '',
  audio_retention_hours: 0,
  transcript_retention_days: 365,
  pause_cpu_percent: 85,
  pause_memory_percent: 85,
  min_free_disk_gb: 20,
  max_queue: 20,
  default_language: 'mixed',
  consent_message: 'This meeting is recorded by Duncit.',
};

describe('the Tech settings form', () => {
  const schema = makeNotetakerSettingsSchema(t);
  /** What the form holds: the recipients of a rule as one text box. */
  const INPUT = toNotetakerSettingsValues(STORED);

  it('opens the stored settings and gives back exactly what the API takes', () => {
    const values = toNotetakerSettingsValues({ ...STORED, sources: STORED.sources.map((row) => ({ ...row, __typename: 'NotetakerSourceSetting' }) as never) });
    expect(values.sources[0]).toEqual({ ...AI, mom_sections: [...SECTIONS], deliveries: [] });
    expect(values.sources[1].deliveries).toEqual([{ ...RULE, targets: 'sales@duncit.com' }]);
    expect(schema.parse(values)).toEqual(STORED);
  });

  it('opens a language, a notes language or a section it does not offer as the default', () => {
    const odd = { ...AI, language: 'xx', notes_language: 'de', mom_sections: ['summary', 'gossip', 'outputs'] };
    const [row] = toNotetakerSettingsValues({ ...STORED, sources: [odd] }).sources;
    expect(row).toMatchObject({ language: '', notes_language: 'same', mom_sections: ['summary', 'outputs'] });
  });

  it('offers every spoken language the server knows', () => {
    // auto, mixed and every language Whisper writes down, each once.
    expect(NOTETAKER_LANGUAGES.slice(0, 4)).toEqual(['auto', 'mixed', 'hi', 'en']);
    expect(NOTETAKER_LANGUAGES).toHaveLength(102);
    expect(new Set(NOTETAKER_LANGUAGES).size).toBe(102);
    for (const language of ['ta', 'fr', 'yue']) expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...AI, language }] }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...AI, language: 'xx' }] }))).toHaveLength(1);
  });

  it('keeps at least one section of the minutes of meeting', () => {
    expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...AI, mom_sections: [] }] }))).toEqual(['sources.0.mom_sections=notetaker.validation.sections']);
  });

  it('keeps a console’s own chat line to 500 characters and lets it be empty', () => {
    expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...AI, consent_message: '' }] }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...AI, consent_message: 'x'.repeat(501) }] }))).toEqual(['sources.0.consent_message=notetaker.validation.tooLong:{"max":500}']);
  });

  it('allows twenty rules in a console, not twenty-one', () => {
    const rules = (n: number) => Array.from({ length: n }, (_, i) => ({ ...RULE, id: `rule-${i + 1}`, targets: 'a@duncit.com' }));
    expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...AI, deliveries: rules(20) }] }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...AI, deliveries: rules(21) }] }))).toEqual(['sources.0.deliveries=notetaker.validation.rules.tooMany:{"max":20}']);
  });

  it('opens a language it does not offer as auto', () => {
    expect(toNotetakerSettingsValues({ ...STORED, default_language: 'xx' }).default_language).toBe('auto');
  });

  it('lets the alert address be empty, and refuses one that is not an address', () => {
    expect(issuesOf(schema.safeParse({ ...INPUT, alert_email: '' }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, alert_email: 'ops@duncit.com' }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, alert_email: 'ops' }))).toEqual(['alert_email=notetaker.validation.email']);
  });

  it('keeps the silence line to 500 characters and lets it be empty', () => {
    expect(issuesOf(schema.safeParse({ ...INPUT, silence_message: '' }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, silence_message: 'x'.repeat(501) }))).toEqual(['silence_message=notetaker.validation.tooLong:{"max":500}']);
  });

  it('turns typed numbers into numbers', () => {
    expect(schema.parse({ ...INPUT, max_minutes: '120' }).max_minutes).toBe(120);
  });

  it.each(Object.entries(NOTETAKER_SETTINGS_BOUNDS))('holds %s to its bounds, whole numbers only', (field, [min, max]) => {
    const message = `${field}=notetaker.validation.number:${JSON.stringify({ min, max })}`;
    expect(issuesOf(schema.safeParse({ ...INPUT, [field]: min }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, [field]: max }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ ...INPUT, [field]: min - 1 }))).toEqual([message]);
    expect(issuesOf(schema.safeParse({ ...INPUT, [field]: max + 1 }))).toEqual([message]);
    expect(issuesOf(schema.safeParse({ ...INPUT, [field]: min + 0.5 }))).toEqual([message]);
    expect(issuesOf(schema.safeParse({ ...INPUT, [field]: 'abc' }))).toEqual([message]);
  });

  it('needs a bot name of at most 60 characters and a consent message of at most 500', () => {
    const sources = [{ ...AI, bot_name: ' ' }];
    expect(issuesOf(schema.safeParse({ ...INPUT, sources, consent_message: '' }))).toEqual([
      'sources.0.bot_name=notetaker.validation.required',
      'consent_message=notetaker.validation.required',
    ]);
    expect(issuesOf(schema.safeParse({ ...INPUT, sources: [{ ...sources[0], bot_name: 'x'.repeat(61) }], consent_message: 'y'.repeat(501) }))).toEqual([
      'sources.0.bot_name=notetaker.validation.tooLong:{"max":60}',
      'consent_message=notetaker.validation.tooLong:{"max":500}',
    ]);
  });
});
