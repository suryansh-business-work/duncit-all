import { describe, expect, it } from 'vitest';

import {
  GST_SETUP_MAX_ROWS,
  makeGstBusinessSchema,
  makeGstCategoriesSchema,
  makeGstRatesSchema,
  makeShopOrderingSchema,
  makeSpecifiedPremisesSchema,
} from '../src/schemas';

/** Messages come back as their keys, so a rule is asserted by WHICH one fired. */
const t = (key: string) => key;
const key = (name: string) => `finance.gstSetup.validation.${name}`;

interface Parsed {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}
const errorsOf = (result: Parsed) =>
  (result.error?.issues ?? []).map((issue) => `${issue.path.map(String).join('.')}=${issue.message}`);

const business = makeGstBusinessSchema(t);
const rates = makeGstRatesSchema(t);
const categories = makeGstCategoriesSchema(t);

describe('GST business details', () => {
  const blank = { legal_name: '', gstin: '', tan: '', address: '' };

  it('accepts every field left empty', () => {
    expect(business.parse(blank)).toEqual(blank);
  });

  it('trims and upper-cases the tax ids', () => {
    const out = business.parse({ ...blank, gstin: ' 27aaaaa0000a1z5 ', tan: 'pnea12345b' });
    expect(out.gstin).toBe('27AAAAA0000A1Z5');
    expect(out.tan).toBe('PNEA12345B');
  });

  it.each([
    ['gstin', '27AAAAA', 'gstin'],
    ['tan', 'PNEA1234B', 'tan'],
    ['legal_name', 'x'.repeat(201), 'tooLong'],
    ['address', 'x'.repeat(501), 'tooLong'],
  ])('refuses a bad %s', (field, value, message) => {
    expect(errorsOf(business.safeParse({ ...blank, [field]: value }))).toEqual([`${field}=${key(message)}`]);
  });
});

describe('GST rates', () => {
  const row = (type: string, rate: string | number) => ({ type, enabled: false, rate });
  const parse = (types: ReturnType<typeof row>[], slabs = '0, 5, 18') =>
    rates.safeParse({ types, valid_slabs: slabs });

  it('reads the rates and the slab list as numbers', () => {
    const out = parse([row('POD_BOOKING', ' 18 '), row('RESTAURANT_ORDER', 5), row('VENUE_RENT', '0.25')], '0,0.25, 18,');
    expect(out.data).toEqual({
      types: [
        { type: 'POD_BOOKING', enabled: false, rate: 18 },
        { type: 'RESTAURANT_ORDER', enabled: false, rate: 5 },
        { type: 'VENUE_RENT', enabled: false, rate: 0.25 },
      ],
      valid_slabs: [0, 0.25, 18],
    });
  });

  it.each(['', '-1', '51', 'abc'])('refuses the rate "%s" instead of reading it as zero', (value) => {
    expect(errorsOf(parse([row('POD_BOOKING', value)]))).toEqual([`types.0.rate=${key('rate')}`]);
  });

  it.each(['12.5', '29'])('holds the restaurant rate %s to the food bill bounds', (value) => {
    expect(errorsOf(parse([row('RESTAURANT_ORDER', value)]))).toEqual([`types.0.rate=${key('restaurantRate')}`]);
  });

  it('allows the other types a fraction and a rate above the restaurant maximum', () => {
    expect(parse([row('POD_BOOKING', '12.5'), row('DELIVERY_FEE', '40')]).success).toBe(true);
  });

  it.each(['', ' , ', '5, x', '5, 60', Array.from({ length: 21 }, (_, i) => i).join(',')])(
    'refuses the slab list "%s"',
    (slabs) => {
      expect(errorsOf(parse([], slabs))).toEqual([`valid_slabs=${key('slabs')}`]);
    }
  );
});

describe('the commission SAC', () => {
  const withSac = (commission_sac: string) => rates.safeParse({ types: [], valid_slabs: '18', commission_sac });

  it('takes a 6-digit SAC starting 99, trimmed, or nothing', () => {
    expect(withSac(' 998599 ').data?.commission_sac).toBe('998599');
    expect(withSac('').data?.commission_sac).toBe('');
    expect(rates.parse({ types: [], valid_slabs: '18' }).commission_sac).toBeUndefined();
  });

  it.each(['9985', '123456', '99859a', '9985990'])('refuses the SAC %s', (value) => {
    expect(errorsOf(withSac(value))).toEqual([`commission_sac=${key('sac')}`]);
  });
});

