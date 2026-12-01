import { describe, expect, it } from 'vitest';
import {
  crmCleanContacts,
  crmCleanList,
  crmCleanServices,
  crmCleanSocialLinks,
  crmCleanTags,
  crmFieldIssues,
  crmNestedValue,
  crmNumberOrNull,
  crmNumberText,
  crmPickServices,
  crmSectionErrorCount,
  crmServicesToForm,
  crmServiceTitles,
  crmSocialLinksToForm,
  type CrmLeadServiceLike,
} from '../src/crm-lead-form';

/** The CRM lead forms' values (CRM portal + Duncit CRM app): a mistake here changes what both store on a lead. */

const blank = { name: '', role: '', mobile_number: '', whatsapp_number: '', email: '' };

describe('crmCleanContacts', () => {
  it('drops a contact nobody can be reached on and trims the rest', () => {
    expect(
      crmCleanContacts([
        blank,
        { ...blank, role: 'Owner' },
        { ...blank, name: ' Meera ', role: ' Owner ' },
        { ...blank, whatsapp_number: ' 9822000000 ' },
      ]),
    ).toEqual([
      { ...blank, name: 'Meera', role: 'Owner' },
      { ...blank, whatsapp_number: '9822000000' },
    ]);
  });
});

describe('services', () => {
  it('cleans rows for the API and drops the ones with no service', () => {
    const rows = [
      { service: ' Catering ', custom_name: null, description: ' Veg ' },
      { service: '   ', custom_name: 'ignored' },
      null,
    ] as unknown as CrmLeadServiceLike[];
    expect(crmCleanServices(rows)).toEqual([{ service: 'Catering', custom_name: '', description: 'Veg' }]);
    expect(crmCleanServices([{ service: 'DJ', custom_name: 'Night', description: null }])).toEqual([
      { service: 'DJ', custom_name: 'Night', description: '' },
    ]);
    expect(crmCleanServices(undefined)).toEqual([]);
  });

  it('reads saved services into the form and back without changing them', () => {
    expect(crmServicesToForm([{ service: 'DJ', custom_name: null, description: null }])).toEqual([
      { service: 'DJ', custom_name: '', description: '' },
    ]);
    const saved = [{ service: 'DJ', custom_name: '', description: 'Weekends' }];
    expect(crmCleanServices(crmServicesToForm(saved))).toEqual(saved);
    expect(crmServicesToForm(null)).toEqual([]);
  });

  it('offers titles of the picked categories, once each, A to Z', () => {
    const rows = [
      { title: 'Sound', category_id: 'c1', sub_category_id: 's1' },
      { title: 'Decor', category_id: 'c2', sub_category_id: null },
      { title: 'Catering', category_id: null, sub_category_id: null },
      { title: 'Sound', category_id: 'c2', sub_category_id: 's2' },
    ];
    expect(crmServiceTitles(rows, [], [])).toEqual(['Catering', 'Decor', 'Sound']);
    expect(crmServiceTitles(rows, ['c1'], [])).toEqual(['Catering', 'Sound']);
    expect(crmServiceTitles(rows, ['c2'], ['s9'])).toEqual(['Catering', 'Decor']);
  });

  it('keeps what the lead already held under a name that stays picked', () => {
    const held = [
      { service: 'Other', custom_name: 'Live band', description: 'Fridays' },
      { service: 'Catering', custom_name: '', description: 'Veg' },
    ];
    expect(crmPickServices(held, ['Live band', ' Photo booth ', '  '])).toEqual([
      { service: 'Other', custom_name: 'Live band', description: 'Fridays' },
      { service: 'Photo booth', custom_name: '', description: '' },
    ]);
    expect(crmPickServices(held, [])).toEqual([]);
  });
});

describe('social links', () => {
  it('drops rows without a link and trims the rest', () => {
    expect(
      crmCleanSocialLinks([
        { name: ' YouTube ', url: ' https://youtube.com/@duncit ' },
        { name: 'Unfinished', url: ' ' },
      ]),
    ).toEqual([{ name: 'YouTube', url: 'https://youtube.com/@duncit' }]);
    expect(crmCleanSocialLinks(undefined)).toEqual([]);
  });

  it('reads saved links, with empty text for a missing part', () => {
    expect(crmSocialLinksToForm([{ name: null, url: 'https://x.com/duncit' }, { name: 'X', url: null }])).toEqual([
      { name: '', url: 'https://x.com/duncit' },
      { name: 'X', url: '' },
    ]);
    expect(crmSocialLinksToForm(undefined)).toEqual([]);
  });
});

