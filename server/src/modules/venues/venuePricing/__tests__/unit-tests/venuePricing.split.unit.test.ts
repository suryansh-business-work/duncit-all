/**
 * How a quoted venue price splits between the venue, its GST and Duncit's
 * commission under the two inclusion switches — ₹1000 at 18% GST and 10%
 * commission in every combination, paise rounding, and the legacy reading of a
 * quote frozen before the switches.
 */
import { EXCLUSIVE_PRICING, inclusionOf, quotedPriceOf, splitVenuePrice } from '../../venuePricing.split';

const both = { gst_inclusive: true, commission_inclusive: true };
const gstOnly = { gst_inclusive: true, commission_inclusive: false };
const commissionOnly = { gst_inclusive: false, commission_inclusive: true };

/** Every split must add up: venue price + GST = payout, payout + fee = total. */
const expectBalanced = (s: ReturnType<typeof splitVenuePrice>) => {
  expect(s.venuePricePaise + s.taxesPaise).toBe(s.payoutPaise);
  expect(s.payoutPaise + s.feePaise).toBe(s.totalPaise);
};

describe('splitVenuePrice — ₹1000 at 18% GST, 10% commission', () => {
  it('both on top (the rule before the switches): 1000 + 180 GST + 100 commission = 1280', () => {
    const s = splitVenuePrice(100_000, 18, 10, EXCLUSIVE_PRICING);
    expect(s).toEqual({ venuePricePaise: 100_000, taxesPaise: 18_000, payoutPaise: 118_000, feePaise: 10_000, totalPaise: 128_000 });
  });

  it('both inclusive (the default now): the pod pays 1000 — Duncit 100, the venue 900 of which GST 137.29', () => {
    const s = splitVenuePrice(100_000, 18, 10, both);
    expect(s).toEqual({ venuePricePaise: 76_271, taxesPaise: 13_729, payoutPaise: 90_000, feePaise: 10_000, totalPaise: 100_000 });
  });

  it('GST on top, commission inside: Duncit 100, the venue 900 + 162 GST, the pod pays 1162', () => {
    const s = splitVenuePrice(100_000, 18, 10, commissionOnly);
    expect(s).toEqual({ venuePricePaise: 90_000, taxesPaise: 16_200, payoutPaise: 106_200, feePaise: 10_000, totalPaise: 116_200 });
  });

  it('GST inside, commission on top: the venue 1000 (GST 152.54 inside), Duncit 100 on top, the pod pays 1100', () => {
    const s = splitVenuePrice(100_000, 18, 10, gstOnly);
    expect(s).toEqual({ venuePricePaise: 84_746, taxesPaise: 15_254, payoutPaise: 100_000, feePaise: 10_000, totalPaise: 110_000 });
  });

  it('always takes the commission as its percent of the quoted price, whichever switch is on', () => {
    for (const inclusion of [EXCLUSIVE_PRICING, both, gstOnly, commissionOnly]) {
      const s = splitVenuePrice(100_000, 18, 10, inclusion);
      expect(s.feePaise).toBe(10_000);
      expectBalanced(s);
    }
  });
});

