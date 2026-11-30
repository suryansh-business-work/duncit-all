// The CRM's own custom fields come from the database; here there is one of each kind.
jest.mock('../../crmAudience.custom', () => ({
  customFields: jest.fn(async () => [
    { key: 'custom:seats', group: 'CUSTOM', kind: 'NUMBER', path: 'dynamic_values.seats', lead_types: ['VENUE_LEAD'], label: 'Seats', choices: [] },
  ]),
}));

// Where places are on the map is the Location list's business; here every city is on it but Atlantis.
jest.mock('../../crmAudience.lookups', () => ({
  areaCentre: jest.fn(async (city: string) => (city === 'Atlantis' ? null : { lat: 18.52, lng: 73.86 })),
}));

import { Types } from 'mongoose';
import { areaCentre } from '../../crmAudience.lookups';
import { cleanDefinition, fieldMap } from '../../crmAudience.validate';
import { CRM_AUDIENCE_FIELDS } from '../../crmAudience.fields';
import { LIMITS, NONE_OPTION, type CrmAudienceRule } from '../../crmAudience.types';

/**
 * A definition that cannot be answered is refused, by group and filter, rather
 * than saved without the part that could not be read.
 */

const rule = (field: string, op: string, rest: Partial<CrmAudienceRule> = {}): CrmAudienceRule => ({ field, op, ...rest });
const FINE = rule('has_email', 'is_true');
const one = (...rules: CrmAudienceRule[]) => ({ lead_types: ['VENUE_LEAD'], groups: [{ rules }] });

const refusal = (message: string, field?: string) => ({ message, extensions: { code: 'BAD_USER_INPUT', ...(field ? { field } : {}) } });

describe('lead types', () => {
  it.each([[undefined], [null], [[]]])('%p is refused: there is nothing to draw from', async (lead_types) => {
    await expect(cleanDefinition({ lead_types })).rejects.toMatchObject(refusal('Pick at least one lead type', 'lead_types'));
  });

  it('one it does not know is refused, even beside one it does', async () => {
    await expect(cleanDefinition({ lead_types: ['GHOST_LEAD'] })).rejects.toMatchObject(refusal('Pick at least one lead type', 'lead_types'));
    await expect(cleanDefinition({ lead_types: ['HOST_LEAD', 'GHOST_LEAD'] })).rejects.toMatchObject(refusal('Unknown lead type', 'lead_types'));
  });

  it('are kept once each, in the CRM’s own order', async () => {
    const clean = await cleanDefinition({ lead_types: ['COMMUNITY_LEAD', 'VENUE_LEAD', 'COMMUNITY_LEAD'] });
    expect(clean).toEqual({ lead_types: ['VENUE_LEAD', 'COMMUNITY_LEAD'], search: '', match: 'ALL', groups: [] });
  });

  it('may be the CRM’s WhatsApp leads, which come last', async () => {
    expect((await cleanDefinition({ lead_types: ['WA_USER_LEAD', 'HOST_LEAD'] })).lead_types).toEqual(['HOST_LEAD', 'WA_USER_LEAD']);
  });
});

describe('the search', () => {
  const search = async (text?: string | null) => (await cleanDefinition({ lead_types: ['VENUE_LEAD'], search: text })).search;

  it('is trimmed, and nothing when there is none', async () => {
    expect(await search('  Baner cafe ')).toBe('Baner cafe');
    for (const none of [undefined, null, '', '   ']) expect(await search(none)).toBe('');
  });

  it('is at most two hundred characters once trimmed', async () => {
    const longest = 'x'.repeat(LIMITS.text);
    expect(await search(` ${longest} `)).toBe(longest);
    await expect(search(`${longest}x`)).rejects.toMatchObject(refusal('Keep the search under 200 characters', 'search'));
  });
});

describe('match', () => {
  it('is ALL unless it says ANY, on the definition and on each group', async () => {
    const clean = await cleanDefinition({ lead_types: ['VENUE_LEAD'], match: 'ANY', groups: [{ rules: [FINE] }, { match: 'ANY', rules: [FINE] }] });
    expect(clean.match).toBe('ANY');
    expect(clean.groups.map((group) => group.match)).toEqual(['ALL', 'ANY']);
  });

  it('anything else is refused', async () => {
    await expect(cleanDefinition({ lead_types: ['VENUE_LEAD'], match: 'SOME' })).rejects.toMatchObject(refusal('Match must be ALL or ANY'));
    await expect(cleanDefinition({ lead_types: ['VENUE_LEAD'], groups: [{ match: 'all', rules: [FINE] }] })).rejects.toMatchObject(
      refusal('Match must be ALL or ANY')
    );
  });
});

