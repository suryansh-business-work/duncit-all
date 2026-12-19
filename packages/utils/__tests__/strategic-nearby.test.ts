import { describe, expect, it } from 'vitest';
import { STRATEGIC_BUNDLE } from '@duncit/i18n';
import * as nearby from '../src/strategic-nearby';
import {
  NEARBY_CENTRE_GROUPS,
  NEARBY_PDF_MAX_BYTES,
  NEARBY_TYPES,
  nearbyAddressText,
  nearbyCentreGroups,
  nearbyCentreSourceText,
  nearbyCentreText,
  nearbyCountText,
  nearbyCrmStatus,
  nearbyInstagramText,
  nearbyOwnerText,
  nearbyPdfPlaceText,
  nearbyPdfProblem,
  type NearbyCentreLike,
} from '../src/strategic-nearby';
import type { StrategicTranslate } from '../src/strategic-network';

/** The real English copy, plurals included, so a key that does not exist fails here instead of showing on a screen. */
const t: StrategicTranslate = (key, options) => {
  const found = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], STRATEGIC_BUNDLE);
  const plural = found as Record<string, string> | undefined;
  const copy = typeof found === 'string' ? found : plural?.[options?.count === 1 ? 'one' : 'other'];
  if (typeof copy !== 'string') throw new Error(`No copy for ${key}`);
  return Object.entries({ count: options?.count, ...options?.vars }).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), copy);
};

const centre = (over: Partial<NearbyCentreLike> = {}): NearbyCentreLike => ({
  group: 'EVENT',
  source: 'EVENT_VENUE',
  label: 'The Barn',
  address: 'Link Road, Andheri West, Mumbai',
  city: 'Mumbai',
  uses: 3,
  ...over,
});

describe('labels', () => {
  it('has copy for every type, address group and address source the API can send', () => {
    const tables = Object.entries(nearby).filter(([name]) => name.endsWith('_KEY'));
    expect(tables.map(([name]) => name).sort()).toEqual(['NEARBY_CENTRE_GROUP_KEY', 'NEARBY_CENTRE_SOURCE_KEY', 'NEARBY_TYPE_KEY', 'NEARBY_TYPE_TAB_KEY']);
    for (const [, table] of tables) for (const key of Object.values(table as Record<string, string>)) expect(t(key)).not.toBe('');
    expect(Object.keys(nearby.NEARBY_TYPE_TAB_KEY)).toEqual([...NEARBY_TYPES]);
    expect(Object.keys(nearby.NEARBY_CENTRE_GROUP_KEY)).toEqual([...NEARBY_CENTRE_GROUPS]);
  });
});

describe('the addresses on offer', () => {
  it('groups them by where they come from, in one order, and leaves out a source without any', () => {
    const past = centre();
    const bio = centre({ group: 'INSTAGRAM', source: 'INSTAGRAM_BIO' });
    const home = centre({ group: 'ONBOARDING', source: 'REGISTERED_ADDRESS' });
    expect(nearbyCentreGroups([bio, past, home])).toEqual([
      { group: 'ONBOARDING', options: [home] },
      { group: 'EVENT', options: [past] },
      { group: 'INSTAGRAM', options: [bio] },
    ]);
    expect(nearbyCentreGroups([])).toEqual([]);
  });

  it('never invents a hidden address: it says it is private, with the city when there is one', () => {
    expect(nearbyCentreText(t, centre())).toBe('Link Road, Andheri West, Mumbai');
    expect(nearbyCentreText(t, centre({ address: '' }))).toBe('Private address, Mumbai');
    expect(nearbyCentreText(t, { address: '', city: '' })).toBe('Private address');
  });

  it('says what an address is and how often it was used', () => {
    expect(nearbyCentreSourceText(t, centre())).toBe('Past event venue, 3 pods');
    expect(nearbyCentreSourceText(t, centre({ uses: 1 }))).toBe('Past event venue, 1 pod');
    expect(nearbyCentreSourceText(t, centre({ source: 'INSTAGRAM_POST', uses: 2 }))).toBe('Instagram post, 2 posts');
    expect(nearbyCentreSourceText(t, centre({ uses: 0 }))).toBe('Past event venue');
    expect(nearbyCentreSourceText(t, centre({ source: 'CRM_PIN', uses: 1 }))).toBe('CRM map pin');
  });

  it('explains an Instagram that gave no address, and stays quiet when it gave one', () => {
    expect(nearbyInstagramText(t, { handle: '', status: 'NONE', message: '' }, false)).toBe('No Instagram account is on record.');
    expect(nearbyInstagramText(t, { handle: 'barn', status: 'UNREADABLE', message: 'This account is private' }, false)).toBe('Instagram could not be read for @barn: This account is private');
    expect(nearbyInstagramText(t, { handle: 'barn', status: 'UNREADABLE', message: '' }, false)).toBe('Instagram could not be read for @barn: Not known');
    expect(nearbyInstagramText(t, { handle: 'barn', status: 'READ', message: '' }, false)).toBe('No address was found on @barn.');
    expect(nearbyInstagramText(t, { handle: 'barn', status: 'READ', message: '' }, true)).toBe('');
  });
});