describe('splitVenuePrice — rounding and edges', () => {
  it('rounds each line half-up to the paisa and the lines still add up', () => {
    // ₹999.99 at 7.5%: the fee is 7499.925 paise → 7500; GST out of 92,499 is 14,110.02 → 14,110.
    const s = splitVenuePrice(99_999, 18, 7.5, both);
    expect(s).toEqual({ venuePricePaise: 78_389, taxesPaise: 14_110, payoutPaise: 92_499, feePaise: 7500, totalPaise: 99_999 });
    // Half a paisa of commission rounds up.
    expect(splitVenuePrice(5, 0, 10, EXCLUSIVE_PRICING).feePaise).toBe(1);
    expect(splitVenuePrice(5, 0, 10, both)).toEqual({ venuePricePaise: 4, taxesPaise: 0, payoutPaise: 4, feePaise: 1, totalPaise: 5 });
  });

  it('rounds a fractional quoted price to whole paise first', () => {
    expect(splitVenuePrice(100.6, 0, 0, EXCLUSIVE_PRICING).totalPaise).toBe(101);
  });

  it('with no GST (a venue that does not charge it) the venue price is its whole share, inside or on top', () => {
    expect(splitVenuePrice(100_000, 0, 10, both)).toEqual({
      venuePricePaise: 90_000,
      taxesPaise: 0,
      payoutPaise: 90_000,
      feePaise: 10_000,
      totalPaise: 100_000,
    });
    expect(splitVenuePrice(100_000, 0, 10, EXCLUSIVE_PRICING).totalPaise).toBe(110_000);
  });

  it('with no commission the venue is paid the whole quoted price', () => {
    expect(splitVenuePrice(100_000, 18, 0, both)).toEqual({
      venuePricePaise: 84_746,
      taxesPaise: 15_254,
      payoutPaise: 100_000,
      feePaise: 0,
      totalPaise: 100_000,
    });
    expect(splitVenuePrice(100_000, 0, 0, EXCLUSIVE_PRICING).totalPaise).toBe(100_000);
  });

  it('counts a negative or unreadable price as nothing', () => {
    const zero = { venuePricePaise: 0, taxesPaise: 0, payoutPaise: 0, feePaise: 0, totalPaise: 0 };
    expect(splitVenuePrice(-50_000, 18, 10, both)).toEqual(zero);
    expect(splitVenuePrice(Number.NaN, 18, 10, EXCLUSIVE_PRICING)).toEqual(zero);
  });

  it('counts a negative or unreadable percent as zero', () => {
    expect(splitVenuePrice(100_000, -18, -10, EXCLUSIVE_PRICING).totalPaise).toBe(100_000);
    expect(splitVenuePrice(100_000, Number.NaN, Number.NaN, both)).toEqual({
      venuePricePaise: 100_000,
      taxesPaise: 0,
      payoutPaise: 100_000,
      feePaise: 0,
      totalPaise: 100_000,
    });
  });

  it('keeps the both-exclusive rule frozen so no caller can change it', () => {
    expect(EXCLUSIVE_PRICING).toEqual({ gst_inclusive: false, commission_inclusive: false });
    expect(Object.isFrozen(EXCLUSIVE_PRICING)).toBe(true);
  });
});

describe('inclusionOf', () => {
  it('reads the flags a stored quote carries', () => {
    expect(inclusionOf(both)).toEqual(both);
    expect(inclusionOf(gstOnly)).toEqual(gstOnly);
    expect(inclusionOf(commissionOnly)).toEqual(commissionOnly);
  });

  it('reads a quote frozen before the switches as both on top, as it was priced', () => {
    expect(inclusionOf({})).toEqual(EXCLUSIVE_PRICING);
    expect(inclusionOf(null)).toEqual(EXCLUSIVE_PRICING);
    expect(inclusionOf(undefined)).toEqual(EXCLUSIVE_PRICING);
    expect(inclusionOf({ gst_inclusive: true })).toEqual(gstOnly);
  });

  it('only a real true counts, never a truthy stand-in', () => {
    const odd = { gst_inclusive: 'true', commission_inclusive: 1 } as unknown as Parameters<typeof inclusionOf>[0];
    expect(inclusionOf(odd)).toEqual(EXCLUSIVE_PRICING);
  });
});

describe('quotedPriceOf', () => {
  it('reads the quoted price a quote carries, even when its venue price is less', () => {
    expect(quotedPriceOf({ quoted_price: 1000, venue_price: 762.71 })).toBe(1000);
  });

  it('reads a legacy quote (no quoted price) by its venue price, which was the whole quoted price', () => {
    expect(quotedPriceOf({ venue_price: 1000 })).toBe(1000);
    expect(quotedPriceOf({ quoted_price: null, venue_price: 500 })).toBe(500);
  });

  it('keeps a quoted price of zero (a free venue) and reads nothing as zero', () => {
    expect(quotedPriceOf({ quoted_price: 0, venue_price: 500 })).toBe(0);
    expect(quotedPriceOf({})).toBe(0);
    expect(quotedPriceOf({ quoted_price: null, venue_price: null })).toBe(0);
  });
});
