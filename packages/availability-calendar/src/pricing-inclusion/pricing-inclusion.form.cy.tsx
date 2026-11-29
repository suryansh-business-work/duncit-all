import { describe, expect, it } from 'vitest';
import { pricingInclusionSchema } from '@duncit/forms/schemas';
import {
  pricingInclusionFormValues,
  pricingInclusionInput,
  type PricingInclusionLevel,
  type VenuePricingInclusion,
} from '@duncit/utils';

/**
 * The pricing form's rules: the values it starts from (the level's stored
 * switches, a followed one showing the position it follows) always pass the
 * schema it validates with, and Save sends exactly what the level stores —
 * null for a followed switch, true/false for an own one.
 */
const INCLUDED = { gst_inclusive: true, commission_inclusive: true };
const ON_TOP = { gst_inclusive: false, commission_inclusive: false };
const STORED: (Partial<VenuePricingInclusion> | null)[] = [
  null,
  {},
  { venue_gst_inclusive: null, venue_commission_inclusive: null },
  { venue_gst_inclusive: true, venue_commission_inclusive: false },
  { venue_gst_inclusive: false, venue_commission_inclusive: null },
];

describe('pricing inclusion form values', () => {
  it('starts every level from values its own schema accepts', () => {
    for (const level of ['DEFAULT', 'VENUE', 'HOST'] as PricingInclusionLevel[]) {
      for (const own of STORED) {
        for (const inherited of [INCLUDED, ON_TOP]) {
          const parsed = pricingInclusionSchema.safeParse(pricingInclusionFormValues(own, inherited, level));
          expect(parsed.success).toBe(true);
        }
      }
    }
  });

  it("saves a venue or host's untouched form as exactly what it stores", () => {
    for (const level of ['VENUE', 'HOST'] as const) {
      const own = { venue_gst_inclusive: null, venue_commission_inclusive: false };
      const values = pricingInclusionSchema.parse(pricingInclusionFormValues(own, INCLUDED, level));
      expect(pricingInclusionInput(values, level)).toEqual(own);
    }
  });

  it('turns a followed switch into its own position once follow is unticked', () => {
    const values = pricingInclusionSchema.parse(pricingInclusionFormValues(null, INCLUDED, 'HOST'));
    values.venue_commission_inclusive = { follow: false, included: false };
    expect(pricingInclusionInput(values, 'HOST')).toEqual({ venue_gst_inclusive: null, venue_commission_inclusive: false });
  });

  it("saves Finance's defaults as positions, never null", () => {
    const values = pricingInclusionSchema.parse(pricingInclusionFormValues(null, ON_TOP, 'DEFAULT'));
    expect(values).toEqual({
      venue_gst_inclusive: { follow: false, included: false },
      venue_commission_inclusive: { follow: false, included: false },
    });
    expect(pricingInclusionInput(values, 'DEFAULT')).toEqual({ venue_gst_inclusive: false, venue_commission_inclusive: false });
  });

  it('refuses a value that is not the form shape', () => {
    const result = pricingInclusionSchema.safeParse({
      venue_gst_inclusive: { follow: false, included: 'yes' },
      venue_commission_inclusive: { follow: false, included: true },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['venue_gst_inclusive.included']);
  });
});
