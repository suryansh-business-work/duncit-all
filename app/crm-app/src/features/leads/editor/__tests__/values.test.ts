import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { makeEcommLeadSchema } from '@duncit/forms/schemas';

import { fallbackT } from '@/i18n/fallback';
import { LEAD_KINDS, LEAD_QUERY_FIELD, type LeadKind } from '@/features/leads/leadKinds';
import { CONFIG_LISTS, fieldInUse, sectionPaths, type ValueType } from '../fields';
import { KIND_EDITORS } from '../kinds';
import { formToInput, kindValues, leadDefaults, leadToForm } from '../values';

/**
 * Form values ⇄ API. A mistake here blanks a field the editor did not load,
 * drops one the portal keeps, or sends text where the API wants a number — so
 * every kind is pinned against the API's own input and the editor's own read.
 */

const repo = resolve(__dirname, '../../../../../../..');
const read = (path: string) => readFileSync(resolve(repo, path), 'utf8');

/** The field names of an SDL input, as the server declares them. */
const inputFields = (schema: string, name: string): string[] => {
  const body = schema.split(`input ${name} {`)[1]?.split('}')[0] ?? '';
  return body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('"'))
    .map((line) => line.split(':')[0] ?? '');
};

const CRM_SDL = read('server/src/modules/crm/crm/crm.schema.ts');
const PROSPECT_SDL = read('server/src/modules/crm/prospectLead/prospectLead.schema.ts');
const API_INPUT: Record<LeadKind, string[]> = {
  VENUE_LEAD: inputFields(CRM_SDL, 'VenueLeadInput'),
  HOST_LEAD: inputFields(CRM_SDL, 'HostLeadInput'),
  ECOMM_LEAD: inputFields(CRM_SDL, 'EcommLeadInput'),
  CREATOR_LEAD: inputFields(PROSPECT_SDL, 'CreatorLeadInput'),
  COMMUNITY_LEAD: inputFields(PROSPECT_SDL, 'CommunityLeadInput'),
};

const contact = (over: Partial<Record<string, string>> = {}) => ({
  name: '',
  role: '',
  mobile_number: '',
  whatsapp_number: '',
  email: '',
  ...over,
});

/** A value the API could hold for each type. */
const SAMPLE: Record<ValueType, unknown> = {
  text: 'Some text',
  option: 'Picked',
  id: 'id-1',
  number: 12.5,
  flag: true,
  date: '2026-12-24T00:00:00.000Z',
  list: ['One', 'Two'],
  ids: ['a', 'b'],
  tags: ['VIP', 'Press'],
  links: ['https://ik/1.jpg', 'https://ik/2.jpg'],
  contacts: [contact({ name: 'Mira', mobile_number: '9811000001' })],
  services: [{ service: 'DJ', custom_name: '', description: 'Weekends' }],
  socialLinks: [{ name: 'YouTube', url: 'https://youtube.com/@x' }],
  json: '{"rating":4}',
  shown: [{ id: 'a', host_name: 'Run Club' }],
};

/** A saved lead of this kind with every field filled, as the API answers it. */
const fullLead = (kind: LeadKind): Record<string, unknown> => ({
  ...Object.fromEntries(kindValues(kind).map(({ name, type }) => [name, SAMPLE[type]])),
  ...(kind === 'VENUE_LEAD' ? { venue_types: ['Cafe', 'Other'] } : {}),
});

const byName = (a: string, b: string) => a.localeCompare(b);

