/**
 * The one venue price calculation: every model, rule stacking, limits,
 * fees, GST, the commission on top, rounding, and the Asia/Kolkata day.
 */
import { applicableRules, guestRange, isPricingConfigured, quoteVenuePrice, spotsProblem } from '../../venuePricing.calc';
import type { QuoteRequest, VenuePricing } from '../../venuePricing.types';
import { quoteOffer, termsProblem } from '../../../venueOffer/venueOffer.quote';

const TZ = 'Asia/Kolkata';
// 2027-01-02 is a Saturday, 2027-01-04 a Monday (IST is UTC+05:30).
const ist = (ymd: string, hhmm: string) => new Date(`${ymd}T${hhmm}:00+05:30`);

const base: VenuePricing = {
  model: null,
  base_rate: 0,
  min_pax: 0,
  max_pax: 0,
  min_hours: 0,
  max_hours: 0,
  booking_increment_minutes: 60,
  slots: [],
  operating_hours: [],
  price_rules: [],
  deposit: 0,
  cleaning_fee: 0,
  pet_fee: 0,
  gst_enabled: false,
  blocked_dates: [],
};

const req = (overrides: Partial<QuoteRequest> = {}): QuoteRequest => ({
  start: ist('2027-01-02', '18:00'),
  end: ist('2027-01-02', '20:00'),
  pax: 0,
  commissionPct: 10,
  gstPct: 18,
  timeZone: TZ,
  ...overrides,
});

const ok = (pricing: VenuePricing, r: QuoteRequest) => {
  const result = quoteVenuePrice(pricing, r);
  if (!result.ok) throw new Error(`expected a quote, got ${result.code}: ${result.message}`);
  return result.breakdown;
};

const saturdayPlus20 = { type: 'WEEKDAY_SURCHARGE' as const, days: [6], mode: 'PERCENT' as const, value: 20 };

describe('quoteVenuePrice — models', () => {
  it('PER_PAX: 20 guests x Rs300 on a Saturday +20% = Rs7,200, commission on top', () => {
    const b = ok({ ...base, model: 'PER_PAX', base_rate: 300, min_pax: 1, price_rules: [saturdayPlus20] }, req({ pax: 20 }));
    expect(b.base).toBe(6000);
    expect(b.rules_total).toBe(1200);
    expect(b.venue_price).toBe(7200);
    expect(b.venue_payout).toBe(7200);
    expect(b.platform_fee).toBe(720);
    expect(b.total).toBe(7920);
    expect(b.pax).toBe(20);
  });

  it('PER_PAX: guests must sit inside min and max, both ends inclusive', () => {
    const p: VenuePricing = { ...base, model: 'PER_PAX', base_rate: 100, min_pax: 10, max_pax: 50 };
    expect(quoteVenuePrice(p, req({ pax: 9 }))).toMatchObject({ ok: false, code: 'PAX_OUT_OF_RANGE' });
    expect(ok(p, req({ pax: 10 })).base).toBe(1000);
    expect(ok(p, req({ pax: 50 })).base).toBe(5000);
    expect(quoteVenuePrice(p, req({ pax: 51 }))).toMatchObject({ ok: false, code: 'PAX_OUT_OF_RANGE' });
  });

  it('PER_PAX: zero guests is refused even with no minimum set', () => {
    const p: VenuePricing = { ...base, model: 'PER_PAX', base_rate: 100 };
    expect(quoteVenuePrice(p, req({ pax: 0 }))).toMatchObject({ ok: false, code: 'PAX_OUT_OF_RANGE' });
  });

  it('PER_HOUR: prices the hours, and holds min/max hours and the booking step', () => {
    const p: VenuePricing = { ...base, model: 'PER_HOUR', base_rate: 500, min_hours: 2, max_hours: 6, booking_increment_minutes: 30 };
    const b = ok(p, req({ end: ist('2027-01-02', '20:30') }));
    expect(b.hours).toBe(2.5);
    expect(b.base).toBe(1250);
    expect(ok(p, req()).base).toBe(1000);
    expect(quoteVenuePrice(p, req({ end: ist('2027-01-02', '19:30') }))).toMatchObject({ ok: false, code: 'HOURS_OUT_OF_RANGE' });
    expect(quoteVenuePrice(p, req({ end: ist('2027-01-03', '00:30') }))).toMatchObject({ ok: false, code: 'HOURS_OUT_OF_RANGE' });
    expect(quoteVenuePrice(p, req({ start: ist('2027-01-02', '18:15') }))).toMatchObject({ ok: false, code: 'INCREMENT_MISMATCH' });
  });

  it('PER_SLOT: books only a published window on its weekday, at that slot price', () => {
    const p: VenuePricing = {
      ...base,
      model: 'PER_SLOT',
      slots: [{ start_time: '18:00', end_time: '21:00', price: 2000, days_of_week: [6] }],
    };
    expect(ok(p, req({ end: ist('2027-01-02', '21:00') })).base).toBe(2000);
    expect(quoteVenuePrice(p, req({ start: ist('2027-01-04', '18:00'), end: ist('2027-01-04', '21:00') }))).toMatchObject({
      ok: false,
      code: 'NO_SUCH_SLOT',
    });
    expect(quoteVenuePrice(p, req())).toMatchObject({ ok: false, code: 'NO_SUCH_SLOT' });
  });

  it('FLAT: the rate whatever the window', () => {
    const p: VenuePricing = { ...base, model: 'FLAT', base_rate: 5000 };
    expect(ok(p, req()).base).toBe(5000);
    expect(ok(p, req({ end: ist('2027-01-02', '23:00') })).base).toBe(5000);
  });

  it('refuses an unset venue and an empty or reversed window', () => {
    expect(quoteVenuePrice(base, req())).toMatchObject({ ok: false, code: 'NOT_CONFIGURED' });
    expect(quoteVenuePrice(null, req())).toMatchObject({ ok: false, code: 'NOT_CONFIGURED' });
    const p: VenuePricing = { ...base, model: 'FLAT', base_rate: 100 };
    expect(quoteVenuePrice(p, req({ end: ist('2027-01-02', '18:00') }))).toMatchObject({ ok: false, code: 'INVALID_WINDOW' });
  });
});

