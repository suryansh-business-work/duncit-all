import { describe, expect, it } from 'vitest';
import { productTermRows, struckMrp } from '../src/product-terms';

describe('struckMrp', () => {
  it('compares a variant only with its own MRP', () => {
    expect(struckMrp({ mrp: 900 }, { mrp: 500 }, 400)).toBe(500);
    // The product's MRP is not this variant's MRP, so nothing is struck.
    expect(struckMrp({ mrp: 900 }, { mrp: null }, 400)).toBe(0);
  });

  it('uses the product MRP when there are no variants', () => {
    expect(struckMrp({ mrp: 900 }, null, 400)).toBe(900);
  });

  it('strikes nothing at or below the selling price, or with no product', () => {
    expect(struckMrp({ mrp: 400 }, undefined, 400)).toBe(0);
    expect(struckMrp({ mrp: 300 }, undefined, 400)).toBe(0);
    expect(struckMrp(null, null, 0)).toBe(0);
  });
});

describe('productTermRows', () => {
  const format = {
    t: (key: string, options?: { vars: Record<string, string | number> }) =>
      [key.replace('mweb.productDetailPage.', ''), options?.vars.days].filter((part) => part != null).join(':'),
    formatDate: (iso: string) => (iso === 'bad' ? '' : `on ${iso}`),
  };

  it('says the best-before date and the return window', () => {
    expect(productTermRows({ expiry_date: '2027-01-31', return_window_days: 7 }, format)).toEqual([
      { label: 'bestBefore', value: 'on 2027-01-31' },
      { label: 'returns', value: 'returnWithinDays:7' },
    ]);
  });

  it('has its own words for a one-day window', () => {
    expect(productTermRows({ return_window_days: 1 }, format)).toEqual([{ label: 'returns', value: 'returnWithinOneDay:1' }]);
  });

  it.each([0, null, undefined, -3])('says a product cannot be returned for a window of %s', (return_window_days) => {
    expect(productTermRows({ expiry_date: null, return_window_days }, format)).toEqual([{ label: 'returns', value: 'notReturnable' }]);
  });

  it('leaves out a date it cannot read', () => {
    expect(productTermRows({ expiry_date: 'bad', return_window_days: 2 }, format).map((row) => row.label)).toEqual(['returns']);
  });
});
