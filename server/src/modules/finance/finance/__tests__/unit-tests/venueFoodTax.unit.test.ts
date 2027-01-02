import { foodTotals } from '@modules/venues/venueFood/venueFoodOrder.pricing';
import { effectiveFoodTax, foodTaxDefaultsOf, venueFoodTax } from '../../foodTaxDefaults';
import { specifiedPremisesOf } from '../../gstRates';

/**
 * What a venue's food is taxed at once its GST declaration is read: nothing
 * declared bills exactly as before, composition and unregistered charge none,
 * and specified premises take Finance's rate for them.
 */
const GSTIN = '27AAAAA0000A1Z5';
const finance = { food_tax_mode: 'EXCLUSIVE' as const, food_gst_pct: 5 };
const hotel = { registration: 'REGISTERED' as const, category: 'HOTEL' as const, room_tariff: 9000 };

const taxOf = (venue: Parameters<typeof venueFoodTax>[0], doc: Parameters<typeof venueFoodTax>[1] = finance) =>
  venueFoodTax(venue, doc);

describe('venueFoodTax', () => {
  it('prices a venue with no declaration exactly as before', () => {
    const before = effectiveFoodTax(undefined, foodTaxDefaultsOf(finance), GSTIN);
    expect(taxOf({ gstin: GSTIN })).toEqual(before);
    expect(taxOf({ gstin: GSTIN, tax_profile: null })).toEqual({ tax_mode: 'EXCLUSIVE', gst_pct: 5 });
  });

  it('charges no GST without a GSTIN, whatever is declared', () => {
    expect(taxOf({ gstin: '', tax_profile: hotel }).gst_pct).toBe(0);
  });

  it('charges no GST for a composition taxpayer, even one that overrides or is a hotel', () => {
    const venue = {
      gstin: GSTIN,
      tax_profile: { ...hotel, registration: 'COMPOSITION' as const },
      food_ordering: { tax_override: true, tax_mode: 'INCLUSIVE', gst_pct: 12 },
    };
    expect(taxOf(venue)).toEqual({ tax_mode: 'INCLUSIVE', gst_pct: 0 });
  });

  it("takes Finance's specified premises rate above the threshold only", () => {
    expect(taxOf({ gstin: GSTIN, tax_profile: hotel }).gst_pct).toBe(18);
    expect(taxOf({ gstin: GSTIN, tax_profile: { ...hotel, room_tariff: 7500 } }).gst_pct).toBe(5);
  });

  it('follows the saved threshold and rate', () => {
    const doc = {
      ...finance,
      gst_setup: { specified_premises: { tariff_threshold: 10_000, restaurant_rate: 12 } } as never,
    };
    expect(specifiedPremisesOf(doc)).toEqual({ tariff_threshold: 10_000, restaurant_rate: 12 });
    expect(taxOf({ gstin: GSTIN, tax_profile: hotel }, doc).gst_pct).toBe(5);
    expect(taxOf({ gstin: GSTIN, tax_profile: { ...hotel, room_tariff: 10_001 } }, doc).gst_pct).toBe(12);
  });

  it("lets a venue's own rate, 0% included, win over the specified premises rate", () => {
    const food_ordering = { tax_override: true, tax_mode: 'INCLUSIVE', gst_pct: 0 };
    expect(taxOf({ gstin: GSTIN, tax_profile: hotel, food_ordering })).toEqual({ tax_mode: 'INCLUSIVE', gst_pct: 0 });
  });

  it.each([
    ['EXCLUSIVE' as const, 9999, 1800, 11_799],
    ['INCLUSIVE' as const, 9999, 1525, 9999],
  ])('rounds the 18%% of a %s bill to the paisa', (food_tax_mode, price, tax, total) => {
    const rule = taxOf({ gstin: GSTIN, tax_profile: hotel }, { ...finance, food_tax_mode });
    const bill = foodTotals(price, 0, 0, rule);
    expect(bill.tax_paise).toBe(tax);
    expect(bill.total_paise).toBe(total);
  });
});