describe('quoteVenuePrice — rules, fees and money', () => {
  const flat1000: VenuePricing = { ...base, model: 'FLAT', base_rate: 1000 };

  it('stacks weekday and date-range rules on the base, never compounded', () => {
    const p = {
      ...flat1000,
      price_rules: [saturdayPlus20, { type: 'DATE_RANGE' as const, from: '2027-01-01', to: '2027-01-05', mode: 'FLAT' as const, value: 500 }],
    };
    const b = ok(p, req());
    expect(b.rules.map((r) => r.amount)).toEqual([200, 500]);
    expect(b.venue_price).toBe(1700);
  });

  it('a matching date override replaces every other rule that day', () => {
    const p = {
      ...flat1000,
      price_rules: [saturdayPlus20, { type: 'DATE_OVERRIDE' as const, dates: ['2027-01-02'], mode: 'PERCENT' as const, value: -10, label: 'New year' }],
    };
    const b = ok(p, req());
    expect(b.rules).toEqual([{ type: 'DATE_OVERRIDE', label: 'New year', mode: 'PERCENT', value: -10, amount: -100 }]);
    expect(b.venue_price).toBe(900);
  });

  it('a discount never takes the price below zero', () => {
    const p = { ...flat1000, price_rules: [{ type: 'WEEKDAY_SURCHARGE' as const, days: [6], mode: 'FLAT' as const, value: -2000 }] };
    expect(ok(p, req()).venue_price).toBe(0);
  });

  it('never tops the price up: a retired minimum spend still on a venue is ignored', () => {
    const legacy = { ...flat1000, min_spend: 1500 } as typeof flat1000;
    const b = ok(legacy, req());
    expect(b.venue_price).toBe(1000);
    expect(b).not.toHaveProperty('min_spend_top_up');
  });

  it('adds fees and GST to the venue payout; commission on the price; deposit outside the total', () => {
    const p = { ...flat1000, cleaning_fee: 200, pet_fee: 100, gst_enabled: true, deposit: 2000 };
    const b = ok(p, req({ pets: true }));
    expect(b.venue_price).toBe(1300);
    expect(b.taxes).toBe(234);
    expect(b.venue_payout).toBe(1534);
    expect(b.platform_fee).toBe(130);
    expect(b.total).toBe(1664);
    expect(b.deposit).toBe(2000);
    expect(ok(p, req({ pets: false })).pet_fee).toBe(0);
    expect(ok({ ...p, gst_enabled: false }, req()).taxes).toBe(0);
  });

  it('rounds each line half-up to the paisa so the lines add up', () => {
    const p: VenuePricing = { ...base, model: 'PER_PAX', base_rate: 333.33, min_pax: 1, gst_enabled: true };
    const b = ok(p, req({ pax: 3, commissionPct: 7.5 }));
    expect(b.venue_price).toBe(999.99);
    expect(b.taxes).toBe(180);
    expect(b.platform_fee).toBe(75);
    expect(b.total).toBe(Math.round((b.venue_payout + b.platform_fee) * 100) / 100);
  });

  it('judges the day on the Asia/Kolkata clock, not UTC', () => {
    // 20:00 UTC on Saturday is 01:30 IST on Sunday: the Saturday surcharge must not apply.
    const p = { ...flat1000, price_rules: [saturdayPlus20] };
    const b = ok(p, req({ start: new Date('2027-01-02T20:00:00Z'), end: new Date('2027-01-02T22:00:00Z') }));
    expect(b.date).toBe('2027-01-03');
    expect(b.rules).toHaveLength(0);
  });
});