describe.each(LEAD_KINDS)('%s', (kind) => {
  it('sends every field the API takes for it, and nothing else', () => {
    expect(API_INPUT[kind].length).toBeGreaterThan(20);
    expect(Object.keys(formToInput(kind, leadDefaults(kind))).sort(byName)).toEqual(
      [...API_INPUT[kind]].sort(byName),
    );
  });

  it('reads every value it sends before it is edited, so a save blanks nothing', () => {
    const source = read('app/crm-app/src/graphql/leadEditor.ts');
    const fragment = source
      .split(/fragment \w+Edit on /)
      .find((part) => part.toLowerCase().startsWith(LEAD_QUERY_FIELD[kind]));
    const selected = new Set((fragment?.split('`);')[0] ?? '').split(/[\s{}]+/));
    expect(kindValues(kind).filter(({ name }) => !selected.has(name))).toEqual([]);
  });

  it('opens and saves a full lead without changing it', () => {
    const lead = fullLead(kind);
    const { linked_hosts: _shown, ...sent } = lead;
    expect(formToInput(kind, leadToForm(kind, lead))).toEqual(sent);
  });

  it('gives every nullable field a value the schema can check', () => {
    const nulls = Object.fromEntries(kindValues(kind).map(({ name }) => [name, null]));
    const values = leadToForm(kind, nulls);
    for (const { name, type } of kindValues(kind)) {
      if (type === 'date') expect(values[name]).toBeNull();
      else expect(values[name]).not.toBeNull();
    }
    expect(values.contacts).toEqual([contact()]);
  });

  it('starts as the portal does: New, Medium, one blank contact, no follow-up', () => {
    expect(leadDefaults(kind)).toMatchObject({
      [KIND_EDITORS[kind].nameField]: '',
      lead_status: 'New',
      priority: 'Medium',
      next_follow_up_date: null,
      assigned_user_id: '',
      contacts: [contact()],
      services_offered: [],
      social_links: [],
      dynamic_values_json: '{}',
    });
  });

  it('covers each value with exactly one section', () => {
    const paths = KIND_EDITORS[kind].sections.flatMap(sectionPaths);
    expect(new Set(paths).size).toBe(paths.length);
    expect([...paths].sort(byName)).toEqual(
      kindValues(kind)
        .map(({ name }) => name)
        .sort(byName),
    );
  });

  it('has copy for every section, label, hint and placeholder it names', () => {
    const keys = KIND_EDITORS[kind].sections.flatMap((section) => [
      section.titleKey,
      ...section.fields.flatMap((f) => [f.labelKey, f.hintKey, f.placeholderKey]),
    ]);
    for (const key of keys) if (key) expect(fallbackT(key)).not.toBe(key);
  });

  it('offers only lists the API serves', () => {
    for (const section of KIND_EDITORS[kind].sections)
      for (const field of section.fields)
        if (field.type === 'choice' || field.type === 'multi')
          expect(CONFIG_LISTS).toContain(field.list);
  });
});

describe('the portal’s rules', () => {
  it('pass for a kind once its name and category are filled', () => {
    const values = {
      ...leadDefaults('ECOMM_LEAD'),
      super_category_id: 'c1',
      seller_name: 'Paws Co',
    };
    expect(makeEcommLeadSchema(fallbackT).safeParse(values).success).toBe(true);
    expect(makeEcommLeadSchema(fallbackT).safeParse(leadDefaults('ECOMM_LEAD')).success).toBe(
      false,
    );
  });

  /** A schema as these checks read it: what it refused, and where. */
  interface Parsed {
    safeParse: (v: unknown) => { error?: { issues: { path: unknown[] }[] } };
  }

  it('check the social links of every kind and the Instagram link of a venue', () => {
    for (const kind of LEAD_KINDS) {
      const schema = KIND_EDITORS[kind].schema(fallbackT) as unknown as Parsed;
      const bad = { ...leadDefaults(kind), social_links: [{ name: 'YouTube', url: 'youtube' }] };
      const paths = schema.safeParse(bad).error?.issues.map((issue) => issue.path.join('.'));
      expect(paths).toContain('social_links.0.url');
    }
    const venue = KIND_EDITORS.VENUE_LEAD.schema(fallbackT) as unknown as Parsed;
    const issues = venue.safeParse({ ...leadDefaults('VENUE_LEAD'), instagram_link: 'insta' }).error
      ?.issues;
    expect(issues?.map((issue) => issue.path.join('.'))).toContain('instagram_link');
  });
});

