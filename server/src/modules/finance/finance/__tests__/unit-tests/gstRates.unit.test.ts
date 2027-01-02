import { GST_DEFAULT_SHOP_RATES, GST_DEFAULT_SLABS, type IGstSetup } from '../../gstDefaults';
import {
  blendGstPct,
  cartGstPct,
  configuredPct,
  gstSetupOf,
  podBookingGstPct,
  productGstRates,
  venueRentGstPct,
} from '../../gstRates';
import type { IFinanceSettings } from '../../finance.model';
import { foodTaxDefaultsOf } from '../../foodTaxDefaults';
import { gstSetupPublic } from '../../gstSetup';

/**
 * The per-payment-type GST rates on their own: off changes nothing, on applies
 * the configured rate, and Duncit charges none while it is not registered.
 */
const GSTIN = '27AAAAA0000A1Z5';

const off = { enabled: false, rate: 18 };
const setup = (types: Partial<IGstSetup['types']> = {}, more: Partial<IGstSetup> = {}): IGstSetup => ({
  types: {
    pod_booking: off,
    venue_rent: off,
    restaurant_order: off,
    shop_product: off,
    platform_commission: off,
    delivery_fee: off,
    ...types,
  },
  event_rates: [],
  shop_rates: [...GST_DEFAULT_SHOP_RATES],
  valid_slabs: [...GST_DEFAULT_SLABS],
  ...more,
});

const doc = (gst_setup?: IGstSetup, gst_registered = true) => ({
  gst_registered,
  gst_pct: 18,
  business_gstin: GSTIN,
  gst_setup,
});

describe('gstSetupOf', () => {
  it('reads a record saved before the setup existed as every switch off, with the default rates', () => {
    const read = gstSetupOf({});
    expect(Object.values(read.types).every((t) => !t.enabled)).toBe(true);
    expect(read.types.restaurant_order.rate).toBe(5);
    expect(read.types.pod_booking.rate).toBe(18);
    expect(read.event_rates).toEqual([]);
    expect(read.shop_rates).toEqual(GST_DEFAULT_SHOP_RATES);
    expect(read.valid_slabs).toEqual([...GST_DEFAULT_SLABS]);
    expect(read.commission_sac).toBe('');
    // Commission GST stays inside the commission until Finance says otherwise.
    expect(read.commission_gst_on_top).toBe(false);
  });

  it('keeps what was saved, an emptied shop list included, and blanks missing row parts', () => {
    const stored = setup(
      { pod_booking: { enabled: true, rate: 5 } },
      { shop_rates: [], event_rates: [{ label: 'Food', rate: 5 } as never] }
    );
    const read = gstSetupOf({ gst_setup: stored });
    expect(read.types.pod_booking).toEqual({ enabled: true, rate: 5 });
    expect(read.shop_rates).toEqual([]);
    expect(read.event_rates).toEqual([{ category_id: '', label: 'Food', code: '', rate: 5 }]);
  });
});

describe('specified premises', () => {
  it('reads the shipped rule on a record with none saved, and what was saved otherwise', () => {
    expect(gstSetupOf({}).specified_premises).toEqual({ tariff_threshold: 7500, restaurant_rate: 18 });
    expect(gstSetupOf({ gst_setup: setup() }).specified_premises).toEqual({ tariff_threshold: 7500, restaurant_rate: 18 });
    const stored = setup({}, { specified_premises: { tariff_threshold: 9000, restaurant_rate: 0 } });
    expect(gstSetupOf({ gst_setup: stored }).specified_premises).toEqual({ tariff_threshold: 9000, restaurant_rate: 0 });
  });
});

describe('configuredPct and venueRentGstPct', () => {
  it('keeps the previous rule while off and uses the configured rate while on', () => {
    expect(configuredPct(doc(setup()), 'venue_rent', 12)).toBe(12);
    expect(venueRentGstPct(doc(undefined))).toBe(18);
    expect(venueRentGstPct(doc(setup({ venue_rent: { enabled: true, rate: 5 } })))).toBe(5);
  });

  it('sets the default venue food rate only while the restaurant type is on', () => {
    const food = { food_tax_mode: 'EXCLUSIVE' as const, food_gst_pct: 12 };
    expect(foodTaxDefaultsOf({ ...food, gst_setup: setup() })).toEqual({ tax_mode: 'EXCLUSIVE', gst_pct: 12 });
    const on = setup({ restaurant_order: { enabled: true, rate: 5 } });
    expect(foodTaxDefaultsOf({ ...food, gst_setup: on })).toEqual({ tax_mode: 'EXCLUSIVE', gst_pct: 5 });
  });
});