describe('helpers', () => {
  it('isPricingConfigured needs a model and a rate, or a slot for PER_SLOT', () => {
    expect(isPricingConfigured(null)).toBe(false);
    expect(isPricingConfigured({ ...base, model: 'FLAT', base_rate: 0 })).toBe(false);
    expect(isPricingConfigured({ ...base, model: 'FLAT', base_rate: 1 })).toBe(true);
    expect(isPricingConfigured({ ...base, model: 'PER_SLOT' })).toBe(false);
    expect(isPricingConfigured({ ...base, model: 'PER_SLOT', slots: [{ start_time: '10:00', end_time: '11:00', price: 0, days_of_week: [1] }] })).toBe(true);
  });

  it('applicableRules labels a rule by its type when it has no label', () => {
    const { applied } = applicableRules([{ ...saturdayPlus20 }], '2027-01-02', 6, 10000);
    expect(applied[0]).toMatchObject({ label: 'Weekday surcharge', amount: 20 });
  });
});

describe('guest range as spot bounds', () => {
  const hourly: VenuePricing = { ...base, model: 'PER_HOUR', base_rate: 1000, min_pax: 4, max_pax: 20 };

  it('reads the venue guest range for every model, 0s when pricing is unset', () => {
    expect(guestRange(hourly)).toEqual({ min: 4, max: 20 });
    expect(guestRange({ ...hourly, model: 'FLAT' })).toEqual({ min: 4, max: 20 });
    expect(guestRange({ ...hourly, model: null })).toEqual({ min: 0, max: 0 });
    expect(guestRange(null)).toEqual({ min: 0, max: 0 });
  });

  it('floors fractional limits and treats missing ones as none', () => {
    expect(guestRange({ ...hourly, min_pax: 3.7, max_pax: 19.9 })).toEqual({ min: 3, max: 19 });
    expect(guestRange({ model: 'PER_HOUR' })).toEqual({ min: 0, max: 0 });
  });

  it('accepts spots inside the range and under the space capacity, edges included', () => {
    expect(spotsProblem(hourly, 4, 30)).toBeNull();
    expect(spotsProblem(hourly, 20, 30)).toBeNull();
    expect(spotsProblem(hourly, 12, 12)).toBeNull();
  });

  it('refuses spots outside the venue guest range, naming the range', () => {
    expect(spotsProblem(hourly, 3, 30)).toBe('This venue takes 4 to 20 guests — pick spots in that range');
    expect(spotsProblem(hourly, 21, 30)).toBe('This venue takes 4 to 20 guests — pick spots in that range');
  });

  it('with no maximum, only refuses spots below the minimum', () => {
    const open = { ...hourly, max_pax: 0 };
    expect(spotsProblem(open, 2, 0)).toBe('This venue takes at least 4 guests — pick at least that many spots');
    expect(spotsProblem(open, 500, 0)).toBeNull();
  });

  it('refuses spots above the space capacity even inside the venue range', () => {
    expect(spotsProblem(hourly, 15, 10)).toBe('This space holds 10 people — pick 10 spots or fewer');
  });

  it('lets any spots through when neither the venue nor the space caps them', () => {
    expect(spotsProblem({ ...base, model: null }, 9999, 0)).toBeNull();
  });
});