describe('a place to measure from', () => {
  const near = (city: string, area = '') => rule('near', 'near', { values: [city, area, '5'] });

  it('that cannot be put on the map is refused, by group and filter', async () => {
    const input = { lead_types: ['VENUE_LEAD'], groups: [{ rules: [FINE] }, { rules: [FINE, near('Atlantis')] }] };
    await expect(cleanDefinition(input)).rejects.toMatchObject(refusal('Group 2, filter 2: that place cannot be put on the map yet', 'groups'));
  });

  it('is looked up by its city and area, and only for a filter that measures', async () => {
    jest.mocked(areaCentre).mockClear();
    const clean = await cleanDefinition(one(FINE, near('Pune', 'Baner')));
    expect(clean.groups[0].rules[1]).toEqual({ field: 'near', op: 'near', value: null, values: ['Pune', 'Baner', '5'] });
    expect(jest.mocked(areaCentre).mock.calls).toEqual([['Pune', 'Baner']]);
  });
});

describe('groups', () => {
  it('one with no filters says nothing and is left out', async () => {
    const clean = await cleanDefinition({ lead_types: ['VENUE_LEAD'], groups: [null, { rules: [] }, { rules: null }, { rules: [FINE] }] });
    expect(clean.groups).toEqual([{ match: 'ALL', rules: [{ field: 'has_email', op: 'is_true', value: null, values: [] }] }]);
  });

  it('are limited in number and in length', async () => {
    const groups = (n: number) => Array.from({ length: n }, () => ({ rules: [FINE] }));
    await expect(cleanDefinition({ lead_types: ['VENUE_LEAD'], groups: groups(LIMITS.groups) })).resolves.toMatchObject({ match: 'ALL' });
    await expect(cleanDefinition({ lead_types: ['VENUE_LEAD'], groups: groups(LIMITS.groups + 1) })).rejects.toMatchObject(
      refusal('Use at most 10 groups of filters', 'groups')
    );

    const rules = (n: number) => Array.from({ length: n }, () => FINE);
    await expect(cleanDefinition({ lead_types: ['VENUE_LEAD'], groups: [{ rules: rules(LIMITS.rules) }] })).resolves.toMatchObject({ match: 'ALL' });
    await expect(cleanDefinition({ lead_types: ['VENUE_LEAD'], groups: [{ rules: [FINE] }, { rules: rules(LIMITS.rules + 1) }] })).rejects.toMatchObject(
      refusal('Group 2: use at most 20 filters', 'groups')
    );
  });
});

describe('a filter', () => {
  it('on a field that does not exist is refused, and says which filter it is', async () => {
    await expect(cleanDefinition({ lead_types: ['VENUE_LEAD'], groups: [{ rules: [FINE] }, { rules: [FINE, rule('gone', 'in', { values: ['x'] })] }] })).rejects.toMatchObject(
      refusal('Group 2, filter 2: that filter no longer exists', 'groups')
    );
  });

  it.each([
    ['has_email', 'in'],
    ['lead_status', 'is_true'],
    ['area', 'between'],
    ['quality_score', 'contains'],
    ['created_at', 'gte'],
    ['last_call', 'between'],
    ['follow_up', 'not_last_days'],
    ['near', 'in'],
    ['custom:seats', 'contains'],
    ['lead_status', ''],
  ])('cannot ask %s “%s”', async (field, op) => {
    await expect(cleanDefinition(one(rule(field, op, { value: '1', values: ['1', '2'] })))).rejects.toMatchObject(
      refusal('Group 1, filter 1: pick how to compare it', 'groups')
    );
  });

  it('on a custom field is as good as one on a built-in', async () => {
    const clean = await cleanDefinition(one(rule('custom:seats', 'gte', { value: ' 20 ' })));
    expect(clean.groups[0].rules).toEqual([{ field: 'custom:seats', op: 'gte', value: '20', values: [] }]);
  });
});