describe('leadToForm', () => {
  it('turns numbers and nulls into text, keeps lists and dates, and drops what it does not know', () => {
    const values = leadToForm('VENUE_LEAD', {
      venue_name: 'Smash Arena',
      capacity_min: 20,
      capacity_max: null,
      expected_charges: 0,
      gst_applicable: null,
      venue_types: ['Cafe', 'Other'],
      tags: null,
      next_follow_up_date: '2026-12-01T00:00:00.000Z',
      contacts: [{ name: 'Rohit', role: null, mobile_number: '9811000001' }],
      services_offered: [{ service: 'DJ', custom_name: null, description: 'Weekends' }],
      social_links: [{ name: 'YouTube', url: null }],
      unknown_field: 'ignored',
    });
    expect(values).toMatchObject({
      venue_name: 'Smash Arena',
      capacity_min: '20',
      capacity_max: '',
      expected_charges: '0',
      gst_applicable: false,
      venue_types: ['Cafe', 'Other'],
      tags: [],
      next_follow_up_date: '2026-12-01T00:00:00.000Z',
      contacts: [contact({ name: 'Rohit', mobile_number: '9811000001' })],
      services_offered: [{ service: 'DJ', custom_name: '', description: 'Weekends' }],
      social_links: [{ name: 'YouTube', url: '' }],
    });
    expect(values).not.toHaveProperty('unknown_field');
  });

  it('leaves a field the read did not bring at its starting value', () => {
    expect(leadToForm('HOST_LEAD', { host_name: 'Run Club' })).toMatchObject({
      host_name: 'Run Club',
      need_venue: false,
      dynamic_values_json: '{}',
    });
  });
});

describe('formToInput', () => {
  it('cleans as the portal does: trimmed text, numbers or null, tags once, blank rows dropped', () => {
    const input = formToInput('VENUE_LEAD', {
      ...leadDefaults('VENUE_LEAD'),
      venue_name: '  Smash Arena ',
      capacity_min: '20',
      capacity_max: '',
      expected_charges: '1500',
      security_deposit: 'abc',
      super_category_id: ' ',
      remarks: ' Good turf ',
      photos: [' https://ik/1.jpg ', ''],
      tags: [' VIP', 'vip ', ''],
      linked_host_ids: ['h1', ''],
      contacts: [contact(), contact({ name: ' Mira ', email: ' m@x.in ' })],
      services_offered: [
        { service: ' DJ ', custom_name: '', description: ' Weekends ' },
        { service: '  ', custom_name: 'x', description: '' },
      ],
      social_links: [
        { name: ' YouTube ', url: ' https://youtube.com/@x ' },
        { name: '', url: '' },
      ],
      dynamic_values_json: '',
      assigned_user_id: 'u1',
      assigned_to: ' Asha ',
    });
    expect(input).toMatchObject({
      venue_name: 'Smash Arena',
      capacity_min: 20,
      capacity_max: null,
      expected_charges: 1500,
      security_deposit: null,
      super_category_id: null,
      remarks: 'Good turf',
      photos: ['https://ik/1.jpg'],
      tags: ['VIP'],
      linked_host_ids: ['h1'],
      contacts: [contact({ name: 'Mira', email: 'm@x.in' })],
      services_offered: [{ service: 'DJ', custom_name: '', description: 'Weekends' }],
      social_links: [{ name: 'YouTube', url: 'https://youtube.com/@x' }],
      dynamic_values_json: '{}',
      assigned_user_id: 'u1',
      assigned_to: 'Asha',
      next_follow_up_date: null,
    });
    // The linked hosts' names are for the screen only.
    expect(input).not.toHaveProperty('linked_hosts');
  });

  it('sends the other venue type only while Other is picked', () => {
    const typed = { ...leadDefaults('VENUE_LEAD'), venue_type_other: ' Rooftop ' };
    expect(formToInput('VENUE_LEAD', { ...typed, venue_types: ['Other'] }).venue_type_other).toBe(
      'Rooftop',
    );
    expect(formToInput('VENUE_LEAD', { ...typed, venue_types: ['Cafe'] }).venue_type_other).toBe(
      '',
    );
  });
});

describe('fieldInUse', () => {
  const other = KIND_EDITORS.VENUE_LEAD.sections
    .flatMap((section) => section.fields)
    .find((f) => f.name === 'venue_type_other');

  it('is always true for a field that depends on nothing', () => {
    expect(fieldInUse({ name: 'city', type: 'text', labelKey: 'x' }, {})).toBe(true);
  });

  it('follows the list it depends on, and a missing list is not in use', () => {
    expect(other).toBeDefined();
    if (!other) return;
    expect(fieldInUse(other, { venue_types: ['Other'] })).toBe(true);
    expect(fieldInUse(other, { venue_types: ['Cafe'] })).toBe(false);
    expect(fieldInUse(other, {})).toBe(false);
  });
});
