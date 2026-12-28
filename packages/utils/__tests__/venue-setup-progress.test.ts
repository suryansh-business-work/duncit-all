import { describe, expect, it } from 'vitest';
import { flattenCatalogue, VENUE_SETTINGS_BUNDLE } from '@duncit/i18n';
import {
  isVenueTypeLocked,
  STUDIO_OPTION_LIST,
  venueSetupNoteKey,
  venueSetupRows,
  type VenueSetupProgressView,
} from '../src/index';

const copy = flattenCatalogue(VENUE_SETTINGS_BUNDLE);

const EMPTY: VenueSetupProgressView = {
  percent: 0,
  ready: false,
  sections: [
    { key: 'DETAILS', required: true, done: 0, total: 3, missing: ['CITY', 'CATEGORY', 'COVER_PHOTO'] },
    { key: 'TYPE_CAPACITY', required: true, done: 0, total: 2, missing: ['VENUE_TYPE', 'CAPACITY'] },
    { key: 'AMENITIES', required: false, done: 0, total: 3, missing: ['AMENITIES', 'FACILITIES', 'SECURITY'] },
    { key: 'LEAVES', required: false, done: 0, total: 1, missing: ['HOLIDAYS'] },
    { key: 'FEES', required: true, done: 0, total: 1, missing: ['MIN_BUSINESS'] },
    { key: 'PRICE_RULES', required: false, done: 0, total: 1, missing: ['PRICE_RULES'] },
    { key: 'CANCELLATION', required: true, done: 0, total: 1, missing: ['CANCELLATION'] },
    { key: 'PAYOUT', required: true, done: 0, total: 1, missing: ['PAYOUT_ACCOUNT'] },
  ],
};

describe('venueSetupRows', () => {
  const rows = venueSetupRows(EMPTY);

  it('names every part and every missing field with real copy', () => {
    for (const row of rows) {
      expect(copy[row.titleKey], row.titleKey).toBeTruthy();
      for (const key of row.missingKeys) expect(copy[key], key).toBeTruthy();
    }
    expect(rows[0].missingKeys.map((key) => copy[key])).toEqual(['City', 'Category', 'Cover photo']);
  });

  it('sends each part to a page the Venue Options really list, at the same address on every surface', () => {
    for (const { key, target } of rows) {
      const option = STUDIO_OPTION_LIST.VENUE.find((item) => item.portal === target.portal);
      expect(option, key).toMatchObject(target);
    }
  });

  it('marks a missing required part as needed, a missing optional one not, and a filled one as done', () => {
    expect(rows.filter((row) => row.needed).map((row) => row.key)).toEqual([
      'DETAILS',
      'TYPE_CAPACITY',
      'FEES',
      'CANCELLATION',
      'PAYOUT',
    ]);
    const [filled] = venueSetupRows({
      percent: 7,
      ready: false,
      sections: [{ key: 'FEES', required: true, done: 1, total: 1, missing: [] }],
    });
    expect(filled).toMatchObject({ done: true, needed: false, missingKeys: [] });
  });
});

describe('venueSetupNoteKey', () => {
  it.each([
    [{ percent: 40, ready: false }, /^Fill the parts marked Needed/],
    [{ percent: 76, ready: true }, /^Everything a booking needs is filled/],
    [{ percent: 100, ready: true }, /^Your venue is fully set up/],
  ])('%o', (state, words) => {
    expect(copy[venueSetupNoteKey({ ...state, sections: [] })]).toMatch(words);
  });
});

describe('isVenueTypeLocked', () => {
  it('locks the type of an approved venue that has one', () => {
    expect(isVenueTypeLocked({ status: 'APPROVED', venue_type: 'Cafe' })).toBe(true);
  });

  it('lets a venue not approved yet, or approved with no type, pick one', () => {
    expect(isVenueTypeLocked({ status: 'SUBMITTED', venue_type: 'Cafe' })).toBe(false);
    expect(isVenueTypeLocked({ status: 'APPROVED', venue_type: '' })).toBe(false);
    expect(isVenueTypeLocked({ status: 'APPROVED' })).toBe(false);
  });
});