describe('GST on top of the commission', () => {
  const form = { types: [], valid_slabs: '18' };

  it('keeps the choice, on or off, and leaves it unsent when the form has none', () => {
    expect(rates.parse({ ...form, commission_gst_on_top: true }).commission_gst_on_top).toBe(true);
    expect(rates.parse({ ...form, commission_gst_on_top: false }).commission_gst_on_top).toBe(false);
    expect(rates.parse(form).commission_gst_on_top).toBeUndefined();
    expect(rates.safeParse({ ...form, commission_gst_on_top: 'yes' }).success).toBe(false);
  });
});

describe('GST category rates', () => {
  const event = (category_id: string, code = '', rate = '18') => ({ category_id, code, rate });
  const shop = (code: string, label = 'Toys', rate = '5') => ({ label, code, rate });

  it('accepts no rows, and well-formed rows', () => {
    expect(categories.parse({ event_rates: [], shop_rates: [] })).toEqual({ event_rates: [], shop_rates: [] });
    const out = categories.parse({ event_rates: [event('c1', '999652')], shop_rates: [shop('9503')] });
    expect(out.event_rates[0]).toEqual({ category_id: 'c1', code: '999652', rate: 18 });
    expect(out.shop_rates[0]).toEqual({ label: 'Toys', code: '9503', rate: 5 });
  });

  it('refuses an event row without a category, or with a malformed SAC', () => {
    expect(errorsOf(categories.safeParse({ event_rates: [event('', '12')], shop_rates: [] }))).toEqual([
      `event_rates.0.category_id=${key('category')}`,
      `event_rates.0.code=${key('sac')}`,
    ]);
  });

  it('refuses a shop row without a name or with a malformed HSN', () => {
    expect(errorsOf(categories.safeParse({ event_rates: [], shop_rates: [shop('95', ' ')] }))).toEqual([
      `shop_rates.0.label=${key('label')}`,
      `shop_rates.0.code=${key('hsn')}`,
    ]);
    const long = categories.safeParse({ event_rates: [], shop_rates: [shop('9503', 'x'.repeat(81))] });
    expect(errorsOf(long)).toEqual([`shop_rates.0.label=${key('tooLong')}`]);
  });

  it('marks the repeated category and HSN, not the first of each', () => {
    const result = categories.safeParse({
      event_rates: [event('c1'), event('c1')],
      shop_rates: [shop('9503'), shop('4201'), shop('9503')],
    });
    expect(errorsOf(result)).toEqual([
      `event_rates.1.category_id=${key('categoryRepeat')}`,
      `shop_rates.2.code=${key('hsnRepeat')}`,
    ]);
  });

  it('caps the number of rows', () => {
    const many = Array.from({ length: GST_SETUP_MAX_ROWS + 1 }, (_, i) => shop(String(1000 + i)));
    expect(categories.safeParse({ event_rates: [], shop_rates: many }).success).toBe(false);
  });
});

describe('makeShopOrderingSchema', () => {
  it('takes the hold on or off and refuses anything else', () => {
    const schema = makeShopOrderingSchema();
    expect(schema.parse({ shop_needs_tax_ids: true })).toEqual({ shop_needs_tax_ids: true });
    expect(schema.safeParse({ shop_needs_tax_ids: 'yes' }).success).toBe(false);
    expect(schema.safeParse({}).success).toBe(false);
  });
});

describe('GST specified premises', () => {
  const premises = makeSpecifiedPremisesSchema(t);

  it('reads the threshold and rate as numbers', () => {
    expect(premises.parse({ tariff_threshold: ' 7500 ', restaurant_rate: '18' })).toEqual({
      tariff_threshold: 7500,
      restaurant_rate: 18,
    });
    expect(premises.parse({ tariff_threshold: 10_000_000, restaurant_rate: 0 })).toEqual({
      tariff_threshold: 10_000_000,
      restaurant_rate: 0,
    });
  });

  it.each(['0', '-5', '', 'abc', '10000001'])('refuses the threshold %s', (tariff_threshold) => {
    expect(errorsOf(premises.safeParse({ tariff_threshold, restaurant_rate: '18' }))).toEqual([
      `tariff_threshold=${key('tariffThreshold')}`,
    ]);
  });

  it.each(['12.5', '29', '-1', ''])('refuses the restaurant rate %s', (restaurant_rate) => {
    expect(errorsOf(premises.safeParse({ tariff_threshold: '7500', restaurant_rate }))).toContain(
      `restaurant_rate=${key('restaurantRate')}`
    );
  });
});