describe('podBookingGstPct', () => {
  const on = setup(
    { pod_booking: { enabled: true, rate: 18 } },
    { event_rates: [{ category_id: 'food', label: 'Food', code: '996331', rate: 5 }] }
  );

  it('is the ticket rate of the registration while the type is off', () => {
    expect(podBookingGstPct(doc(setup()), ['food'])).toBe(18);
    expect(podBookingGstPct(doc(setup(), false), ['food'])).toBe(0);
  });

  it("takes the first category that has its own rate, else the booking rate", () => {
    expect(podBookingGstPct(doc(on), ['sub', 'food'])).toBe(5);
    expect(podBookingGstPct(doc(on), ['sports'])).toBe(18);
    expect(podBookingGstPct(doc(on))).toBe(18);
  });

  it('charges nothing while Duncit is not registered, whatever the type says', () => {
    expect(podBookingGstPct(doc(on, false), ['food'])).toBe(0);
  });
});

describe('blendGstPct', () => {
  it('keeps a single rate exactly, and ignores parts with no money', () => {
    expect(blendGstPct([{ amount: 100, pct: 18 }, { amount: 50, pct: 18 }])).toBe(18);
    expect(blendGstPct([{ amount: 100, pct: 5 }, { amount: 0, pct: 18 }])).toBe(5);
    expect(blendGstPct([{ amount: 0, pct: 12 }])).toBe(12);
    expect(blendGstPct([])).toBe(0);
  });

  it('extracts from the whole bill exactly the GST of its parts', () => {
    const pct = blendGstPct([{ amount: 105, pct: 5 }, { amount: 118, pct: 18 }]);
    // Rs 5 inside 105 at 5% plus Rs 18 inside 118 at 18%.
    expect((223 * pct) / (100 + pct)).toBeCloseTo(23, 2);
  });
});

describe('cartGstPct', () => {
  const goods = [{ amount: 105, hsn: '95030090' }];
  const shopOn = { shop_product: { enabled: true, rate: 18 } };

  it('is left to the checkout while neither the shop nor delivery type is on', () => {
    expect(cartGstPct(doc(setup()), goods, 105, 50)).toBeUndefined();
  });

  it('charges nothing while Duncit is not registered', () => {
    expect(cartGstPct(doc(setup(shopOn), false), goods, 105, 0)).toBe(0);
  });

  it("prices goods at their HSN category's rate, the longest code winning, else the shop rate", () => {
    const rows = [
      { category_id: '', label: 'Toys', code: '9503', rate: 5 },
      { category_id: '', label: 'Soft toys', code: '950300', rate: 3 },
      { category_id: '', label: 'Blank', code: '', rate: 40 },
    ];
    const d = doc(setup(shopOn, { shop_rates: rows }));
    expect(cartGstPct(d, [{ amount: 100, hsn: '95030090' }], 100, 0)).toBe(3);
    expect(cartGstPct(d, [{ amount: 100, hsn: '950310' }], 100, 0)).toBe(5);
    expect(cartGstPct(d, [{ amount: 100, hsn: '' }], 100, 0)).toBe(18);
  });

  it('keeps delivery at the current rate while only the shop type is on', () => {
    const pct = cartGstPct(doc(setup(shopOn)), goods, 105, 118) as number;
    expect((223 * pct) / (100 + pct)).toBeCloseTo(23, 2);
  });

  it('prices only the delivery at its rate while only the delivery type is on', () => {
    const d = doc(setup({ delivery_fee: { enabled: true, rate: 5 } }));
    const pct = cartGstPct(d, goods, 118, 105) as number;
    expect((223 * pct) / (100 + pct)).toBeCloseTo(23, 2);
  });
});

describe('productGstRates', () => {
  it('lists Finance’s slabs and shop category rates once each, lowest first', () => {
    const configured = setup({}, { valid_slabs: [18, 0, 5], shop_rates: [{ category_id: '', label: 'Toys', code: '9503', rate: 12 }, { category_id: '', label: 'Food', code: '2309', rate: 18 }] });
    expect(productGstRates(doc(configured))).toEqual([0, 5, 12, 18]);
  });

  it('is the shipped slabs and shop rates on a record saved before the setup existed', () => {
    expect(productGstRates({})).toEqual([...GST_DEFAULT_SLABS]);
  });
});

describe('GST & tax as the Finance portal reads it', () => {
  it('shows empty identity fields and every type off for settings saved before them', () => {
    const view = gstSetupPublic({ gst_pct: 0, updated_at: new Date('2026-01-01T00:00:00.000Z') } as unknown as IFinanceSettings);
    expect(view).toMatchObject({ legal_name: '', gstin: '', tan: '', address: '', registered: false });
    expect(view.types.map((t) => t.enabled)).toEqual([false, false, false, false, false, false]);
  });
});
