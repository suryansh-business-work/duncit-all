/**
 * The venue-offer pricing switches form — one rule set for Finance's defaults,
 * a venue's own and a host's own, on the web and in the native app. Each
 * switch is a position and a "follow the level above" flag; the schema guards
 * the shape a caller sends, so anything but those two booleans is refused.
 */
import { describe, expect, it } from 'vitest';

import { pricingInclusionSchema } from '../src/schemas';

const VALID = {
  venue_gst_inclusive: { follow: false, included: true },
  venue_commission_inclusive: { follow: true, included: false },
};

const issuePaths = (values: unknown) => {
  const result = pricingInclusionSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join('.'));
};

describe('pricingInclusionSchema', () => {
  it('accepts both switches, each a position and a follow flag, and returns them unchanged', () => {
    const result = pricingInclusionSchema.safeParse(VALID);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(VALID);
  });

  it('accepts every combination of positions and follow flags', () => {
    for (const follow of [true, false]) {
      for (const included of [true, false]) {
        const choice = { follow, included };
        expect(issuePaths({ venue_gst_inclusive: choice, venue_commission_inclusive: choice })).toEqual([]);
      }
    }
  });

  it('drops a key it does not know, so nothing extra reaches the API input', () => {
    const result = pricingInclusionSchema.safeParse({ ...VALID, venue_bill_inclusive: { follow: false, included: true } });
    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty('venue_bill_inclusive');
  });

  it('refuses a missing switch, naming it', () => {
    expect(issuePaths({ venue_gst_inclusive: VALID.venue_gst_inclusive })).toEqual(['venue_commission_inclusive']);
    expect(issuePaths({})).toEqual(['venue_gst_inclusive', 'venue_commission_inclusive']);
  });

  it('refuses a switch missing its position or its follow flag', () => {
    expect(issuePaths({ ...VALID, venue_gst_inclusive: { follow: false } })).toEqual(['venue_gst_inclusive.included']);
    expect(issuePaths({ ...VALID, venue_commission_inclusive: { included: true } })).toEqual(['venue_commission_inclusive.follow']);
  });

  it('refuses anything but a boolean — the API stores null for "follow", never a string or a number', () => {
    expect(issuePaths({ ...VALID, venue_gst_inclusive: { follow: false, included: 'true' } })).toEqual(['venue_gst_inclusive.included']);
    expect(issuePaths({ ...VALID, venue_commission_inclusive: { follow: 0, included: true } })).toEqual(['venue_commission_inclusive.follow']);
    expect(issuePaths({ ...VALID, venue_gst_inclusive: { follow: null, included: null } })).toEqual([
      'venue_gst_inclusive.follow',
      'venue_gst_inclusive.included',
    ]);
    // A bare boolean (the API's shape) is not the form's shape.
    expect(issuePaths({ ...VALID, venue_gst_inclusive: true })).toEqual(['venue_gst_inclusive']);
  });
});
