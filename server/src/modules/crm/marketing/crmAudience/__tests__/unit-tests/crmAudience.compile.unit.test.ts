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
import { AUDIENCE_LEAD_TYPES, EVERYTHING, FIELD_GROUPS, NOTHING, OPS_BY_KIND, type AudienceLeadType, type CrmAudienceDefinition, type CrmAudienceRule } from '../../crmAudience.types';
import { WA_ANSWERS } from '../../crmAudience.wa';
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

const define = (over: Partial<CrmAudienceDefinition>): CrmAudienceDefinition => ({ lead_types: ['VENUE_LEAD'], search: '', match: 'ALL', groups: [], ...over });
const compiled = async (type: AudienceLeadType, over: Partial<CrmAudienceDefinition>) => (await compileDefinition(define({ lead_types: [type], ...over }))).get(type);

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

describe('a search', () => {
  const asked = async (type: AudienceLeadType) => JSON.stringify(await compiled(type, { search: 'Baner (West)' }), (_key, value) => (value instanceof RegExp ? String(value) : value));

  it('is needed beside the groups, however they are joined', async () => {
    const groups: CrmAudienceDefinition['groups'] = [
      { match: 'ALL', rules: [STATUS] },
      { match: 'ALL', rules: [CITY] },
    ];
    const any = await compiled('HOST_LEAD', { search: 'asha', match: 'ANY', groups });
    expect(any).toEqual({ $and: [await compiled('HOST_LEAD', { search: 'asha' }), { $or: [IS_NEW, IN_PUNE] }] });
  });

  it('looks in names and places, and in a handle or a website where there is one', async () => {
    const found = String(/Baner \(West\)/i);
    const at = (path: string) => `{"${path}":${JSON.stringify(found)}}`;
    const venue = await asked('VENUE_LEAD');
    for (const path of ['venue_name', 'city', 'area', 'website']) expect(venue).toContain(at(path));
    expect(venue).toContain('"contacts":{"$elemMatch":{"$and":[{"name"');
    expect(venue).not.toContain('handle');
    expect(await asked('CREATOR_LEAD')).toContain(at('handle'));
    const wa = await asked('WA_USER_LEAD');
    for (const path of ['name', 'push_name', 'city', 'area']) expect(wa).toContain(at(path));
    expect(wa).not.toContain('website');
  });

  it.each(AUDIENCE_LEAD_TYPES)('of %s never looks in an address or a number', async (type) => {
    const paths = new Set<string>();
    JSON.stringify(await compiled(type, { search: 'asha' }), (key, value) => {
      if (key && !key.startsWith('$') && Number.isNaN(Number(key))) paths.add(key);
      return value;
    });
    expect(paths.size).toBeGreaterThanOrEqual(4);
    expect([...paths].filter((path) => /email|phone|mobile|whatsapp/.test(path))).toEqual([]);
  });

  it('takes the text literally', async () => {
    const wa = (await compiled('WA_USER_LEAD', { search: 'a.c' })) as { $or: Record<string, RegExp>[] };
    const city = wa.$or.find((part) => part.city)?.city;
    expect(city?.test('xA.Cx')).toBe(true);
    expect(city?.test('abc')).toBe(false);
  });
});

describe('a WhatsApp lead', () => {
  const WA_ONLY = rule('wa_stage', 'in', { values: ['NEW'] });

  it('is asked of its own fields only, and the CRM’s leads are not asked of them', async () => {
    const groups: CrmAudienceDefinition['groups'] = [{ match: 'ALL', rules: [CITY, WA_ONLY, CAPACITY] }];
    const both = await compileDefinition(define({ lead_types: ['VENUE_LEAD', 'WA_USER_LEAD'], groups }));
    expect(both.get('VENUE_LEAD')).toEqual({ $and: [IN_PUNE, BIG] });
    expect(both.get('WA_USER_LEAD')).toEqual({ $and: [IN_PUNE, { stage: { $in: ['NEW', '', null] } }] });
  });

  it('keeps some fields under another name, and some it has only one value for', async () => {
    const only = (one: CrmAudienceRule) => compiled('WA_USER_LEAD', { groups: [{ match: 'ALL', rules: [one] }] });
    expect(await only(rule('lead_status', 'in', { values: ['CONTACTED'] }))).toEqual({ stage: { $in: ['CONTACTED'] } });
    expect(await only(rule('lead_status', 'not_in', { values: ['NEW'] }))).toEqual({ $nor: [{ stage: { $in: ['NEW', '', null] } }] });
    expect(await only(rule('created_at', 'set'))).toEqual({ imported_at: { $ne: null } });
    expect(await only(rule('updated_at', 'set'))).toEqual({ updated_at: { $ne: null } });
    expect(await only(rule('area', 'set'))).toEqual({ area: { $nin: ['', null] } });
    expect(await only(rule('lead_source', 'in', { values: ['Referral', 'WhatsApp'] }))).toEqual(EVERYTHING);
    expect(await only(rule('lead_source', 'in', { values: ['Referral'] }))).toEqual(NOTHING);
    expect(await only(rule('lead_source', 'not_in', { values: ['WhatsApp'] }))).toEqual({ $nor: [EVERYTHING] });
    expect(await only(rule('lead_source', 'not_in', { values: ['Referral'] }))).toEqual({ $nor: [NOTHING] });
  });

  it('asked for one of no values at all is not one of them', async () => {
    expect(await compiled('WA_USER_LEAD', { groups: [{ match: 'ALL', rules: [rule('tags', 'in')] }] })).toEqual({ $or: [{ tags: { $in: [] } }, { ai_tags: { $in: [] } }] });
  });

  // A path it does not have is blank on every one of them: "is not set" would hold them all.
  it('is left alone by every field it has no place for, whatever is asked', async () => {
    const without = CRM_AUDIENCE_FIELDS.filter((def) => def.lead_types && !def.lead_types.includes('WA_USER_LEAD'));
    expect(without.length).toBeGreaterThan(40);
    for (const def of without) {
      for (const op of OPS_BY_KIND[def.kind]) {
        const one = rule(def.key, op, { value: '1', values: ['1', '2'] });
        expect([def.key, op, await compiled('WA_USER_LEAD', { groups: [{ match: 'ALL', rules: [one] }] })]).toEqual([def.key, op, EVERYTHING]);
      }
    }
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
  const isAsked = (type: AudienceLeadType) => CRM_AUDIENCE_FIELDS.filter((def) => !def.lead_types || def.lead_types.includes(type));

  it.each([
    ['a CRM lead', CRM_LEAD_ENTITY_TYPES.flatMap(isAsked), ANSWERS],
    ['a WhatsApp lead', isAsked('WA_USER_LEAD'), WA_ANSWERS],
  ])('offers no field that cannot be answered of %s, and answers none it does not offer', (_what, fields, answers) => {
    expect(fields.filter((def) => !def.path && !answers[def.key]).map((def) => def.key)).toEqual([]);
    const offered = new Set(fields.map((def) => def.key));
    expect(Object.keys(answers).filter((key) => !offered.has(key))).toEqual([]);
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
      const sources = [def.options?.length, def.optionsByType, def.optionsFrom].filter(Boolean);
      if (def.kind === 'ENUM') expect([def.key, sources.length]).toEqual([def.key, 1]);
      for (const type of def.lead_types ?? []) expect(AUDIENCE_LEAD_TYPES).toContain(type);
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
