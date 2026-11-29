import { describe, expect, it } from 'vitest';
import { pricingInclusionChanges, pricingInclusionValues } from '../../src/shared/pricingInclusion';

/**
 * The console editors' side of the venue-offer pricing switches: opening a
 * record's stored switches as form values, and writing back only what moved.
 */
const choice = (follow: boolean, included: boolean) => ({ follow, included });

describe('pricingInclusionValues', () => {
  it("shows a followed switch in the position Finance's default gives it", () => {
    expect(
      pricingInclusionValues(
        { venue_gst_inclusive: null, venue_commission_inclusive: false },
        { gst_inclusive: true, commission_inclusive: true },
        'VENUE',
      ),
    ).toEqual({ venue_gst_inclusive: choice(true, true), venue_commission_inclusive: choice(false, false) });
  });

  it('opens before the defaults answer, following every unset switch', () => {
    const values = pricingInclusionValues(null, null, 'HOST');
    expect(values.venue_gst_inclusive.follow).toBe(true);
    expect(values.venue_commission_inclusive.follow).toBe(true);
    // A set switch shows its own position whatever the defaults are.
    expect(pricingInclusionValues({ venue_gst_inclusive: true }, undefined, 'HOST').venue_gst_inclusive).toEqual(
      choice(false, true),
    );
  });
});

describe('pricingInclusionChanges', () => {
  const stored = { venue_gst_inclusive: null, venue_commission_inclusive: false };

  it('answers null when nothing moved, so nothing is written', () => {
    // A followed switch's shown position is not a change: it still sends null.
    expect(
      pricingInclusionChanges(
        { venue_gst_inclusive: choice(true, true), venue_commission_inclusive: choice(false, false) },
        stored,
        'VENUE',
      ),
    ).toBeNull();
  });

  it('sends only the switch that moved', () => {
    expect(
      pricingInclusionChanges(
        { venue_gst_inclusive: choice(false, false), venue_commission_inclusive: choice(false, false) },
        stored,
        'VENUE',
      ),
    ).toEqual({ venue_gst_inclusive: false });
  });

  it('sends a switch handed back to the level above as null', () => {
    expect(
      pricingInclusionChanges(
        { venue_gst_inclusive: choice(true, false), venue_commission_inclusive: choice(true, true) },
        stored,
        'HOST',
      ),
    ).toEqual({ venue_commission_inclusive: null });
  });

  it('reads a record not saved yet (or never set) as following both', () => {
    const followBoth = { venue_gst_inclusive: choice(true, true), venue_commission_inclusive: choice(true, false) };
    expect(pricingInclusionChanges(followBoth, null, 'VENUE')).toBeNull();
    expect(pricingInclusionChanges(followBoth, {}, 'HOST')).toBeNull();
    expect(
      pricingInclusionChanges(
        { venue_gst_inclusive: choice(false, true), venue_commission_inclusive: choice(false, true) },
        undefined,
        'VENUE',
      ),
    ).toEqual({ venue_gst_inclusive: true, venue_commission_inclusive: true });
  });
});
