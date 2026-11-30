import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  makeWaAddLeadsSchema,
  makeWaAiFilterSchema,
  makeWaAiMessageSchema,
  makeWaBroadcastSchema,
  makeWaBulkEditSchema,
  makeWaLeadEditSchema,
  makeWaLeadListSchema,
  makeWaMessageSchema,
  makeWaRowRangeSchema,
  toWaRowRange,
  waRowRangeDefaults,
  makeWaResolveLogSchema,
  makeWaSafetySchema,
  toWaBulkUpdate,
  toWaLeadEditInput,
  toWaLeadEditValues,
  WA_FORM_LIMITS,
  WA_LEAD_STAGES,
  WA_SAFETY_CAPS,
  waAddLeadsDefaults,
  waAiMessageDefaults,
  waBroadcastDefaults,
  waBulkEditDefaults,
  waLeadListDefaults,
  waMessageDefaults,
} from '../src/schemas';

const t = (key: string) => key;
type Parsed = { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } };
const issues = (result: Parsed) => (result.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`);
const server = (file: string) => readFileSync(join(__dirname, '../../../server/src/modules/crm/whatsapp', file), 'utf8');

describe('message', () => {
  const schema = makeWaMessageSchema(t);

  it('takes a text, or a file with or without a caption', () => {
    expect(schema.safeParse({ ...waMessageDefaults, text: ' Hi ' }).data?.text).toBe('Hi');
    expect(schema.safeParse({ ...waMessageDefaults, kind: 'IMAGE', media_url: 'https://x.test/a.jpg' }).success).toBe(true);
  });

  it('refuses an empty message, a missing file and text past WhatsApp’s length', () => {
    expect(issues(schema.safeParse({ ...waMessageDefaults, text: '  ' }))).toEqual(['text: crmWa.form.messageRequired']);
    expect(issues(schema.safeParse({ ...waMessageDefaults, text: 'x'.repeat(4_097) }))).toEqual(['text: crmWa.form.messageTooLong']);
    expect(issues(schema.safeParse({ ...waMessageDefaults, kind: 'VIDEO', text: 'x'.repeat(1_025) }))).toEqual([
      'media_url: crmWa.form.fileRequired',
      'text: crmWa.form.captionTooLong',
    ]);
    expect(schema.safeParse({ ...waMessageDefaults, kind: 'STICKER', text: 'x' }).success).toBe(false);
  });

  it('asks a bulk send for a name too', () => {
    const bulk = makeWaBroadcastSchema(t);
    expect(issues(bulk.safeParse({ ...waBroadcastDefaults, text: 'Hi' }))).toEqual(['name: crmWa.form.nameRequired']);
    expect(bulk.safeParse({ ...waBroadcastDefaults, name: 'Run', text: 'Hi' }).success).toBe(true);
  });
});

describe('sending limits', () => {
  const schema = makeWaSafetySchema(t);
  const valid = {
    daily_limit: 60, hourly_limit: 15, new_contacts_daily_limit: 30, min_gap_seconds: 45, max_gap_seconds: 120, send_from: '09:00', send_until: '21:00',
    cooldown_days: 7, max_consecutive_failures: 3, check_numbers: true, opt_out_keywords: ['stop'], opt_out_footer: '', auto_pause: true, sync_messages: true,
  };
  const bad = (patch: Record<string, unknown>) => issues(schema.safeParse({ ...valid, ...patch }));

  it('accepts the defaults and refuses anything past a ceiling', () => {
    expect(schema.safeParse(valid).success).toBe(true);
    expect(bad({ daily_limit: WA_SAFETY_CAPS.daily + 1 })).toEqual(['daily_limit: crmWa.form.between']);
    expect(bad({ min_gap_seconds: 5 })).toEqual(['min_gap_seconds: crmWa.form.between']);
    expect(bad({ hourly_limit: 1.5 })).toContain('hourly_limit: crmWa.form.numberRequired');
    expect(bad({ cooldown_days: Number.NaN })).toEqual(['cooldown_days: crmWa.form.numberRequired']);
    expect(bad({ send_from: '9am' })).toContain('send_from: crmWa.form.timeInvalid');
    expect(bad({ opt_out_keywords: [] })).toEqual(['opt_out_keywords: crmWa.form.keywordRequired']);
  });

  it('refuses limits that contradict each other', () => {
    expect(bad({ max_gap_seconds: 30 })).toEqual(['max_gap_seconds: crmWa.form.gapOrder']);
    expect(bad({ send_until: '08:00' })).toEqual(['send_until: crmWa.form.hoursOrder']);
    expect(bad({ new_contacts_daily_limit: 61 })).toEqual(['new_contacts_daily_limit: crmWa.form.newOverDaily']);
  });

  it('states the same ceilings as the server', () => {
    const caps = server('whatsapp.safety.ts');
    const num = (key: string) => Number(caps.match(new RegExp(`${key}: ([\\d_]+)`))?.[1].replaceAll('_', ''));
    expect({ daily: num('daily'), hourly: num('hourly'), minGap: num('minGapSeconds'), maxGap: num('maxGapSeconds'), cooldown: num('cooldownDays'), failures: num('failures') }).toEqual(WA_SAFETY_CAPS);
    expect([num('keywords'), num('keywordLength'), num('footerLength')]).toEqual([WA_FORM_LIMITS.keywords, WA_FORM_LIMITS.keyword, WA_FORM_LIMITS.footer]);
  });
});

describe('leads and lists', () => {
  it('names a list', () => {
    const schema = makeWaLeadListSchema(t);
    expect(issues(schema.safeParse(waLeadListDefaults))).toEqual(['name: crmWa.form.nameRequired']);
    expect(issues(schema.safeParse({ name: 'x'.repeat(81), description: 'y'.repeat(301) }))).toEqual(['name: crmWa.form.tooLong', 'description: crmWa.form.tooLong']);
  });

  it('checks a lead’s fields and stage', () => {
    const schema = makeWaLeadEditSchema(t);
    const lead = { name: '', city: '', area: '', state: '', user_type: '', language: '', stage: 'NEW', tags: [], list_ids: [], notes: '', do_not_campaign: false, do_not_campaign_reason: '' };
    expect(schema.safeParse(lead).success).toBe(true);
    expect(schema.safeParse({ ...lead, stage: 'WON' }).success).toBe(false);
    expect(issues(schema.safeParse({ ...lead, tags: ['x'.repeat(41)] }))).toEqual(['tags.0: crmWa.form.tagTooLong']);
    expect(issues(schema.safeParse({ ...lead, tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }))).toEqual(['tags: crmWa.form.tooManyTags']);
    expect(server('whatsapp.model.ts')).toContain(WA_LEAD_STAGES.map((s) => `'${s}'`).join(', '));
  });

  it('shows a lead in its form and sends back only what one save may change', () => {
    const lead = { name: 'Asha', stage: 'REPLIED', tags: ['yoga'], list_ids: ['l1', 'gone'], do_not_campaign: true, do_not_campaign_reason: 'staff', city: 'Lucknow' };
    const values = toWaLeadEditValues(lead);
    expect(values).toEqual({
      name: 'Asha', city: 'Lucknow', area: '', state: '', user_type: '', language: '', stage: 'REPLIED', tags: ['yoga'], list_ids: ['l1', 'gone'], notes: '',
      do_not_campaign: true, do_not_campaign_reason: 'staff',
    });
    // Nothing about the flag changed, and lists that could not be read are left alone.
    const same = toWaLeadEditInput(values, lead, null);
    expect(same).not.toHaveProperty('do_not_campaign');
    expect(same).not.toHaveProperty('list_ids');
    expect(toWaLeadEditInput(values, lead, ['l1']).list_ids).toEqual(['l1']);
    expect(toWaLeadEditInput({ ...values, do_not_campaign: false }, lead, null)).toMatchObject({ do_not_campaign: false, do_not_campaign_reason: 'staff' });
    expect(toWaLeadEditInput({ ...values, do_not_campaign_reason: 'asked' }, lead, null)).toMatchObject({ do_not_campaign: true, do_not_campaign_reason: 'asked' });
  });

  it('fills the form of a lead with no details, and reads an unknown stage as new', () => {
    const bare = { name: '', stage: 'LEGACY', tags: [], list_ids: [], do_not_campaign: false, area: 'A', state: 'S', user_type: 'U', language: 'L', notes: 'N' };
    const values = toWaLeadEditValues(bare);
    expect(values).toMatchObject({ stage: 'NEW', city: '', area: 'A', state: 'S', user_type: 'U', language: 'L', notes: 'N', do_not_campaign_reason: '' });
    expect(toWaLeadEditInput({ ...values, do_not_campaign: true, do_not_campaign_reason: '' }, { do_not_campaign: true }, null)).not.toHaveProperty('do_not_campaign');
  });

  it('takes contacts without tags or a list', () => {
    expect(makeWaAddLeadsSchema(t).safeParse(waAddLeadsDefaults).success).toBe(true);
  });

  it('changes many leads only when something is chosen, and sends only that', () => {
    const schema = makeWaBulkEditSchema(t);
    expect(issues(schema.safeParse(waBulkEditDefaults))).toEqual(['add_tags: crmWa.form.nothingChosen']);
    expect(issues(schema.safeParse({ ...waBulkEditDefaults, do_not_campaign_reason: 'why' }))).toEqual(['add_tags: crmWa.form.nothingChosen']);
    expect(schema.safeParse({ ...waBulkEditDefaults, campaign: 'EXCLUDE' }).success).toBe(true);
    expect(toWaBulkUpdate({ ...waBulkEditDefaults, add_tags: ['yoga'], city: 'Lucknow', stage: 'REPLIED', campaign: 'EXCLUDE', do_not_campaign_reason: 'staff' })).toEqual({
      add_tags: ['yoga'],
      city: 'Lucknow',
      stage: 'REPLIED',
      do_not_campaign: true,
      do_not_campaign_reason: 'staff',
    });
    expect(toWaBulkUpdate({ ...waBulkEditDefaults, remove_list_ids: ['l1'], do_not_campaign_reason: 'unused' })).toEqual({ remove_list_ids: ['l1'] });
    expect(toWaBulkUpdate({ ...waBulkEditDefaults, campaign: 'INCLUDE' })).toEqual({ do_not_campaign: false, do_not_campaign_reason: '' });
  });
});

describe('AI and log forms', () => {
  it('asks for a goal and a sentence', () => {
    expect(issues(makeWaAiMessageSchema(t).safeParse(waAiMessageDefaults))).toEqual(['goal: crmWa.form.goalRequired']);
    expect(issues(makeWaAiFilterSchema(t).safeParse({ prompt: ' ' }))).toEqual(['prompt: crmWa.form.promptRequired']);
    expect(makeWaAiFilterSchema(t).safeParse({ prompt: 'runners in Lucknow' }).success).toBe(true);
  });

  it('takes a log note up to its length', () => {
    expect(makeWaResolveLogSchema(t).safeParse({ note: '' }).success).toBe(true);
    expect(issues(makeWaResolveLogSchema(t).safeParse({ note: 'x'.repeat(501) }))).toEqual(['note: crmWa.form.tooLong']);
  });
});

describe('row range', () => {
  const schema = makeWaRowRangeSchema(t, 100);

  it('takes whole rows inside the view, a single row included', () => {
    expect(toWaRowRange(schema.parse({ from: ' 1 ', to: '100' }))).toEqual({ from: 1, to: 100 });
    expect(schema.safeParse({ from: '7', to: '7' }).success).toBe(true);
  });

  it('refuses blanks, fractions, zero, rows past the end and a backwards range', () => {
    expect(issues(schema.safeParse(waRowRangeDefaults))).toEqual(['from: crmWaLeads.rows.whole', 'to: crmWaLeads.rows.whole']);
    expect(issues(schema.safeParse({ from: '0', to: '1.5' }))).toEqual(['from: crmWaLeads.rows.whole', 'to: crmWaLeads.rows.whole']);
    expect(issues(schema.safeParse({ from: '101', to: '101' }))).toEqual(['from: crmWaLeads.rows.past', 'to: crmWaLeads.rows.past']);
    expect(issues(schema.safeParse({ from: '9', to: '3' }))).toEqual(['to: crmWaLeads.rows.order']);
  });
});
