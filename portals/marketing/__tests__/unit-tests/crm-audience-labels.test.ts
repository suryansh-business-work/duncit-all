import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { fieldLabel } from '../../src/pages/crm-audience-page/field-labels';
import { groupLabel, leadStatus, leadTypeLabel, opLabel, optionLabel } from '../../src/pages/crm-audience-page/labels';
import { groupSummaries, groupSummary, ruleSummary } from '../../src/pages/crm-audience-page/rule-summary';
import { LEAD_TYPES } from '../../src/pages/crm-audience-page/types';
import { crmFieldMap, makeCrmField } from '../mocks';

/**
 * Every word of the filter builder is looked up by a key the SERVER sends, so
 * what the server can send is read from the server: a filter added there with
 * no name here would show its key to the marketer.
 */
const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });

const serverFile = (name: string) => fs.readFileSync(path.resolve(process.cwd(), '../../server/src/modules/crm/marketing/crmAudience', name), 'utf8');
const fieldsSource = serverFile('crmAudience.fields.ts');
const typesSource = serverFile('crmAudience.types.ts');
const waSource = serverFile('../../whatsapp/whatsapp.model.ts');

/** The keys of CRM_AUDIENCE_FIELDS, as they are written there. */
const catalogue = fieldsSource.slice(fieldsSource.indexOf('CRM_AUDIENCE_FIELDS: readonly FieldDef[] = ['));
const fieldKeys = [...catalogue.matchAll(/(?:^ +(?:flag|yesNo|num|pick|stored|text|seen)\('([a-z_]+)'|\{ key: '([a-z_]+)')/gm)].map((match) => match[1] ?? match[2]);
const listIn = (source: string, name: string) => {
  const from = source.slice(source.indexOf(`export const ${name}`));
  return [...from.slice(0, from.indexOf(']')).matchAll(/'([A-Z_]+)'/g)].map((match) => match[1]);
};
const opsBlock = typesSource.slice(typesSource.indexOf('OPS_BY_KIND'), typesSource.indexOf('};', typesSource.indexOf('OPS_BY_KIND')));
const ops = [...new Set([...opsBlock.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]))];

describe('names for what the server sends', () => {
  it('every filter has one of its own', () => {
    expect(fieldKeys.length).toBeGreaterThan(60);
    expect(new Set(fieldKeys).size).toBe(fieldKeys.length);
    expect(fieldKeys).toContain('gst_applicable');
    const unnamed = fieldKeys.filter((key) => fieldLabel(t, { key, label: '' }) === key);
    expect(unnamed).toEqual([]);
  });

  it('every section has one', () => {
    const groups = listIn(typesSource, 'FIELD_GROUPS');
    expect(groups).toHaveLength(19);
    expect(groups.filter((group) => groupLabel(t, group) === group)).toEqual([]);
  });

  it('every comparison has one', () => {
    expect(ops).toHaveLength(19);
    // Some read as their own key (“contains”), so it is the copy key that is looked for.
    const keyOf = ((key: string) => key) as typeof t;
    expect(ops.filter((op) => !opLabel(keyOf, op).startsWith('marketing.crmAudience.ops.'))).toEqual([]);
    expect(ops.map((op) => opLabel(t, op)).filter((label) => label.includes('crmAudience'))).toEqual([]);
  });

  it('every email check result has one', () => {
    const results = listIn(fieldsSource, 'EMAIL_QUALITY_OPTIONS');
    expect(results).toHaveLength(7);
    const field = makeCrmField({ key: 'email_quality' });
    expect(results.filter((value) => optionLabel(t, field, { value, label: value }) === value)).toEqual([]);
  });

  it('every lead type has one', () => {
    expect(LEAD_TYPES.map((type) => leadTypeLabel(t, type))).toEqual(['Venue leads', 'Host leads', 'Creator leads', 'Community leads', 'Ecomm leads', 'WhatsApp leads']);
    expect(listIn(typesSource, 'AUDIENCE_LEAD_TYPES')).toEqual(['WA_USER_LEAD']);
  });

  it.each([
    ['wa_stage', 'WA_LEAD_STAGES', 6],
    ['wa_number_status', 'WA_NUMBER_STATUSES', 3],
  ])('every value of %s has one, as the CRM words it', (key, list, size) => {
    const stored = listIn(waSource, list);
    expect(stored).toHaveLength(size);
    const field = makeCrmField({ key });
    expect(stored.filter((value) => optionLabel(t, field, { value, label: value }) === value)).toEqual([]);
  });

  it('a WhatsApp lead’s stage says it is one among the CRM’s statuses, and only there', () => {
    const status = makeCrmField({ key: 'lead_status' });
    for (const stage of listIn(waSource, 'WA_LEAD_STAGES')) {
      const alone = optionLabel(t, makeCrmField({ key: 'wa_stage' }), { value: stage, label: stage });
      expect(optionLabel(t, status, { value: stage, label: stage })).toBe(`${alone} (WhatsApp lead)`);
      expect(leadStatus(t, { lead_type: 'WA_USER_LEAD', lead_status: stage })).toBe(alone);
    }
    expect(optionLabel(t, status, { value: 'New', label: 'New' })).toBe('New');
    expect(leadStatus(t, { lead_type: 'HOST_LEAD', lead_status: 'NEW' })).toBe('NEW');
  });
});

describe('what has no name of ours', () => {
  it('a custom CRM field goes by its own label', () => {
    expect(fieldLabel(t, { key: 'custom:tier', label: 'Tier' })).toBe('Tier');
  });

  it('a key from a newer server is shown as it is, rather than as nothing', () => {
    expect(fieldLabel(t, { key: 'brand_new', label: '' })).toBe('brand_new');
    expect(groupLabel(t, 'BRAND_NEW')).toBe('BRAND_NEW');
    expect(opLabel(t, 'brand_new')).toBe('brand_new');
    expect(leadTypeLabel(t, 'GHOST_LEAD')).toBe('GHOST_LEAD');
    expect(optionLabel(t, makeCrmField({ key: 'email_quality' }), { value: 'NEW', label: 'New' })).toBe('NEW');
    expect(optionLabel(t, makeCrmField({ key: 'member_platform' }), { value: 'TV', label: 'TV' })).toBe('TV');
    expect(optionLabel(t, makeCrmField({ key: 'wa_stage' }), { value: 'LOST', label: 'Lost' })).toBe('LOST');
    expect(optionLabel(t, makeCrmField({ key: 'wa_number_status' }), { value: 'BLOCKED', label: 'Blocked' })).toBe('BLOCKED');
  });

  it('a stored value is already what people call it, and “nothing set” is said', () => {
    expect(optionLabel(t, makeCrmField({ key: 'assigned_to' }), { value: 'u1', label: 'Ravi' })).toBe('Ravi');
    expect(optionLabel(t, makeCrmField({ key: 'assigned_to' }), { value: '__none__', label: '__none__' })).toBe('Nothing set');
    expect(optionLabel(t, makeCrmField({ key: 'member_platform' }), { value: 'IOS', label: 'IOS' })).toBe('iOS');
    expect(optionLabel(t, undefined, { value: 'x', label: 'X' })).toBe('X');
  });
});

describe('a saved filter in words', () => {
  const fields = crmFieldMap();
  const rule = (field: string, op: string, value: string | null = null, values: string[] = []) => ({ field, op, value, values });

  it('names its values the way the builder did', () => {
    expect(ruleSummary(t, rule('custom:tier', 'in', null, ['gold']), fields)).toBe('Tier is any of Gold');
    expect(ruleSummary(t, rule('city', 'not_in', null, ['Pune', '__none__']), fields)).toBe('City is none of Pune, Nothing set');
    expect(ruleSummary(t, rule('area', 'contains', 'Baner'), fields)).toBe('Area contains Baner');
    expect(ruleSummary(t, rule('last_call', 'never'), fields)).toBe('Call never');
  });

  it('leaves an unasked-for part out, and keeps a value that is no longer offered', () => {
    expect(ruleSummary(t, rule('near', 'near', null, ['Pune', '', '5']), fields)).toBe('Near a place within a distance of Pune, 5');
    expect(ruleSummary(t, rule('city', 'in', null, ['Agra']), fields)).toBe('City is any of Agra');
  });

  it('a group is joined the way it is matched', () => {
    const rules = [rule('has_email', 'is_true'), rule('city', 'in', null, ['Pune'])];
    expect(groupSummary(t, { match: 'ALL', rules }, fields)).toBe('Has an email Yes and City is any of Pune');
    expect(groupSummary(t, { match: 'ANY', rules }, fields)).toBe('Has an email Yes or City is any of Pune');
    const groups = rules.map((rule) => ({ match: 'ALL' as const, rules: [rule] }));
    expect(groupSummaries(t, 'ALL', groups, fields)).toEqual(['Has an email Yes', 'and City is any of Pune']);
    expect(groupSummaries(t, 'ANY', groups, fields)).toEqual(['Has an email Yes', 'or City is any of Pune']);
    expect(groupSummaries(t, 'ANY', [], fields)).toEqual([]);
  });
});
