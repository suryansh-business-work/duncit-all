jest.mock('../../crmAudience.custom', () => ({
  customFields: jest.fn(async () => [
    {
      key: 'custom:seats',
      group: 'CUSTOM',
      kind: 'NUMBER',
      path: 'dynamic_values.seats',
      lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
      label: 'Seats',
      choices: [],
    },
  ]),
}));

import { ANSWERS } from '../../crmAudience.conditions';
import { compileDefinition } from '../../crmAudience.compile';
import { CRM_AUDIENCE_FIELDS } from '../../crmAudience.fields';
import { LookupCache } from '../../crmAudience.lookups';
import { FIELD_GROUPS, OPS_BY_KIND, type CrmAudienceDefinition, type CrmAudienceRule } from '../../crmAudience.types';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';

/** How filters join inside a group, how groups join, and which lead types each one touches. */

const rule = (field: string, op: string, rest: Partial<CrmAudienceRule> = {}): CrmAudienceRule => ({ field, op, ...rest });
const STATUS = rule('lead_status', 'in', { values: ['New'] });
const CITY = rule('city', 'in', { values: ['Pune'] });
const CAPACITY = rule('capacity_min', 'gte', { value: '50' });
const FOLLOWERS = rule('followers_count', 'gte', { value: '1000' });

const IS_NEW = { lead_status: { $in: ['New'] } };
const IN_PUNE = { city: { $in: ['Pune'] } };
const BIG = { capacity_min: { $gte: 50 } };

const define = (over: Partial<CrmAudienceDefinition>): CrmAudienceDefinition => ({ lead_types: ['VENUE_LEAD'], match: 'ALL', groups: [], ...over });

describe('joining', () => {
  it('no filters is every lead of those types', async () => {
    const compiled = await compileDefinition(define({ lead_types: ['VENUE_LEAD', 'HOST_LEAD'] }));
    expect([...compiled]).toEqual([
      ['VENUE_LEAD', {}],
      ['HOST_LEAD', {}],
    ]);
  });

  it('one filter is itself, with nothing wrapped around it', async () => {
    const compiled = await compileDefinition(define({ groups: [{ match: 'ALL', rules: [STATUS] }] }));
    expect(compiled.get('VENUE_LEAD')).toEqual(IS_NEW);
  });

  it('a group’s filters are all needed with ALL, and any one is enough with ANY', async () => {
    const rules = [STATUS, CITY];
    expect((await compileDefinition(define({ groups: [{ match: 'ALL', rules }] }))).get('VENUE_LEAD')).toEqual({ $and: [IS_NEW, IN_PUNE] });
    expect((await compileDefinition(define({ groups: [{ match: 'ANY', rules }] }))).get('VENUE_LEAD')).toEqual({ $or: [IS_NEW, IN_PUNE] });
  });

  it('the groups are joined the definition’s own way, whatever joins the filters inside them', async () => {
    const groups: CrmAudienceDefinition['groups'] = [
      { match: 'ANY', rules: [STATUS, CITY] },
      { match: 'ALL', rules: [CAPACITY] },
    ];
    expect((await compileDefinition(define({ match: 'ALL', groups }))).get('VENUE_LEAD')).toEqual({ $and: [{ $or: [IS_NEW, IN_PUNE] }, BIG] });
    expect((await compileDefinition(define({ match: 'ANY', groups }))).get('VENUE_LEAD')).toEqual({ $or: [{ $or: [IS_NEW, IN_PUNE] }, BIG] });
  });
});