describe('lists and tags', () => {
  it('trims a list and drops blanks', () => {
    expect(crmCleanList([' a ', '', ' ', 'b'])).toEqual(['a', 'b']);
  });

  it('keeps each tag once whatever its case, in the first spelling', () => {
    expect(crmCleanTags([' VIP', 'vip ', '', 4, ['x'], 'Press'])).toEqual(['VIP', 'Press']);
  });
});

describe('numbers', () => {
  it('reads a number box', () => {
    expect(crmNumberOrNull(' 4.5 ')).toBe(4.5);
    expect(crmNumberOrNull('0')).toBe(0);
    expect(crmNumberOrNull('')).toBeNull();
    expect(crmNumberOrNull('lots')).toBeNull();
    expect(crmNumberOrNull('Infinity')).toBeNull();
  });

  it('writes a stored number, 0 included', () => {
    expect(crmNumberText(0)).toBe('0');
    expect(crmNumberText(12.5)).toBe('12.5');
    expect(crmNumberText(null)).toBe('');
    expect(crmNumberText(undefined)).toBe('');
  });
});

describe('crmNestedValue', () => {
  it('reads dotted and bracketed paths', () => {
    const tree = { a: { b: { c: 42 } }, contacts: [{ name: 'Asha' }, { name: 'Ravi' }] };
    expect(crmNestedValue(tree, 'a.b.c')).toBe(42);
    expect(crmNestedValue(tree, 'contacts[1].name')).toBe('Ravi');
    expect(crmNestedValue(tree, 'contacts.0.name')).toBe('Asha');
  });

  it('is undefined when a step is missing or the root is not an object', () => {
    expect(crmNestedValue({ a: { b: null } }, 'a.b.c')).toBeUndefined();
    expect(crmNestedValue(null, 'a')).toBeUndefined();
    expect(crmNestedValue(42, 'a')).toBeUndefined();
  });
});

describe('crmFieldIssues', () => {
  it('lists every wrong field with its path, skipping form bookkeeping', () => {
    expect(
      crmFieldIssues({
        venue_name: { message: 'Venue name is required', type: 'too_small', ref: {} },
        contacts: [undefined, { email: { message: 'Enter a valid email' } }],
        social_links: { type: 'too_big', root: { message: 'Up to 20 social links' } },
        plain: 'Bad',
      }),
    ).toEqual([
      { path: 'venue_name', message: 'Venue name is required' },
      { path: 'contacts[1].email', message: 'Enter a valid email' },
      { path: 'social_links.root', message: 'Up to 20 social links' },
      { path: 'plain', message: 'Bad' },
    ]);
  });

  it('is empty without errors, and ignores a message at the root', () => {
    expect(crmFieldIssues({})).toEqual([]);
    expect(crmFieldIssues(undefined)).toEqual([]);
    expect(crmFieldIssues({ message: 'Form is invalid' })).toEqual([]);
  });
});

describe('crmSectionErrorCount', () => {
  const errors = { city: { message: 'City is required' }, contacts: [undefined, { email: {} }, { email: {} }] };

  it('stays quiet until a field was touched or a save was tried', () => {
    expect(crmSectionErrorCount({ errors, touchedFields: {}, submitCount: 0 }, ['city', 'contacts'])).toBe(0);
    expect(crmSectionErrorCount({ errors, touchedFields: { city: true }, submitCount: 0 }, ['city', 'contacts'])).toBe(1);
    expect(crmSectionErrorCount({ errors, touchedFields: {}, submitCount: 1 }, ['city', 'contacts'])).toBe(3);
  });

  it('counts only the section’s own fields', () => {
    expect(crmSectionErrorCount({ errors, touchedFields: {}, submitCount: 1 }, ['venue_name'])).toBe(0);
    expect(crmSectionErrorCount({ errors, touchedFields: {}, submitCount: 1 }, [])).toBe(0);
  });
});
