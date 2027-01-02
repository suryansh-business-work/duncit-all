import { describe, expect, it } from 'vitest';

import {
  emptyListingValues,
  emptyVariant,
  GST_RATE_OPTIONS,
  gstRateOptions,
  isLowStock,
  PRODUCT_LISTING_STEP_FIELDS,
} from '../src/schemas/product-listing';
import {
  makeProductListingSchema,
  makeProductSettingsSchema,
  RETURN_WINDOW_MAX_DAYS,
} from '../src/schemas/product-listing-schema';

/** Messages come back as their keys, so a rule is asserted by WHICH one fired. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;

const category = { super_id: 's', super_name: 'Pets', category_id: 'c', category_name: 'Dogs', sub_id: 'u', sub_name: 'Toys' };
const variant = {
  ...emptyVariant,
  option_label: 'Default',
  description: 'A sturdy rope toy for dogs that love to tug.',
  image_urls: ['https://cdn.example.com/toy.jpg'],
  unit_cost: 299,
  mrp: 399,
  inventory_count: 5,
};
const valid = {
  ...emptyListingValues,
  categories: [category],
  product_name: 'Rope tug toy',
  weight_kg: 0.4,
  length_cm: 20,
  breadth_cm: 10,
  height_cm: 5,
  hsn_code: '9503',
  variants: [variant],
  pickup_location_id: 'loc-1',
};

const messagesOf = (input: unknown) => {
  const result = makeProductListingSchema(t).safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}|${issue.message}`);
};

describe('gstRateOptions', () => {
  it('offers Finance’s rates, lowest first', () => {
    expect(gstRateOptions([40, 0, 5, 18], 18)).toEqual([0, 5, 18, 40]);
  });

  it.each([12, 28])('keeps a listing saved at %s%% on offer after Finance drops it', (saved) => {
    expect(gstRateOptions([0, 5, 18], saved)).toEqual([0, 5, 18, saved].sort((a, b) => a - b));
  });

  it.each([[undefined], [null], [[]]])('offers the built-in rates while Finance’s are %j', (rates) => {
    expect(gstRateOptions(rates, 18)).toEqual([...GST_RATE_OPTIONS]);
  });
});

describe('makeProductListingSchema', () => {
  it.each([
    [40, true],
    [50, true],
    [51, false],
    [-1, false],
  ])('takes a GST rate of %s as valid: %s', (tax_percent, valid_rate) => {
    expect(makeProductListingSchema(t).safeParse({ ...valid, tax_percent }).success).toBe(valid_rate);
  });

  it('accepts a complete ShipRocket listing and turns blanks into "none"', () => {
    const result = makeProductListingSchema(t).safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data?.shelf_life_days).toBeNull();
    expect(result.data?.free_delivery_above).toBeNull();
    expect(result.data?.package_type).toBe('BOX');
  });

  it('names an unfinished category row, a short title and a missing pickup address', () => {
    const messages = messagesOf({ ...valid, categories: [{ ...category, sub_id: '' }], product_name: 'ab', pickup_location_id: '' });
    expect(messages).toEqual(
      expect.arrayContaining([
        'categories.0|Select a Super category, Category and Sub category',
        'product_name|Product title is too short',
        'pickup_location_id|Select a pickup address',
      ]),
    );
  });

  it('refuses a listing with no stock across its variants, and a blank variant price', () => {
    expect(messagesOf({ ...valid, variants: [{ ...variant, inventory_count: 0 }] })).toContain(
      'variants|Total stock across variants must be at least 1',
    );
    expect(messagesOf({ ...valid, variants: [{ ...variant, unit_cost: '' }] })).toContain('variants.0.unit_cost|Enter the variant price');
  });

  it('still raises the packaging rules while another field has a type error', () => {
    const messages = messagesOf({ ...valid, weight_kg: '', variants: [{ ...variant, unit_cost: '' }] });
    expect(messages).toContain('weight_kg|partners.listProductsPage.weightRequired');
  });

  it('bounds the commission and the free-delivery amount', () => {
    expect(messagesOf({ ...valid, commission_pct: 4 })).toContain('commission_pct|Commission starts at 5%');
    expect(messagesOf({ ...valid, commission_pct: 51 })).toContain('commission_pct|Commission cannot exceed 50%');
    expect(messagesOf({ ...valid, free_delivery_above: -1 })).toContain('free_delivery_above|Amount cannot be negative');
    expect(messagesOf({ ...valid, free_delivery_above: 'abc' })).toContain('free_delivery_above|Enter a valid amount');
  });

  it('does not run the rules over a value that is not an object', () => {
    expect(makeProductListingSchema(t).safeParse(null).success).toBe(false);
  });
});

describe('makeProductSettingsSchema', () => {
  const schema = makeProductSettingsSchema(t);
  const invalid = `partners.productSettings.returnWindowInvalid:${JSON.stringify({ max: RETURN_WINDOW_MAX_DAYS })}`;

  it('reads typed numbers and keeps the low-stock switch', () => {
    expect(schema.parse({ low_stock_alert: '5', notify_low_stock: true, return_window_days: '7' })).toEqual({
      low_stock_alert: 5,
      notify_low_stock: true,
      return_window_days: 7,
      country_of_origin: '',
      importer_details: '',
      warranty_terms: '',
      return_shipping: '',
    });
  });

  it('trims the warranty and return shipping lines, and caps them at 200', () => {
    const base = { low_stock_alert: 0, notify_low_stock: false, return_window_days: 0 };
    expect(schema.parse({ ...base, warranty_terms: ' 1 year ', return_shipping: ' Free ' })).toMatchObject({
      warranty_terms: '1 year',
      return_shipping: 'Free',
    });
    const long = schema.safeParse({ ...base, warranty_terms: 'x'.repeat(201), return_shipping: 'x'.repeat(201) });
    expect(long.success ? [] : long.error.issues.map((issue) => issue.message)).toEqual([
      `partners.productSettings.originTooLong:${JSON.stringify({ max: 200 })}`,
      `partners.productSettings.originTooLong:${JSON.stringify({ max: 200 })}`,
    ]);
  });

  it('trims the country of origin and importer, and caps their length', () => {
    const base = { low_stock_alert: 0, notify_low_stock: false, return_window_days: 0 };
    expect(schema.parse({ ...base, country_of_origin: ' India ', importer_details: ' Acme ' })).toMatchObject({
      country_of_origin: 'India',
      importer_details: 'Acme',
    });
    const long = schema.safeParse({ ...base, country_of_origin: 'x'.repeat(81), importer_details: 'x'.repeat(501) });
    expect(long.success ? [] : long.error.issues.map((issue) => issue.message)).toEqual([
      `partners.productSettings.originTooLong:${JSON.stringify({ max: 80 })}`,
      `partners.productSettings.originTooLong:${JSON.stringify({ max: 500 })}`,
    ]);
  });

  it('accepts the boundaries: 0 alert, 0 and the max return window', () => {
    expect(schema.safeParse({ low_stock_alert: 0, notify_low_stock: false, return_window_days: 0 }).success).toBe(true);
    expect(schema.safeParse({ low_stock_alert: 0, notify_low_stock: false, return_window_days: RETURN_WINDOW_MAX_DAYS }).success).toBe(true);
  });

  it('refuses a negative or fractional alert and a return window past the max', () => {
    const issues = (input: unknown) => {
      const result = schema.safeParse(input);
      return result.success ? [] : result.error.issues.map((issue) => issue.message);
    };
    expect(issues({ low_stock_alert: -1, notify_low_stock: false, return_window_days: 0 })).toEqual(['Cannot be negative']);
    expect(issues({ low_stock_alert: 1.5, notify_low_stock: false, return_window_days: 0 })).toEqual(['Enter a whole number']);
    expect(issues({ low_stock_alert: 1, notify_low_stock: false, return_window_days: RETURN_WINDOW_MAX_DAYS + 1 })).toEqual([invalid]);
    expect(issues({ low_stock_alert: 1, notify_low_stock: false, return_window_days: 2.5 })).toEqual([invalid]);
  });
});

describe('isLowStock', () => {
  it('flags available stock at or below the threshold only when the product opted in', () => {
    expect(isLowStock({ notify_low_stock: true, available_count: 5, low_stock_alert: 5 })).toBe(true);
    expect(isLowStock({ notify_low_stock: true, available_count: 6, low_stock_alert: 5 })).toBe(false);
    expect(isLowStock({ notify_low_stock: false, available_count: 0, low_stock_alert: 5 })).toBe(false);
  });

  it('falls back to inventory when available is unknown, and to 0 for missing numbers', () => {
    expect(isLowStock({ notify_low_stock: true, inventory_count: 2, low_stock_alert: 3 })).toBe(true);
    expect(isLowStock({ notify_low_stock: true })).toBe(true);
    expect(isLowStock({})).toBe(false);
  });
});

describe('PRODUCT_LISTING_STEP_FIELDS', () => {
  it('validates the parcel on the Product step and nothing on Preview', () => {
    expect(PRODUCT_LISTING_STEP_FIELDS).toHaveLength(6);
    expect(PRODUCT_LISTING_STEP_FIELDS[1]).toContain('hsn_code');
    expect(PRODUCT_LISTING_STEP_FIELDS[5]).toEqual([]);
  });
});

describe('the packaging rules inside the listing schema', () => {
  it('requires the HSN code for a ShipRocket listing and checks its digits', () => {
    expect(messagesOf({ ...valid, hsn_code: '' })).toContain('hsn_code|partners.listProductsPage.hsnRequired');
    expect(messagesOf({ ...valid, hsn_code: '95A3' })).toContain('hsn_code|partners.listProductsPage.hsnFormat');
  });

  it('bounds a filled parcel dimension, on the product and on a variant', () => {
    const tooHeavy = messagesOf({ ...valid, weight_kg: 10000 });
    expect(tooHeavy.some((message) => message.startsWith('weight_kg|partners.listProductsPage.weightRange:'))).toBe(true);
    const variantSide = messagesOf({ ...valid, variants: [{ ...variant, length_cm: 100000 }] });
    expect(variantSide.some((message) => message.startsWith('variants.0.length_cm|partners.listProductsPage.sideRange:'))).toBe(true);
  });
});
