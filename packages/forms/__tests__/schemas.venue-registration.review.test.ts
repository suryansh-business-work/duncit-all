/** How a venue application's documents are laid out, and what Review & Submit says — on the web and on the phone. */
import { describe, expect, it } from 'vitest';
import {
  BANK_PAYOUT_METHODS,
  blankRegisterVenueValues,
  duplicateDocument,
  pickVenueLocation,
  taxDocumentRows,
  venueCategoryPaths,
  venueDocumentPlan,
  venueReviewLines,
  type RegisterVenueValues,
} from '../src/schemas';
import { t } from './venue-registration.words';

const DOC_TYPES = ['Trade Licence', 'Rent Agreement'];
const TAX = { has_gstin: 'GST Certificate', has_pan: 'PAN Card' };
const doc = (type: string, over = {}) => ({ type, url: `https://cdn/${type}.pdf`, ...over });
const values = (over: Partial<RegisterVenueValues> = {}): RegisterVenueValues => ({ ...blankRegisterVenueValues, ...over });

describe('venueDocumentPlan', () => {
  const plan = (over: Partial<RegisterVenueValues>, types: readonly string[] = DOC_TYPES, tax = TAX) =>
    venueDocumentPlan(values(over), types, tax);

  it('draws the first row of a tax id’s type beside its switch while the switch is on', () => {
    const { taxRows, isTaxRow } = plan({
      has_gstin: true,
      has_pan: true,
      documents: [doc('Trade Licence'), doc('PAN Card'), doc('GST Certificate'), doc('PAN Card')],
    });
    expect(taxRows).toEqual({ has_gstin: 2, has_pan: 1 });
    expect([0, 1, 2, 3].map(isTaxRow)).toEqual([false, true, true, false]);
  });

  it('leaves the row in the general list while the switch is off, or when no type is asked for', () => {
    const documents = [doc('PAN Card')];
    expect(plan({ has_pan: false, documents }).taxRows.has_pan).toBe(-1);
    expect(plan({ has_pan: true, documents }, DOC_TYPES, { ...TAX, has_pan: '' }).taxRows.has_pan).toBe(-1);
    expect(plan({ has_pan: true, documents: [] }).taxRows.has_pan).toBe(-1);
  });

  it('offers a row its own type and the ones nobody has', () => {
    const { typesFor, nextType } = plan({ documents: [doc('Trade Licence')] });
    expect(typesFor('Trade Licence')).toEqual(DOC_TYPES);
    expect(typesFor('')).toEqual(['Rent Agreement']);
    expect(nextType).toBe('Rent Agreement');
  });

  it('never offers a tax id’s type in the general list', () => {
    const { typesFor, nextType } = plan({ documents: [] }, ['PAN Card', 'GST Certificate']);
    expect(typesFor('')).toEqual([]);
    expect(nextType).toBeUndefined();
  });
});

describe('taxDocumentRows', () => {
  it('names every row of the type, so turning the switch off drops them all', () => {
    expect(taxDocumentRows([doc('PAN Card'), doc('Trade Licence'), doc('PAN Card')], 'PAN Card')).toEqual([0, 2]);
    expect(taxDocumentRows([doc('Trade Licence')], 'PAN Card')).toEqual([]);
  });
});

describe('duplicateDocument', () => {
  const documents = [doc('PAN Card', { hash: 'aa' }), doc('Trade Licence', { hash: 'bb' })];

  it('finds the other row that already holds the file', () => {
    expect(duplicateDocument(documents, 'aa', 1)).toEqual(documents[0]);
  });

  it('lets a row take its own file again, a new file, and one that could not be hashed', () => {
    expect(duplicateDocument(documents, 'aa', 0)).toBeUndefined();
    expect(duplicateDocument(documents, 'cc', -1)).toBeUndefined();
    expect(duplicateDocument([doc('PAN Card')], undefined, -1)).toBeUndefined();
  });
});