describe('quoteOffer — the host names the terms, the venue adds its charges', () => {
  // The venue's own model and rate are ignored: only its charges count.
  const venue: VenuePricing = { ...base, model: 'PER_HOUR', base_rate: 9999, min_pax: 50, max_hours: 1, cleaning_fee: 500, price_rules: [saturdayPlus20] };
  const quote = (terms: Parameters<typeof quoteOffer>[1], r: QuoteRequest) => {
    const result = quoteOffer(venue, terms, r);
    if (!result.ok) throw new Error(`expected a quote, got ${result.code}: ${result.message}`);
    return result.breakdown;
  };

  it('PER_GUEST: 20 guests x Rs300 +20% Saturday + Rs500 cleaning, commission on top', () => {
    const b = quote({ model: 'PER_GUEST', rate: 300 }, req({ pax: 20 }));
    expect(b.model).toBe('PER_PAX');
    expect(b.base).toBe(6000);
    expect(b.rules_total).toBe(1200);
    expect(b.cleaning_fee).toBe(500);
    expect(b.venue_payout).toBe(7700);
    expect(b.platform_fee).toBe(770);
    expect(b.total).toBe(8470);
  });

  it("PER_HOUR prices the hours booked, not bounded by the venue's old hour limits", () => {
    const b = quote({ model: 'PER_HOUR', rate: 1000 }, req({ start: ist('2027-01-04', '10:00'), end: ist('2027-01-04', '13:30') }));
    expect(b.hours).toBe(3.5);
    expect(b.base).toBe(3500);
    expect(b.venue_price).toBe(4000);
  });

  it('FLAT is one price for the picked window, however long it is, and is labelled FLAT', () => {
    const evening = quote({ model: 'FLAT', rate: 2500 }, req({ start: ist('2027-01-04', '18:00'), end: ist('2027-01-04', '22:00') }));
    expect(evening.model).toBe('FLAT');
    expect(evening.base).toBe(2500);
    const hour = quote({ model: 'FLAT', rate: 2500 }, req({ start: ist('2027-01-04', '18:00'), end: ist('2027-01-04', '19:00') }));
    expect(hour.total).toBe(evening.total);
  });

  it('refuses terms with no model or no positive amount, and accepts sound ones', () => {
    expect(termsProblem(null)).not.toBeNull();
    // "For the slot" is retired: an offer can no longer be made on it.
    expect(termsProblem({ model: 'PER_SLOT' as never, rate: 2500 })).toBe('Pick how you will pay the venue: per guest, per hour or a flat price');
    expect(termsProblem({ model: 'PER_GUEST' })).not.toBeNull();
    expect(termsProblem({ model: 'FLAT', rate: 0 })).not.toBeNull();
    expect(termsProblem({ model: 'FLAT', rate: 20_000_000 })).not.toBeNull();
    expect(termsProblem({ model: 'PER_HOUR', rate: 800 })).toBeNull();
  });
});