describe('the value a filter carries', () => {
  const id = new Types.ObjectId().toHexString();
  const long = 'x'.repeat(LIMITS.text + 1);

  it.each<[string, CrmAudienceRule, string]>([
    ['no value picked', rule('lead_status', 'in'), 'pick at least one value'],
    ['an empty list', rule('lead_status', 'not_in', { values: [] }), 'pick at least one value'],
    ['too many values', rule('lead_status', 'in', { values: Array.from({ length: LIMITS.values + 1 }, (_v, i) => `v${i}`) }), 'pick at most 200 values'],
    ['a value that is too long', rule('lead_status', 'in', { values: ['New', long] }), 'keep each value under 200 characters'],
    ['text that is too long', rule('area', 'contains', { value: long }), 'keep each value under 200 characters'],
    ['an id that is not one', rule('super_category', 'in', { values: [id, 'not-an-id'] }), 'pick a value from the list'],
    ['no text to look for', rule('area', 'contains', { value: '   ' }), 'type what to look for'],
    ['no text to leave out', rule('area', 'not_contains'), 'type what to look for'],
    ['no number', rule('quality_score', 'gte', { value: '' }), 'enter a number'],
    ['words for a number', rule('quality_score', 'lte', { value: 'high' }), 'enter a number'],
    ['a number without end', rule('quality_score', 'gte', { value: 'Infinity' }), 'enter a number'],
    ['one end of a range', rule('quality_score', 'between', { values: ['10'] }), 'enter both numbers'],
    ['a backwards range', rule('quality_score', 'between', { values: ['10', '9'] }), 'the first number must not be above the second'],
    ['one end of a date range', rule('created_at', 'between', { values: ['2026-11-01', ''] }), 'pick both dates'],
    ['a date that is not one', rule('created_at', 'between', { values: ['soon', '2026-11-01'] }), 'pick both dates'],
    ['dates backwards', rule('follow_up', 'between', { values: ['2026-11-02', '2026-11-01'] }), 'the first date must not be after the second'],
    ['no days', rule('last_call', 'last_days'), 'enter a whole number of days from 1 to 3650'],
    ['zero days', rule('last_call', 'last_days', { value: '0' }), 'enter a whole number of days from 1 to 3650'],
    ['part of a day', rule('created_at', 'not_last_days', { value: '1.5' }), 'enter a whole number of days from 1 to 3650'],
    ['more days than it keeps', rule('follow_up', 'next_days', { value: '3651' }), 'enter a whole number of days from 1 to 3650'],
    ['no place', rule('near', 'near', { values: ['', '', '5'] }), 'pick a city'],
    ['no place and no distance', rule('near', 'near'), 'pick a city'],
    ['no distance', rule('near', 'near', { values: ['Pune', ''] }), 'enter a distance from 0.5 to 50 km'],
    ['too short a distance', rule('near', 'near', { values: ['Pune', '', '0.4'] }), 'enter a distance from 0.5 to 50 km'],
    ['too long a distance', rule('near', 'near', { values: ['Pune', 'Baner', '50.1'] }), 'enter a distance from 0.5 to 50 km'],
    ['words for a distance', rule('near', 'near', { values: ['Pune', 'Baner', 'far'] }), 'enter a distance from 0.5 to 50 km'],
  ])('%s is refused', async (_what, bad, problem) => {
    await expect(cleanDefinition(one(FINE, bad))).rejects.toMatchObject(refusal(`Group 1, filter 2: ${problem}`, 'groups'));
  });

  it.each<[string, CrmAudienceRule]>([
    ['exactly the most values', rule('lead_status', 'in', { values: Array.from({ length: LIMITS.values }, (_v, i) => `v${i}`) })],
    ['text of exactly the longest length', rule('area', 'contains', { value: 'x'.repeat(LIMITS.text) })],
    ['an id', rule('super_category', 'in', { values: [id] })],
    ['nothing set, on a field of ids', rule('super_category', 'not_in', { values: [NONE_OPTION] })],
    ['a negative number', rule('quality_score', 'gte', { value: '-1.5' })],
    ['a range of one number', rule('quality_score', 'between', { values: ['7', '7'] })],
    ['a range of one day', rule('created_at', 'between', { values: ['2026-11-01', '2026-11-01'] })],
    ['one day', rule('last_call', 'not_last_days', { value: '1' })],
    ['the most days', rule('last_call', 'last_days', { value: '3650' })],
    ['the shortest distance', rule('near', 'near', { values: ['Pune', '', '0.5'] })],
    ['the longest distance', rule('near', 'near', { values: ['Pune', 'Baner', '50'] })],
    ['an op that takes none', rule('last_call', 'never')],
  ])('%s is kept', async (_what, good) => {
    const clean = await cleanDefinition(one(good));
    expect(clean.groups[0].rules[0]).toEqual({ field: good.field, op: good.op, value: good.value ?? null, values: good.values ?? [] });
  });

  // The filter compares whole days on the admin's clock, so a date it cannot read as
  // yyyy-MM-dd would be compared with nothing at all — silently.
  it.each([['5 Nov 2026'], ['11/05/2026'], ['2026']])('a date written %p is refused rather than compared with nothing', async (date) => {
    await expect(cleanDefinition(one(rule('created_at', 'between', { values: [date, date] })))).rejects.toMatchObject(
      refusal('Group 1, filter 1: pick both dates', 'groups')
    );
  });
});

describe('fieldMap', () => {
  it('holds every built-in field and the CRM’s own', async () => {
    const fields = await fieldMap();
    expect(fields.size).toBe(CRM_AUDIENCE_FIELDS.length + 1);
    expect(fields.get('custom:seats')).toMatchObject({ kind: 'NUMBER', path: 'dynamic_values.seats' });
    expect(fields.get('lead_status')).toMatchObject({ kind: 'ENUM' });
  });
});
