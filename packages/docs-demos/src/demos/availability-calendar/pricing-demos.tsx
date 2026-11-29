import {
  PriceBreakdownView,
  toFormValues,
  toPricingInput,
  type PriceBreakdown,
  type VenuePricingFormValues,
} from '@duncit/availability-calendar';
import { defineDemo } from '../../types';

/** The Venue Pricing Module's price card: every amount is the server quote's. */
export const priceBreakdownDemo = defineDemo<{ breakdown: PriceBreakdown }>({
  id: 'price-breakdown',
  title: 'Venue Pricing Module: how a quote reads',
  note:
    "Every amount is the server's (venuePriceQuote) — the view never prices. Add a rule, raise gst_pct with taxes, or set deposit: each line appears only when it applies. With both pricing switches off (gst_inclusive, commission_inclusive), Duncit's fee sits on top of what the venue receives.",
  mock: {
    breakdown: {
      model: 'PER_PAX',
      rate: 300,
      pax: 20,
      hours: 2,
      date: '2026-11-07',
      base: 6000,
      rules: [{ type: 'WEEKDAY_SURCHARGE', label: 'Saturday', mode: 'PERCENT', value: 20, amount: 1200 }],
      rules_total: 1200,
      cleaning_fee: 500,
      pet_fee: 0,
      quoted_price: 7700,
      venue_price: 7700,
      gst_pct: 18,
      taxes: 1386,
      venue_payout: 9086,
      platform_fee_pct: 10,
      platform_fee: 770,
      total: 9856,
      deposit: 2000,
      gst_inclusive: false,
      commission_inclusive: false,
    },
  },
  render: (mock) => <PriceBreakdownView breakdown={mock.breakdown} />,
});

/** The same card for a price that already holds the venue's GST and Duncit's fee (both switches on). */
export const priceBreakdownInclusiveDemo = defineDemo<{ breakdown: PriceBreakdown }>({
  id: 'price-breakdown-inclusive',
  title: 'Venue Pricing Module: a price with GST and Duncit’s fee inside',
  note:
    'A host offers ₹1,000 with both venue-offer pricing switches on: the pod pays exactly ₹1,000. The quoted price leads, only what is added on top follows it to the total, and the parts already in the total are listed under it with what the venue receives. Turn one switch off (and move its amount) to see it added on top instead.',
  mock: {
    breakdown: {
      model: 'FLAT',
      rate: 1000,
      pax: 20,
      hours: 2,
      date: '2026-11-07',
      base: 1000,
      rules: [],
      rules_total: 0,
      cleaning_fee: 0,
      pet_fee: 0,
      quoted_price: 1000,
      venue_price: 762.71,
      gst_pct: 18,
      taxes: 137.29,
      venue_payout: 900,
      platform_fee_pct: 10,
      platform_fee: 100,
      total: 1000,
      deposit: 0,
      gst_inclusive: true,
      commission_inclusive: true,
    },
  },
  render: (mock) => <PriceBreakdownView breakdown={mock.breakdown} />,
});

/** What the Venue Pricing Module form sends to updateVenuePricing. */
export const pricingInputDemo = defineDemo<{ values: VenuePricingFormValues }>({
  id: 'pricing-input',
  title: 'Venue Pricing Module: what the form sends',
  note:
    "Switch model to PER_SLOT and the rate is dropped; set custom_hours true and only the ticked days are sent. A rule sends only the fields its type reads.",
  mock: { values: { ...toFormValues(null), base_rate: 300 } },
  compute: (mock) => ({ 'toPricingInput(values)': toPricingInput(mock.values) }),
});