describe('quoteVenuePrice — the GST and commission inclusion switches', () => {
  // ₹1000 for the evening, at 18% GST (the venue charges it) and 10% commission.
  const flat1000: VenuePricing = { ...base, model: 'FLAT', base_rate: 1000, gst_enabled: true };
  const money = (b: ReturnType<typeof ok>) => ({
    quoted_price: b.quoted_price,
    gst_inclusive: b.gst_inclusive,
    commission_inclusive: b.commission_inclusive,
    venue_price: b.venue_price,
    taxes: b.taxes,
    venue_payout: b.venue_payout,
    platform_fee: b.platform_fee,
    total: b.total,
  });

  it('without the switches prices both on top, as every quote frozen before them was: 1280', () => {
    expect(money(ok(flat1000, req()))).toEqual({
      quoted_price: 1000,
      gst_inclusive: false,
      commission_inclusive: false,
      venue_price: 1000,
      taxes: 180,
      venue_payout: 1180,
      platform_fee: 100,
      total: 1280,
    });
  });

  it('both inclusive: the pod pays 1000, Duncit takes 100, the venue is paid 900 of which GST 137.29', () => {
    expect(money(ok(flat1000, req({ gstInclusive: true, commissionInclusive: true })))).toEqual({
      quoted_price: 1000,
      gst_inclusive: true,
      commission_inclusive: true,
      venue_price: 762.71,
      taxes: 137.29,
      venue_payout: 900,
      platform_fee: 100,
      total: 1000,
    });
  });

  it('GST on top, commission inside: 1162', () => {
    expect(money(ok(flat1000, req({ commissionInclusive: true })))).toMatchObject({
      gst_inclusive: false,
      commission_inclusive: true,
      venue_price: 900,
      taxes: 162,
      venue_payout: 1062,
      platform_fee: 100,
      total: 1162,
    });
  });

  it('GST inside, commission on top: 1100', () => {
    expect(money(ok(flat1000, req({ gstInclusive: true })))).toMatchObject({
      gst_inclusive: true,
      commission_inclusive: false,
      venue_price: 847.46,
      taxes: 152.54,
      venue_payout: 1000,
      platform_fee: 100,
      total: 1100,
    });
  });

  it('the quoted price holds the price rules and the fees; the split works on all of it', () => {
    const p = { ...flat1000, cleaning_fee: 200, pet_fee: 100, price_rules: [saturdayPlus20] };
    const b = ok(p, req({ pets: true, gstInclusive: true, commissionInclusive: true }));
    // 1000 + 200 Saturday + 200 cleaning + 100 pet = 1500 quoted; Duncit 150; venue 1350, GST 205.93 inside.
    expect(money(b)).toEqual({
      quoted_price: 1500,
      gst_inclusive: true,
      commission_inclusive: true,
      venue_price: 1144.07,
      taxes: 205.93,
      venue_payout: 1350,
      platform_fee: 150,
      total: 1500,
    });
  });

  it('a venue that does not charge GST has none inside the price either', () => {
    const b = ok({ ...flat1000, gst_enabled: false }, req({ gstInclusive: true, commissionInclusive: true }));
    expect(money(b)).toMatchObject({ gst_inclusive: true, venue_price: 900, taxes: 0, venue_payout: 900, platform_fee: 100, total: 1000 });
    expect(b.gst_pct).toBe(0);
  });

  it('keeps every quote balanced: venue price + GST = payout, payout + commission = total', () => {
    const p: VenuePricing = { ...base, model: 'PER_PAX', base_rate: 333.33, min_pax: 1, gst_enabled: true };
    for (const flags of [{}, { gstInclusive: true }, { commissionInclusive: true }, { gstInclusive: true, commissionInclusive: true }]) {
      const b = ok(p, req({ pax: 3, commissionPct: 7.5, ...flags }));
      expect(b.quoted_price).toBe(999.99);
      expect(Math.round((b.venue_price + b.taxes) * 100)).toBe(Math.round(b.venue_payout * 100));
      expect(Math.round((b.venue_payout + b.platform_fee) * 100)).toBe(Math.round(b.total * 100));
      expect(b.platform_fee).toBe(75);
    }
  });

  it('a switch is on only when it is really true', () => {
    const b = ok(flat1000, req({ gstInclusive: 'yes' as unknown as boolean, commissionInclusive: 1 as unknown as boolean }));
    expect(b).toMatchObject({ gst_inclusive: false, commission_inclusive: false, total: 1280 });
  });
});