describe('venueReviewLines', () => {
  it('is blank where nothing is given yet, and says a venue serves no food', () => {
    expect(venueReviewLines(values(), t)).toEqual({
      address: '',
      capacity: '',
      food: t('partners.registerVenuePage.foodReviewNo'),
      documents: '',
      payout: '',
    });
  });

  it('adds up the capacity, joins the address and names only uploaded documents', () => {
    const lines = venueReviewLines(
      values({
        address_line1: '12 MG Road',
        locality: 'Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560038',
        capacity_items: [
          { label: 'Hall', capacity: '40' },
          { label: 'Terrace', capacity: '' },
          { label: 'Table 5', capacity: '4' },
        ] as RegisterVenueValues['capacity_items'],
        documents: [doc('PAN Card'), doc('Trade Licence', { url: '' })],
      }),
      t,
    );
    expect(lines.address).toBe('12 MG Road, Indiranagar, Bengaluru, Karnataka, 560038');
    expect(lines.capacity).toBe('44');
    expect(lines.documents).toBe('PAN Card');
  });

  it('counts the dishes and says whether guests can order', () => {
    const food = (enabled: boolean) =>
      venueReviewLines(
        values({
          offers_food: true,
          food_menu: [{}, {}] as RegisterVenueValues['food_menu'],
          food_ordering: { ...blankRegisterVenueValues.food_ordering, enabled },
        }),
        t,
      ).food;
    expect(food(true)).toContain('2');
    expect(food(true)).toContain(t('partners.registerVenuePage.foodReviewOrderingOn'));
    expect(food(false)).toContain(t('partners.registerVenuePage.foodReviewOrderingOff'));
  });

  it('shows the UPI id for UPI and the account with its IFSC for a bank transfer', () => {
    const paid = { upi_id: 'asha@okaxis', account_number: '123456789', ifsc_code: 'HDFC0001234' };
    expect(BANK_PAYOUT_METHODS).toContain('UPI');
    expect(venueReviewLines(values({ ...paid, payout_method: 'UPI' }), t).payout).toBe('asha@okaxis');
    expect(venueReviewLines(values({ ...paid, payout_method: 'NEFT' }), t).payout).toBe('123456789 · HDFC0001234');
  });
});

describe('venueCategoryPaths', () => {
  const row = { super_id: 's', super_name: 'Sports', category_id: 'c', category_name: 'Racket', sub_id: 'b', sub_name: 'Tennis' };

  it('writes one path per category, once each, and skips a blank row', () => {
    const blank = blankRegisterVenueValues.venue_categories[0];
    expect(venueCategoryPaths([row, blank, { ...row }, { ...row, sub_id: '', sub_name: '' }])).toEqual([
      'Sports › Racket › Tennis',
      'Sports › Racket',
    ]);
  });

  it('reads the live catalogue’s name over the stored one when it is given', () => {
    const live = (id: string, stored: string) => (id === 'b' ? 'Lawn Tennis' : stored);
    expect(venueCategoryPaths([row], live)).toEqual(['Sports › Racket › Lawn Tennis']);
  });
});

describe('pickVenueLocation', () => {
  const pune = {
    id: 'loc-pune',
    country: 'India',
    country_code: 'IN',
    state: 'Maharashtra',
    state_code: 'MH',
    city: 'Pune',
    location_name: 'Pune',
    location_pincode: '411001',
    location_zones: [{ zone_name: 'Baner', zone_code: 'BNR', pincode: '411045' }],
  };

  it('fills the whole address block from the picked city and area', () => {
    expect(pickVenueLocation([pune], 'loc-pune', 'Baner')).toEqual({
      location_id: 'loc-pune',
      country: 'India',
      country_code: 'IN',
      state: 'Maharashtra',
      state_code: 'MH',
      city: 'Pune',
      locality: 'Baner',
      postal_code: '411045',
    });
  });
});