describe('a filter only some lead types have', () => {
  it('narrows those and leaves the others as they were', async () => {
    const compiled = await compileDefinition(
      define({ lead_types: ['VENUE_LEAD', 'HOST_LEAD', 'CREATOR_LEAD'], groups: [{ match: 'ALL', rules: [CITY, CAPACITY, FOLLOWERS] }] })
    );
    expect(compiled.get('VENUE_LEAD')).toEqual({ $and: [IN_PUNE, BIG] });
    expect(compiled.get('HOST_LEAD')).toEqual(IN_PUNE);
    expect(compiled.get('CREATOR_LEAD')).toEqual({ $and: [IN_PUNE, { followers_count: { $gte: 1000 } }] });
  });

  it('takes its whole group out of the question for a type that has none of it', async () => {
    const compiled = await compileDefinition(
      define({
        lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
        match: 'ALL',
        groups: [
          { match: 'ANY', rules: [CAPACITY] },
          { match: 'ALL', rules: [STATUS] },
        ],
      })
    );
    expect(compiled.get('VENUE_LEAD')).toEqual({ $and: [BIG, IS_NEW] });
    expect(compiled.get('HOST_LEAD')).toEqual(IS_NEW);
  });

  it('leaves a type with nothing else to ask unnarrowed', async () => {
    const compiled = await compileDefinition(define({ lead_types: ['VENUE_LEAD', 'HOST_LEAD'], groups: [{ match: 'ALL', rules: [CAPACITY] }] }));
    expect(compiled.get('HOST_LEAD')).toEqual({});
  });

  it('applies to a custom field too', async () => {
    const seats = rule('custom:seats', 'set');
    const compiled = await compileDefinition(
      define({ lead_types: ['HOST_LEAD', 'COMMUNITY_LEAD'], groups: [{ match: 'ALL', rules: [seats] }] })
    );
    expect(compiled.get('HOST_LEAD')).toEqual({ 'dynamic_values.seats': { $nin: ['', null] } });
    expect(compiled.get('COMMUNITY_LEAD')).toEqual({});
  });
});

describe('a custom field switched off since the list was saved', () => {
  it('matches nobody, rather than everybody', async () => {
    const gone = rule('custom:gone', 'set');
    expect((await compileDefinition(define({ groups: [{ match: 'ALL', rules: [CITY, gone] }] }))).get('VENUE_LEAD')).toEqual({
      $and: [IN_PUNE, { _id: { $in: [] } }],
    });
  });
});

describe('the catalogue', () => {
  it('offers no field the compiler cannot answer', () => {
    const unanswered = CRM_AUDIENCE_FIELDS.filter((def) => !def.path && !ANSWERS[def.key]).map((def) => def.key);
    expect(unanswered).toEqual([]);
  });

  it('answers nothing it does not offer', () => {
    const offered = new Set(CRM_AUDIENCE_FIELDS.map((def) => def.key));
    expect(Object.keys(ANSWERS).filter((key) => !offered.has(key))).toEqual([]);
  });

  it('names each field once, in a section that exists, with a kind that can be asked something', () => {
    const keys = CRM_AUDIENCE_FIELDS.map((def) => def.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const def of CRM_AUDIENCE_FIELDS) {
      expect(FIELD_GROUPS).toContain(def.group);
      expect(OPS_BY_KIND[def.kind].length).toBeGreaterThan(0);
    }
  });

  it('gives every list field its values from somewhere, and every restricted field a lead type that exists', () => {
    for (const def of CRM_AUDIENCE_FIELDS) {
      if (def.kind === 'ENUM') expect(Boolean(def.options?.length) !== Boolean(def.optionsFrom)).toBe(true);
      for (const type of def.lead_types ?? []) expect(CRM_LEAD_ENTITY_TYPES).toContain(type);
    }
  });
});

describe('LookupCache', () => {
  it('reads one answer once, however many filters ask for it, and never mixes two up', async () => {
    const cache = new LookupCache();
    const read = jest.fn(async () => ['a@x.com']);
    const other = jest.fn(async () => ['b@x.com']);

    const [first, second] = await Promise.all([cache.once('emails', read), cache.once('emails', read)]);
    expect(first).toBe(second);
    expect(read).toHaveBeenCalledTimes(1);
    expect(await cache.once('others', other)).toEqual(['b@x.com']);
  });

  it('belongs to one evaluation: the next one reads again', async () => {
    const read = jest.fn(async () => 1);
    await new LookupCache().once('n', read);
    await new LookupCache().once('n', read);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
