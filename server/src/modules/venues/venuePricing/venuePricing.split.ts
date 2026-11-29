/**
 * How a venue price splits between the venue, the venue's GST and Duncit's
 * venue commission — the one rule every quote, frozen booking and re-price
 * uses, so a preview and the settlement can never disagree.
 *
 * `quotedPaise` is the price as quoted: the host's offer (or the venue's own
 * price) with the venue's price rules and fees. Duncit's commission is ALWAYS
 * its percent of that quoted price; two switches only say whether each part
 * already sits inside it or is added on top:
 *   - commission inclusive: the commission comes out of the quoted price and
 *     the venue's share is the rest; exclusive: the venue's share is the whole
 *     quoted price and the commission is added on top.
 *   - GST inclusive: the venue's share already holds its GST, extracted as
 *     share × g / (100 + g) — the same inclusive rule checkout uses; exclusive:
 *     GST is added on top of the share.
 *
 * ₹1000 at 18% GST and 10% commission:
 *   both exclusive (the rule before the switches)  → 1000 + 180 + 100 = 1280
 *   both inclusive (Finance's default now)         → 1000: Duncit 100, venue
 *                                                    900 of which GST 137.29
 *
 * Integer paise, half-up once per line, so the lines always add up:
 *   venue_price + taxes = venue_payout;  venue_payout + fee = total.
 */

/** Whether a quoted venue price already holds the venue's GST and Duncit's commission. */
export interface PriceInclusion {
  gst_inclusive: boolean;
  commission_inclusive: boolean;
}

/** Both on top — how every quote was priced before the switches, and how those quotes still re-price. */
export const EXCLUSIVE_PRICING: Readonly<PriceInclusion> = Object.freeze({
  gst_inclusive: false,
  commission_inclusive: false,
});

export interface VenuePriceSplit {
  /** The venue's own taxable value: its share without GST. */
  venuePricePaise: number;
  taxesPaise: number;
  /** venue price + GST — exactly what the venue is paid. */
  payoutPaise: number;
  /** Duncit's venue commission. */
  feePaise: number;
  /** payout + fee — the whole cost to the pod. */
  totalPaise: number;
}

const pctOf = (paise: number, pct: number) => Math.round((paise * pct) / 100);

/** The flags a stored quote carries; a quote frozen before the switches has none and was priced both-exclusive. */
export const inclusionOf = (quote: Partial<PriceInclusion> | null | undefined): PriceInclusion => ({
  gst_inclusive: quote?.gst_inclusive === true,
  commission_inclusive: quote?.commission_inclusive === true,
});

/** A stored quote's quoted price; one frozen before the switches was priced both-exclusive, so it is its venue price. */
export const quotedPriceOf = (quote: { quoted_price?: number | null; venue_price?: number | null }): number =>
  Number(quote.quoted_price ?? quote.venue_price) || 0;

/** Splits a quoted price by the rule above. Pure; negative inputs count as zero. */
export function splitVenuePrice(
  quotedPaise: number,
  gstPct: number,
  feePct: number,
  inclusion: Readonly<PriceInclusion>
): VenuePriceSplit {
  const quoted = Math.max(0, Math.round(Number(quotedPaise) || 0));
  const gst = Math.max(0, Number(gstPct) || 0);
  const fee = pctOf(quoted, Math.max(0, Number(feePct) || 0));
  const share = inclusion.commission_inclusive ? quoted - fee : quoted;
  const taxes = inclusion.gst_inclusive ? Math.round((share * gst) / (100 + gst)) : pctOf(share, gst);
  const venuePrice = inclusion.gst_inclusive ? share - taxes : share;
  const payout = venuePrice + taxes;
  return { venuePricePaise: venuePrice, taxesPaise: taxes, payoutPaise: payout, feePaise: fee, totalPaise: payout + fee };
}