describe('a match', () => {
  it('shows the lead stage in the CRM colour, and a partner without a lead as not in the CRM', () => {
    expect(nearbyCrmStatus(t, { crm_status: 'Contacted', crm_tone: 'WARNING' })).toEqual({ label: 'Contacted', tone: 'WARNING' });
    expect(nearbyCrmStatus(t, { crm_status: 'Contacted', crm_tone: 'MAUVE' })).toEqual({ label: 'Contacted', tone: 'NEUTRAL' });
    expect(nearbyCrmStatus(t, { crm_status: '', crm_tone: 'SUCCESS' })).toEqual({ label: 'Not in CRM', tone: 'NEUTRAL' });
  });

  it('says who is on it: working on it now, only assigned, or nobody', () => {
    expect(nearbyOwnerText(t, { in_progress: true, assigned_to: 'Asha' })).toBe('Being worked on: Asha');
    expect(nearbyOwnerText(t, { in_progress: true, assigned_to: '' })).toBe('Being worked on');
    expect(nearbyOwnerText(t, { in_progress: false, assigned_to: 'Asha' })).toBe('Asha');
    expect(nearbyOwnerText(t, { in_progress: false, assigned_to: '' })).toBe('');
  });

  it('falls back from the address to the area and city, then says it is not known', () => {
    expect(nearbyAddressText(t, { address: '4 Link Road', area: 'Andheri West', city: 'Mumbai' })).toBe('4 Link Road');
    expect(nearbyAddressText(t, { address: '', area: 'Andheri West', city: 'Mumbai' })).toBe('Andheri West, Mumbai');
    expect(nearbyAddressText(t, { address: '', area: '', city: '' })).toBe('Not known');
  });

  it('sums the list up in one line', () => {
    expect(nearbyCountText(t, { total: 12, radius_km: 7.5, hosts: 3, venues: 6, creators: 1, communities: 2 })).toBe('12 within 7.5 km. Hosts 3, venues 6, creators 1, communities 2');
  });
});

describe('a PDF', () => {
  it('says how far a person it names is, and whether that is inside', () => {
    expect(nearbyPdfPlaceText(t, { distance_km: 2.4, inside_radius: true, in_list: true })).toBe('2.4 km, already in this list');
    expect(nearbyPdfPlaceText(t, { distance_km: 2.4, inside_radius: true, in_list: false })).toBe('2.4 km, inside the radius');
    expect(nearbyPdfPlaceText(t, { distance_km: 9, inside_radius: false, in_list: false })).toBe('9 km, outside the radius');
    expect(nearbyPdfPlaceText(t, { distance_km: null, inside_radius: false, in_list: false })).toBe('Distance not known');
  });

  it('takes a PDF up to 5 MB, by its type or its name, and nothing else', () => {
    const pdf = { name: 'list.pdf', type: 'application/pdf', size: 1000 };
    expect(nearbyPdfProblem(t, pdf)).toBe('');
    expect(nearbyPdfProblem(t, { ...pdf, name: 'LIST.PDF', type: '' })).toBe('');
    expect(nearbyPdfProblem(t, { ...pdf, name: 'list', size: NEARBY_PDF_MAX_BYTES })).toBe('');
    expect(nearbyPdfProblem(t, { ...pdf, size: NEARBY_PDF_MAX_BYTES + 1 })).toBe('Choose a file under 5 MB.');
    expect(nearbyPdfProblem(t, { name: 'list.xlsx', type: 'application/vnd.ms-excel', size: 10 })).toBe('Choose a PDF file.');
  });
});
