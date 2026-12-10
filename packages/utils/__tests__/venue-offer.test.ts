/**
 * Venue offers — what a host sends a venue from Create Pod, and how the
 * pickers and the pending page name it.
 */
import { describe, expect, it } from 'vitest';

import { bookingMinMinutes, bookingStepMinutes, WHOLE_VENUE_SPACE } from '../src/venue-booking';
import {
  ACCEPT_VENUE_COUNTER_OFFER_SDL,
  COUNTER_VENUE_OFFER_AS_HOST_SDL,
  FREE_VENUE_OFFER_KEY,
  FREE_VENUE_OFFER_MODEL,
  HOST_OFFER_MODELS,
  hostOfferModelsFor,
  isFreeVenueOfferModel,
  isHostOfferModel,
  venueOfferHelpKey,
  HOST_COUNTER_QUOTE_SDL,
  HOST_ACCEPT_QUOTE_SDL,
  POD_VENUE_OFFER_SDL,
  REJECT_VENUE_COUNTER_OFFER_SDL,
  VENUE_OFFER_ASK_LIMITS,
  VENUE_OFFER_CALENDAR_SDL,
  VENUE_OFFER_MODELS,
  VENUE_OFFER_MODEL_KEY,
  VENUE_OFFER_QUOTE_SDL,
  VENUE_MIN_BUSINESS_KEY,
  hostMayAnswerCounter,
  hostOfferActions,
  isOfferChangedError,
  isVenueOfferModel,
  mayCounter,
  moneyRangeText,
  offerCalendarPicks,
  offerCountersLeft,
  offerBookingArgs,
  offerEarningsArgs,
  offerGuestFloor,
  offerGuestsText,
  offerPickerRules,
  offerQuoteRange,
  offerRateOf,
  offeringsFromText,
  offeringsToText,
  venueOfferInput,
  venueOfferModelKey,
  venueOfferPrefillValues,
  venueOfferPriceInput,
  venueOfferStatusKey,
  venueOfferTermsText,
  venueMinBusinessLines,
  venueOfferFloor,
  offerBelowFloor,
  offerWindowHours,
  offerFewestGuests,
  offerAmountAtMinimum,
  offerMinSpendShortfall,
  venueMinSpendText,
  venueMinimumLines,
  minSpendShortfallText,
  openingOfferMinSpendShortfall,
  type VenueOfferSource,
} from '../src/venue-offer';

describe('offerWindowHours', () => {
  it('is the window in hours, to the whole minute, as the server prices it', () => {
    expect(offerWindowHours('2027-01-04T18:00:00+05:30', '2027-01-04T20:30:00+05:30')).toBe(2.5);
    expect(offerWindowHours(new Date('2027-01-04T18:00:00Z'), new Date('2027-01-04T18:00:29Z'))).toBe(0);
  });

  it('is 0 for a missing, unreadable or reversed window', () => {
    expect(offerWindowHours(null, '2027-01-04T20:00:00Z')).toBe(0);
    expect(offerWindowHours('2027-01-04T20:00:00Z', undefined)).toBe(0);
    expect(offerWindowHours('soon', '2027-01-04T20:00:00Z')).toBe(0);
    expect(offerWindowHours('2027-01-04T20:00:00Z', '2027-01-04T18:00:00Z')).toBe(0);
  });
});

describe('offerFewestGuests', () => {
  it('is the minimum while it is below the guests booked, else the guests', () => {
    expect(offerFewestGuests(6, 20)).toBe(6);
    expect(offerFewestGuests(20, 20)).toBe(20);
    expect(offerFewestGuests(25, 20)).toBe(20);
  });

  it('reads a missing or zero minimum as one guest, like the server', () => {
    expect(offerFewestGuests(0, 20)).toBe(1);
    expect(offerFewestGuests(null, 20)).toBe(1);
    expect(offerFewestGuests(6.9, 20)).toBe(6);
    expect(offerFewestGuests(6, undefined)).toBe(0);
  });
});

describe('offerAmountAtMinimum', () => {
  const at = { minGuests: 6, pax: 20, hours: 2.5 };

  it('is the rate times the fewest guests, times the hours, or the flat price', () => {
    expect(offerAmountAtMinimum('PER_GUEST', '500', at)).toBe(3000);
    expect(offerAmountAtMinimum('PER_HOUR', 1200.5, at)).toBe(3001.25);
    expect(offerAmountAtMinimum('FLAT', '4999.99', at)).toBe(4999.99);
  });

  it('is nothing for a free ask, an unknown basis or nothing typed', () => {
    expect(offerAmountAtMinimum('FREE', 500, at)).toBe(0);
    expect(offerAmountAtMinimum('PER_SLOT', 500, at)).toBe(0);
    expect(offerAmountAtMinimum('PER_GUEST', '', at)).toBe(0);
    expect(offerAmountAtMinimum('PER_HOUR', 500, { ...at, hours: Number.NaN })).toBe(0);
  });
});

describe('offerMinSpendShortfall', () => {
  const at = { minGuests: 6, pax: 20, hours: 2 };

  it('names the minimum, what the offer comes to and the shortfall when it falls short', () => {
    expect(offerMinSpendShortfall(5000, 'PER_GUEST', 500, at)).toEqual({ min: 5000, offered: 3000, shortfall: 2000 });
    expect(offerMinSpendShortfall(5000, 'PER_HOUR', '2499.99', at)).toEqual({ min: 5000, offered: 4999.98, shortfall: 0.02 });
  });

  it('is null once the offer reaches it, for no minimum, or a free ask', () => {
    expect(offerMinSpendShortfall(5000, 'PER_GUEST', 834, at)).toBeNull();
    expect(offerMinSpendShortfall(5000, 'FLAT', 5000, at)).toBeNull();
    expect(offerMinSpendShortfall(0, 'FLAT', 1, at)).toBeNull();
    expect(offerMinSpendShortfall(null, 'FLAT', 1, at)).toBeNull();
    expect(offerMinSpendShortfall(5000, 'FREE', 0, at)).toBeNull();
  });
});

describe('venueMinSpendText / minSpendShortfallText', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) => `${key}:${JSON.stringify(opts?.vars ?? {})}`;
  const money = (rupees: number) => `₹${rupees}`;

  it("reads the venue's minimum spend, and nothing for a venue with none", () => {
    expect(venueMinSpendText(5000, t, money)).toBe('availability.offers.minSpend.amount:{"amount":"₹5000"}');
    expect(venueMinSpendText(0, t, money)).toBeNull();
    expect(venueMinSpendText(undefined, t, money)).toBeNull();
  });

  it('says why an offer is refused, in money', () => {
    expect(minSpendShortfallText({ min: 5000, offered: 3000, shortfall: 2000 }, t, money)).toBe(
      'availability.offers.minSpend.offerBelow:{"min":"₹5000","offered":"₹3000","shortfall":"₹2000"}'
    );
  });
});

const source = (over: Partial<VenueOfferSource> = {}): VenueOfferSource => ({
  start: '2026-11-07T07:30:00.000Z',
  end: '2026-11-07T09:30:00.000Z',
  pax: 20,
  pets: false,
  spaceLabel: 'Lawn',
  model: 'PER_GUEST',
  rate: '300',
  ...over,
});

describe('pricing options', () => {
  it('lists the three options in picker order, each with a name, an amount label and how it pays', () => {
    expect(VENUE_OFFER_MODELS).toEqual(['PER_GUEST', 'PER_HOUR', 'FLAT']);
    expect(Object.keys(VENUE_OFFER_MODEL_KEY)).toEqual(['PER_GUEST', 'PER_HOUR', 'FLAT']);
    for (const model of VENUE_OFFER_MODELS) {
      expect(VENUE_OFFER_MODEL_KEY[model].label).toMatch(/^mweb\.createPod\.offer\.model\./);
      expect(VENUE_OFFER_MODEL_KEY[model].rate).toMatch(/^mweb\.createPod\.offer\.rate\./);
      expect(VENUE_OFFER_MODEL_KEY[model].help).toMatch(/^mweb\.createPod\.offer\.help\./);
    }
    expect(VENUE_OFFER_MODEL_KEY.PER_GUEST.help).toBe('mweb.createPod.offer.help.perGuest');
  });

  it('accepts only the three options, whatever enum a client passes', () => {
    for (const model of VENUE_OFFER_MODELS) expect(isVenueOfferModel(model)).toBe(true);
    // The retired per-slot option is no longer an offer's pricing.
    expect(isVenueOfferModel('PER_SLOT')).toBe(false);
    expect(isVenueOfferModel('PER_PAX')).toBe(false);
    expect(isVenueOfferModel('')).toBe(false);
    expect(isVenueOfferModel(null)).toBe(false);
    expect(isVenueOfferModel(undefined)).toBe(false);
  });

  it('names a known option and nothing for an unknown one', () => {
    expect(venueOfferModelKey('FLAT')).toBe('mweb.createPod.offer.model.flat');
    expect(venueOfferModelKey('PER_SLOT')).toBe('');
    expect(venueOfferModelKey('PER_PAX')).toBe('');
    expect(venueOfferModelKey(null)).toBe('');
  });
});

describe('hostOfferModelsFor', () => {
  it('offers Free only to a venue open to free bookings for initiatives, after the priced options', () => {
    expect(hostOfferModelsFor(true)).toEqual(['PER_GUEST', 'PER_HOUR', 'FLAT', 'FREE']);
  });

  it('keeps every other venue — switch off, or an older server that does not say — on the priced options', () => {
    for (const closed of [false, null, undefined]) {
      expect(hostOfferModelsFor(closed)).toEqual(['PER_GUEST', 'PER_HOUR', 'FLAT']);
      expect(hostOfferModelsFor(closed)).not.toContain('FREE');
    }
  });
});

describe('free venue option', () => {
  it("lists free after the priced options for the host's opening offer, and only there", () => {
    expect(HOST_OFFER_MODELS).toEqual(['PER_GUEST', 'PER_HOUR', 'FLAT', 'FREE']);
    expect(FREE_VENUE_OFFER_MODEL).toBe('FREE');
    // Counters and the venue's business guide stay priced.
    expect(VENUE_OFFER_MODELS).not.toContain('FREE');
    expect(isVenueOfferModel('FREE')).toBe(false);
  });

  it('accepts free and the priced options as an opening offer, nothing else', () => {
    for (const model of HOST_OFFER_MODELS) expect(isHostOfferModel(model)).toBe(true);
    expect(isHostOfferModel('PER_SLOT')).toBe(false);
    expect(isHostOfferModel(null)).toBe(false);
    expect(isFreeVenueOfferModel('FREE')).toBe(true);
    expect(isFreeVenueOfferModel('FLAT')).toBe(false);
    expect(isFreeVenueOfferModel(undefined)).toBe(false);
  });

  it('names free and explains it, and explains every priced option', () => {
    expect(venueOfferModelKey('FREE')).toBe(FREE_VENUE_OFFER_KEY.label);
    expect(venueOfferHelpKey('FREE')).toBe('mweb.createPod.offer.help.free');
    expect(venueOfferHelpKey('PER_HOUR')).toBe('mweb.createPod.offer.help.perHour');
    expect(venueOfferHelpKey('PER_SLOT')).toBe('');
    expect(venueOfferHelpKey(null)).toBe('');
  });
});

describe('venueOfferStatusKey', () => {
  it('names each offer status and nothing for an unknown or missing one', () => {
    expect(venueOfferStatusKey('SENT')).toBe('mweb.venueOffer.status.sent');
    expect(venueOfferStatusKey('COUNTERED')).toBe('mweb.venueOffer.status.countered');
    expect(venueOfferStatusKey('ACCEPTED')).toBe('mweb.venueOffer.status.accepted');
    expect(venueOfferStatusKey('DECLINED')).toBe('mweb.venueOffer.status.declined');
    expect(venueOfferStatusKey('EXPIRED')).toBe('');
    expect(venueOfferStatusKey(null)).toBe('');
    expect(venueOfferStatusKey(undefined)).toBe('');
  });
});

describe('venueOfferTermsText', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) => `${key}:${opts?.vars?.amount ?? ''}`;
  const money = (rupees: number) => `₹${rupees}`;

  it("writes each side's terms with the option's unit", () => {
    expect(venueOfferTermsText('PER_GUEST', 300, t, money)).toBe('mweb.venueOffer.terms.perGuest:₹300');
    expect(venueOfferTermsText('PER_HOUR', 800, t, money)).toBe('mweb.venueOffer.terms.perHour:₹800');
    expect(venueOfferTermsText('FLAT', 5000, t, money)).toBe('mweb.venueOffer.terms.flat:₹5000');
  });

  it('falls back to the bare amount for an option this client does not know', () => {
    // A free venue names no money at all.
    expect(venueOfferTermsText('FREE', 0, t, money)).toBe('mweb.venueOffer.terms.free:');
    expect(venueOfferTermsText('PER_SLOT', 300, t, money)).toBe('₹300');
    expect(venueOfferTermsText('PER_PAX', 300, t, money)).toBe('₹300');
    expect(venueOfferTermsText(null, 300, t, money)).toBe('₹300');
  });
});

describe('hostMayAnswerCounter', () => {
  it("is true only while the venue countered and it is the host's move", () => {
    expect(hostMayAnswerCounter({ status: 'COUNTERED', awaiting: 'HOST' })).toBe(true);
    expect(hostMayAnswerCounter({ status: 'COUNTERED', awaiting: 'VENUE' })).toBe(false);
    expect(hostMayAnswerCounter({ status: 'SENT', awaiting: 'VENUE' })).toBe(false);
    expect(hostMayAnswerCounter({ status: 'ACCEPTED', awaiting: null })).toBe(false);
    expect(hostMayAnswerCounter(null)).toBe(false);
    expect(hostMayAnswerCounter(undefined)).toBe(false);
  });
});

describe('hostOfferActions', () => {
  it("answers the venue's counter only while it waits on the host", () => {
    expect(hostOfferActions({ status: 'COUNTERED', awaiting: 'HOST' })).toEqual({ accept: true, reject: true, counter: true, sendNew: false });
    expect(hostOfferActions({ status: 'SENT', awaiting: 'VENUE' })).toEqual({ accept: false, reject: false, counter: false, sendNew: false });
    expect(hostOfferActions({ status: 'ACCEPTED', awaiting: null })).toEqual({ accept: false, reject: false, counter: false, sendNew: false });
  });

  it('sends a new offer once the last one was declined, and nothing without an offer', () => {
    expect(hostOfferActions({ status: 'DECLINED', awaiting: null })).toEqual({ accept: false, reject: false, counter: false, sendNew: true });
    expect(hostOfferActions(null)).toEqual({ accept: false, reject: false, counter: false, sendNew: false });
  });

  it("stops the host countering back once their share of counters is used, but still lets them accept or reject", () => {
    const waiting = { status: 'COUNTERED', awaiting: 'HOST', counters_per_side: 2 };
    expect(hostOfferActions({ ...waiting, host_counters_used: 2, venue_counters_used: 1 })).toEqual({
      accept: true,
      reject: true,
      counter: false,
      sendNew: false,
    });
    expect(hostOfferActions({ ...waiting, host_counters_used: 1, venue_counters_used: 2 })).toMatchObject({ counter: true });
  });
});

describe('offerCountersLeft / mayCounter', () => {
  const usage = { counters_per_side: 3, host_counters_used: 1, venue_counters_used: 3 };

  it("counts each side's counters left of its own share", () => {
    expect(offerCountersLeft(usage, 'HOST')).toBe(2);
    expect(offerCountersLeft(usage, 'VENUE')).toBe(0);
  });

  it('reads a side that has not countered yet as having its whole share', () => {
    expect(offerCountersLeft({ counters_per_side: 3 }, 'HOST')).toBe(3);
    expect(offerCountersLeft({ counters_per_side: 3, venue_counters_used: null }, 'VENUE')).toBe(3);
  });

  it('never goes below zero, and a share of zero leaves none', () => {
    expect(offerCountersLeft({ counters_per_side: 2, host_counters_used: 5 }, 'HOST')).toBe(0);
    expect(offerCountersLeft({ counters_per_side: 0 }, 'VENUE')).toBe(0);
  });

  it('is null when the server names no limit (older servers)', () => {
    expect(offerCountersLeft({}, 'HOST')).toBeNull();
    expect(offerCountersLeft({ counters_per_side: null, host_counters_used: 4 }, 'HOST')).toBeNull();
  });

  it('lets a side counter while it has one left, and always when no limit is known', () => {
    expect(mayCounter(usage, 'HOST')).toBe(true);
    expect(mayCounter(usage, 'VENUE')).toBe(false);
    expect(mayCounter({ counters_per_side: 0 }, 'HOST')).toBe(false);
    expect(mayCounter({}, 'VENUE')).toBe(true);
  });
});

describe('venueOfferFloor / offerBelowFloor', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) => `${key}:${opts?.vars?.amount ?? ''}`;
  const money = (rupees: number) => `₹${rupees}`;
  const rows = [
    { model: 'PER_GUEST', amount: 200 },
    { model: 'PER_HOUR', amount: 0 },
  ];

  it("is the venue's amount on the basis the host offers on, written as it reads", () => {
    expect(venueOfferFloor(rows, 'PER_GUEST', t, money)).toEqual({
      min: 200,
      text: 'availability.offers.minBusiness.perGuestAmount:₹200',
    });
  });

  it('holds nothing back on a basis the venue named no amount for, a free ask or no basis yet', () => {
    expect(venueOfferFloor(rows, 'PER_HOUR', t, money)).toBeNull();
    expect(venueOfferFloor(rows, 'FLAT', t, money)).toBeNull();
    expect(venueOfferFloor(rows, 'FREE', t, money)).toBeNull();
    expect(venueOfferFloor(rows, '', t, money)).toBeNull();
    expect(venueOfferFloor(null, 'PER_GUEST', t, money)).toBeNull();
  });

  it('refuses a rate below the floor and accepts one at or above it', () => {
    const floor = venueOfferFloor(rows, 'PER_GUEST', t, money);
    expect(offerBelowFloor(floor, '199')).toBe(true);
    expect(offerBelowFloor(floor, '')).toBe(true);
    expect(offerBelowFloor(floor, 200)).toBe(false);
    expect(offerBelowFloor(floor, '250')).toBe(false);
    expect(offerBelowFloor(null, '1')).toBe(false);
  });
});

describe('venueMinBusinessLines', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) => `${key}:${opts?.vars?.amount ?? ''}`;
  const money = (rupees: number) => `₹${rupees}`;

  it('names each basis a venue hopes for business on, with its amount line', () => {
    expect(Object.keys(VENUE_MIN_BUSINESS_KEY)).toEqual(['PER_GUEST', 'PER_HOUR', 'FLAT']);
    expect(VENUE_MIN_BUSINESS_KEY.FLAT).toEqual({
      label: 'availability.offers.minBusiness.perBooking',
      amount: 'availability.offers.minBusiness.perBookingAmount',
    });
  });

  it("writes every amount with the surface's money, in the pickers' order whatever order the venue saved them", () => {
    const rows = [
      { model: 'FLAT', amount: 5000 },
      { model: 'PER_GUEST', amount: 200 },
      { model: 'PER_HOUR', amount: 400 },
    ];
    expect(venueMinBusinessLines(rows, t, money)).toEqual([
      'availability.offers.minBusiness.perGuestAmount:₹200',
      'availability.offers.minBusiness.perHourAmount:₹400',
      'availability.offers.minBusiness.perBookingAmount:₹5000',
    ]);
  });

  it('skips a basis this client does not know and an amount that is not above zero', () => {
    const rows = [
      { model: 'PER_SLOT', amount: 900 },
      { model: 'PER_GUEST', amount: 0 },
      { model: 'PER_HOUR', amount: -50 },
      { model: 'FLAT', amount: 3000 },
    ];
    expect(venueMinBusinessLines(rows, t, money)).toEqual(['availability.offers.minBusiness.perBookingAmount:₹3000']);
  });

  it('writes nothing when the venue named no amounts', () => {
    expect(venueMinBusinessLines([], t, money)).toEqual([]);
    expect(venueMinBusinessLines(null, t, money)).toEqual([]);
    expect(venueMinBusinessLines(undefined, t, money)).toEqual([]);
  });
});

describe('venueMinimumLines', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) => `${key}:${opts?.vars?.amount ?? ''}`;
  const money = (rupees: number) => `₹${rupees}`;

  it('lists the amounts per basis first, then the minimum spend', () => {
    const rows = [
      { model: 'FLAT', amount: 5000 },
      { model: 'PER_GUEST', amount: 200 },
    ];
    expect(venueMinimumLines(rows, 8000, t, money)).toEqual([
      'availability.offers.minBusiness.perGuestAmount:₹200',
      'availability.offers.minBusiness.perBookingAmount:₹5000',
      'availability.offers.minSpend.amount:₹8000',
    ]);
  });

  it('leaves the minimum spend out when the venue named none', () => {
    expect(venueMinimumLines([{ model: 'PER_HOUR', amount: 400 }], 0, t, money)).toEqual([
      'availability.offers.minBusiness.perHourAmount:₹400',
    ]);
    expect(venueMinimumLines(null, null, t, money)).toEqual([]);
  });

  it('shows the minimum spend alone when the venue named no amounts per basis', () => {
    expect(venueMinimumLines(undefined, 2500, t, money)).toEqual(['availability.offers.minSpend.amount:₹2500']);
  });
});

describe('offerGuestsText', () => {
  const t = (key: string, opts?: { vars?: Record<string, string | number> }) => `${key}${JSON.stringify(opts?.vars ?? {})}`;

  it('reads a range while the venue is paid for fewer than the guests, else the guests alone', () => {
    expect(offerGuestsText(t, 8, 20)).toBe('availability.offers.guestRange{"min":8,"max":20}');
    expect(offerGuestsText(t, 0, 20)).toBe('availability.offers.guests{"n":20}');
    expect(offerGuestsText(t, 20, 20)).toBe('availability.offers.guests{"n":20}');
  });
});

describe('offerGuestFloor', () => {
  it("is the venue's minimum, never more than the space holds", () => {
    expect(offerGuestFloor(8, 40)).toBe(8);
    // A space smaller than the venue's minimum: the server asks for the space's capacity.
    expect(offerGuestFloor(8, 6)).toBe(6);
    // No capacity known: the minimum stands.
    expect(offerGuestFloor(8, null)).toBe(8);
    expect(offerGuestFloor(8.7, 0)).toBe(8);
  });

  it('is 0 when the venue names no minimum', () => {
    expect(offerGuestFloor(null, 40)).toBe(0);
    expect(offerGuestFloor(undefined, undefined)).toBe(0);
    expect(offerGuestFloor(-3, 10)).toBe(0);
  });
});

describe('offeringsFromText / offeringsToText', () => {
  it('reads one point per line, trimmed, without a typed bullet or blank lines', () => {
    expect(offeringsFromText('- Projector\n\n  • Snacks for 20  \n* Parking\nTable 4')).toEqual([
      'Projector',
      'Snacks for 20',
      'Parking',
      'Table 4',
    ]);
  });

  it('keeps a dash inside a point and reads nothing from an empty box', () => {
    expect(offeringsFromText('Wi-Fi - fast')).toEqual(['Wi-Fi - fast']);
    expect(offeringsFromText('')).toEqual([]);
    expect(offeringsFromText(' \n - \n')).toEqual([]);
    expect(offeringsFromText(null)).toEqual([]);
    expect(offeringsFromText(undefined)).toEqual([]);
  });

  it('writes points back one per line, so a form starts from terms already sent', () => {
    expect(offeringsToText(['Projector', 'Snacks'])).toBe('Projector\nSnacks');
    expect(offeringsFromText(offeringsToText(['Projector', 'Snacks']))).toEqual(['Projector', 'Snacks']);
    expect(offeringsToText([])).toBe('');
    expect(offeringsToText(null)).toBe('');
    expect(offeringsToText(undefined)).toBe('');
  });

  it("mirrors the server's bounds", () => {
    expect(VENUE_OFFER_ASK_LIMITS).toEqual({ offerings: 20, offeringLength: 120, note: 1000 });
  });
});

describe('offerRateOf', () => {
  it('reads a typed or numeric amount as rupees to two decimals', () => {
    expect(offerRateOf('300')).toBe(300);
    expect(offerRateOf(' 1499.999 ')).toBe(1500);
    expect(offerRateOf(250.556)).toBe(250.56);
  });

  it('is 0 for nothing, zero, a negative or a non-number', () => {
    expect(offerRateOf('')).toBe(0);
    expect(offerRateOf(null)).toBe(0);
    expect(offerRateOf(undefined)).toBe(0);
    expect(offerRateOf('0')).toBe(0);
    expect(offerRateOf(-10)).toBe(0);
    expect(offerRateOf('abc')).toBe(0);
    expect(offerRateOf(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('venueOfferInput', () => {
  it('sends the window, the guests, the option and the amount, with a named space as picked', () => {
    expect(venueOfferInput(source({ pets: true }))).toEqual({
      start_at: '2026-11-07T07:30:00.000Z',
      end_at: '2026-11-07T09:30:00.000Z',
      space_label: 'Lawn',
      pax: 20,
      pets: true,
      model: 'PER_GUEST',
      rate: 300,
    });
  });

  it('sends the whole venue as an empty space and whole, never negative, guests', () => {
    const offer = venueOfferInput(source({ spaceLabel: WHOLE_VENUE_SPACE, pax: 12.7, model: 'FLAT', rate: 5000 }));
    expect(offer).toMatchObject({ space_label: '', pax: 12, model: 'FLAT', rate: 5000 });
    expect(venueOfferInput(source({ pax: -3 }))?.pax).toBe(0);
    expect(venueOfferInput(source({ pax: Number.NaN }))?.pax).toBe(0);
  });

  it('carries the points and the note only when the form has them', () => {
    expect(venueOfferInput(source({ offerings: '- Projector\nSnacks', note: '  Quiet corner please ' }))).toMatchObject({
      offerings: ['Projector', 'Snacks'],
      note: 'Quiet corner please',
    });
    expect(venueOfferInput(source({ offerings: null, note: null }))).toMatchObject({ offerings: [], note: '' });
    const bare = venueOfferInput(source());
    expect(bare).not.toHaveProperty('offerings');
    expect(bare).not.toHaveProperty('note');
  });

  it('is null until the window, an option and an amount are all there', () => {
    expect(venueOfferInput(source({ start: null }))).toBeNull();
    expect(venueOfferInput(source({ end: null }))).toBeNull();
    expect(venueOfferInput(source({ model: null }))).toBeNull();
    expect(venueOfferInput(source({ model: 'PER_PAX' }))).toBeNull();
    expect(venueOfferInput(source({ rate: '' }))).toBeNull();
    expect(venueOfferInput(source({ rate: 0 }))).toBeNull();
  });

  it('asks no amount of a free venue, whatever the rate box still holds', () => {
    expect(venueOfferInput(source({ model: 'FREE', rate: '' }))).toEqual({
      start_at: '2026-11-07T07:30:00.000Z',
      end_at: '2026-11-07T09:30:00.000Z',
      space_label: 'Lawn',
      pax: 20,
      pets: false,
      model: 'FREE',
      rate: 0,
    });
    expect(venueOfferInput(source({ model: 'FREE', rate: '500' }))?.rate).toBe(0);
  });

  it("carries a free venue's justification once it is complete and accepted", () => {
    const justified = venueOfferInput(
      source({ model: 'FREE', freeJustification: { reason: 'OTHER', details: ' NGO  tie-up ', accepted: true } })
    );
    expect(justified?.free_justification).toEqual({ reason: 'OTHER', details: 'NGO tie-up', accepted: true });
    const unaccepted = venueOfferInput(source({ model: 'FREE', freeJustification: { reason: 'PROMOTIONAL', accepted: false } }));
    expect(unaccepted).not.toHaveProperty('free_justification');
  });

  it('never sends a justification with a priced offer', () => {
    const priced = venueOfferInput(source({ freeJustification: { reason: 'CAMPAIGN', accepted: true } }));
    expect(priced).not.toHaveProperty('free_justification');
  });
});

describe('venueOfferPrefillValues', () => {
  const declined = {
    model: 'PER_GUEST',
    rate: 500,
    offerings: ['Projector', 'Snacks'],
    note: 'Quiet corner',
    start_at: '2026-11-07T07:30:00.000Z',
    end_at: '2026-11-07T09:30:00.000Z',
    space_label: 'Lawn',
    pets: true,
  };

  it('starts a new offer from the declined terms, as the resubmit forms hold them', () => {
    expect(venueOfferPrefillValues(declined)).toEqual({
      offer_start: '2026-11-07T07:30:00.000Z',
      offer_end: '2026-11-07T09:30:00.000Z',
      space_label: 'Lawn',
      pets: true,
      venue_offer_model: 'PER_GUEST',
      venue_offer_rate: '500',
      offerings: 'Projector\nSnacks',
      note: 'Quiet corner',
    });
  });

  it('leaves an option this client does not know, and no amount, to be picked again', () => {
    expect(venueOfferPrefillValues({ ...declined, model: 'PER_DAY', rate: 0 })).toMatchObject({ venue_offer_model: '', venue_offer_rate: '' });
  });

  it('starts again from a declined free venue, with no amount to fill', () => {
    expect(venueOfferPrefillValues({ ...declined, model: 'FREE', rate: 0 })).toMatchObject({ venue_offer_model: 'FREE', venue_offer_rate: '' });
    expect(venueOfferPrefillValues({ ...declined, model: 'FREE', rate: 0 }, { podFree: true })).toMatchObject({ venue_offer_model: 'FREE' });
  });

  it('leaves a paid pod no free venue to carry over, but keeps its priced option', () => {
    expect(venueOfferPrefillValues({ ...declined, model: 'FREE', rate: 0 }, { podFree: false })).toMatchObject({
      venue_offer_model: '',
      venue_offer_rate: '',
      offerings: 'Projector\nSnacks',
    });
    expect(venueOfferPrefillValues(declined, { podFree: false })).toMatchObject({ venue_offer_model: 'PER_GUEST', venue_offer_rate: '500' });
  });
});

describe('venueOfferPriceInput', () => {
  it('keeps everything that moves the price and drops the points and the note', () => {
    const full = venueOfferInput(source({ offerings: 'Projector', note: 'Hi' }));
    if (!full) throw new Error('expected an offer input');
    expect(venueOfferPriceInput(full)).toEqual({
      start_at: '2026-11-07T07:30:00.000Z',
      end_at: '2026-11-07T09:30:00.000Z',
      space_label: 'Lawn',
      pax: 20,
      pets: false,
      model: 'PER_GUEST',
      rate: 300,
    });
  });
});

describe('offerQuoteRange', () => {
  const most = { venue_payout: 10000, total: 11800, platform_fee: 1000 };
  const fewest = { venue_payout: 3000, total: 3540, platform_fee: 300 };

  it('reads the fewest guests first and says when the ends differ', () => {
    expect(offerQuoteRange(most, fewest)).toEqual({ venueMin: 3000, venueMax: 10000, totalMin: 3540, totalMax: 11800, ranged: true });
  });

  it('is one amount when there is no low-end quote, or both ends agree', () => {
    expect(offerQuoteRange(most, null)).toEqual({ venueMin: 10000, venueMax: 10000, totalMin: 11800, totalMax: 11800, ranged: false });
    expect(offerQuoteRange(most)).toMatchObject({ ranged: false });
    expect(offerQuoteRange(most, { ...most })).toMatchObject({ ranged: false });
  });

  it('is a range when only the totals differ', () => {
    expect(offerQuoteRange(most, { ...most, total: 11000 }).ranged).toBe(true);
  });
});

describe('moneyRangeText', () => {
  const money = (rupees: number) => `₹${rupees}`;

  it('writes one amount when both ends agree, else both with a dash', () => {
    expect(moneyRangeText(5000, 5000, money)).toBe('₹5000');
    expect(moneyRangeText(3000, 10000, money)).toBe('₹3000 – ₹10000');
  });
});

describe('offerEarningsArgs', () => {
  const most = { venue_payout: 10000, total: 11800, platform_fee: 1000 };
  const fewest = { venue_payout: 3000, total: 3540, platform_fee: 300 };

  it("sends the venue's money and the commission on top at the spots, and the same at the venue's minimum", () => {
    expect(offerEarningsArgs(most, fewest, 6, 20)).toEqual({
      venue_amount: 10000,
      venue_commission_on_top: 1000,
      min_spots: 6,
      venue_amount_at_min: 3000,
      venue_commission_on_top_at_min: 300,
    });
  });

  it('sends no minimum without a low-end quote, without a minimum, or when the minimum is the spots', () => {
    const atSpots = { venue_amount: 10000, venue_commission_on_top: 1000 };
    expect(offerEarningsArgs(most, null, 6, 20)).toEqual(atSpots);
    expect(offerEarningsArgs(most, undefined, 6, 20)).toEqual(atSpots);
    expect(offerEarningsArgs(most, fewest, 0, 20)).toEqual(atSpots);
    expect(offerEarningsArgs(most, fewest, Number.NaN, 20)).toEqual(atSpots);
    expect(offerEarningsArgs(most, fewest, 20, 20)).toEqual(atSpots);
    expect(offerEarningsArgs(most, fewest, 25, 20)).toEqual(atSpots);
  });

  it("adds how the offer pays the venue and for how long, so the verdict holds it to the venue's minimum business", () => {
    const booking = { model: 'PER_HOUR', start_at: '2027-01-04T18:00:00+05:30', end_at: '2027-01-04T20:30:00+05:30' };
    expect(offerEarningsArgs(most, fewest, 6, 20, booking)).toEqual({
      venue_amount: 10000,
      venue_commission_on_top: 1000,
      venue_offer_model: 'PER_HOUR',
      venue_hours: 2.5,
      min_spots: 6,
      venue_amount_at_min: 3000,
      venue_commission_on_top_at_min: 300,
    });
    expect(offerEarningsArgs(most, null, 6, 20, null)).toEqual({ venue_amount: 10000, venue_commission_on_top: 1000 });
  });
});

describe('offerBookingArgs', () => {
  const evening = { start_at: '2027-01-04T18:00:00Z', end_at: '2027-01-04T19:20:00Z' };

  it("rounds the window's hours to two places, the way the server's create guard does", () => {
    // 80 minutes is 1.333… hours; the guard multiplies a per-hour minimum by 1.33.
    expect(offerBookingArgs({ model: 'PER_GUEST', ...evening })).toEqual({ venue_offer_model: 'PER_GUEST', venue_hours: 1.33 });
  });

  it('names a free ask too — the server gives it no minimum business', () => {
    expect(offerBookingArgs({ model: 'FREE', ...evening })).toEqual({ venue_offer_model: 'FREE', venue_hours: 1.33 });
  });

  it('sends 0 hours for a missing or reversed window', () => {
    expect(offerBookingArgs({ model: 'FLAT', start_at: null, end_at: evening.end_at })).toEqual({ venue_offer_model: 'FLAT', venue_hours: 0 });
    expect(offerBookingArgs({ model: 'FLAT', start_at: evening.start_at, end_at: undefined })).toEqual({ venue_offer_model: 'FLAT', venue_hours: 0 });
    expect(offerBookingArgs({ model: 'FLAT', start_at: evening.end_at, end_at: evening.start_at })).toEqual({ venue_offer_model: 'FLAT', venue_hours: 0 });
    expect(offerBookingArgs({ model: 'FLAT', start_at: 'not a date', end_at: evening.end_at })).toEqual({ venue_offer_model: 'FLAT', venue_hours: 0 });
  });

  it('sends nothing without a booking or for an option this build does not know — an unknown enum would fail the query', () => {
    expect(offerBookingArgs(null)).toEqual({});
    expect(offerBookingArgs(undefined)).toEqual({});
    expect(offerBookingArgs({ model: 'PER_NIGHT', ...evening })).toEqual({});
    expect(offerBookingArgs({ model: null, ...evening })).toEqual({});
  });
});

describe('isOfferChangedError', () => {
  it("is true only for the server's OFFER_CHANGED reason", () => {
    expect(isOfferChangedError('OFFER_CHANGED')).toBe(true);
    expect(isOfferChangedError('BELOW_VENUE_MINIMUM')).toBe(false);
    expect(isOfferChangedError(null)).toBe(false);
    expect(isOfferChangedError(undefined)).toBe(false);
  });
});

describe('offerPickerRules', () => {
  it('uses the 30-minute grid with no length limits and the venue buffer and notice', () => {
    const rules = offerPickerRules({ buffer_minutes: 15, min_notice_minutes: 120 });
    expect(rules).toEqual({
      model: null,
      booking_increment_minutes: 0,
      min_hours: 0,
      max_hours: 0,
      buffer_minutes: 15,
      min_notice_minutes: 120,
    });
    expect(bookingStepMinutes(rules)).toBe(30);
    expect(bookingMinMinutes(rules)).toBe(30);
  });

  it('keeps no buffer or notice until the calendar says otherwise', () => {
    expect(offerPickerRules(null)).toMatchObject({ buffer_minutes: 0, min_notice_minutes: 0 });
    expect(offerPickerRules({ buffer_minutes: null })).toMatchObject({ buffer_minutes: 0, min_notice_minutes: 0 });
  });
});

describe('offerCalendarPicks', () => {
  const TZ = 'Asia/Kolkata';
  const EARLY = Date.parse('2026-11-01T00:00:00.000Z');
  /** Open 09:00–13:00 IST on the 5th; a holiday on the 6th. */
  const calendar = {
    buffer_minutes: 0,
    min_notice_minutes: 0,
    days: [
      { date: '2026-11-05', open: '2026-11-05T03:30:00.000Z', close: '2026-11-05T07:30:00.000Z', busy: [], slots: [] },
      { date: '2026-11-06', closed_reason: 'HOLIDAY', busy: [], slots: [] },
    ],
  };

  it('offers every half-hour start the venue is open for, then labels the day it closed', () => {
    const { tiles } = offerCalendarPicks(calendar, TZ, EARLY);
    const starts = tiles.filter((tile) => !tile.disabled);
    expect(starts).toHaveLength(8);
    expect(starts[0]).toMatchObject({ start_at: '2026-11-05T03:30:00.000Z', end_at: null, price: null });
    expect(tiles.filter((tile) => tile.disabled)).toEqual([
      expect.objectContaining({ closed_reason: 'HOLIDAY', start_at: '2026-11-05T18:30:00.000Z' }),
    ]);
  });

  it('gives a start its ends up to closing, and none without a start or outside the loaded days', () => {
    const { endsFor } = offerCalendarPicks(calendar, TZ, EARLY);
    expect(endsFor('2026-11-05T06:30:00.000Z')).toEqual(['2026-11-05T07:00:00.000Z', '2026-11-05T07:30:00.000Z']);
    expect(endsFor(null)).toEqual([]);
    expect(endsFor('2026-12-01T06:30:00.000Z')).toEqual([]);
  });

  it('offers nothing until the calendar is loaded', () => {
    const picks = offerCalendarPicks(null, TZ, EARLY);
    expect(picks.tiles).toEqual([]);
    expect(picks.endsFor('2026-11-05T06:30:00.000Z')).toEqual([]);
  });
});

describe('offer documents', () => {
  it('carries each host-side operation, asking for the full price breakdown at both ends of the guests', () => {
    // The lead host's own pricing switches price the preview; older callers omit it.
    expect(VENUE_OFFER_QUOTE_SDL).toContain('$host_user_id: ID,');
    // With the ticket price and minimum paid guests, the preview also carries the host's own payout.
    expect(VENUE_OFFER_QUOTE_SDL).toContain(
      'venueOfferQuote(venue_id: $venue_id, offer: $offer, host_user_id: $host_user_id, pod_terms: $pod_terms)'
    );
    expect(VENUE_OFFER_QUOTE_SDL).toContain('payout {');
    expect(VENUE_OFFER_QUOTE_SDL).toContain('platform_fee');
    expect(VENUE_OFFER_QUOTE_SDL).toContain('quote_min {');
    // Each quote says whether its GST and Duncit's fee sit inside the quoted price.
    for (const field of ['quoted_price', 'gst_inclusive', 'commission_inclusive']) {
      expect(VENUE_OFFER_QUOTE_SDL).toContain(field);
      expect(POD_VENUE_OFFER_SDL).toContain(field);
    }
    expect(VENUE_OFFER_CALENDAR_SDL).toContain('venueOfferCalendar(');
    expect(POD_VENUE_OFFER_SDL).toContain('podVenueOffer(pod_id: $pod_id)');
    expect(POD_VENUE_OFFER_SDL).toContain('counter {');
    for (const field of ['min_guests', 'offerings', 'note', 'expires_at', 'quote_min {']) {
      expect(POD_VENUE_OFFER_SDL).toContain(field);
    }
    // The host's page must know a booking is free (no counters) and why.
    for (const field of ['counters_per_side', 'host_counters_used', 'free_pod', 'free_justification {']) {
      expect(POD_VENUE_OFFER_SDL).toContain(field);
    }
    // The pod's own terms and, once agreed, the reader's agreement with its PDF.
    for (const field of ['ticket_price', 'min_paid_guests', 'agreement {', 'payout_min', 'payout_max', 'pdf_url']) {
      expect(POD_VENUE_OFFER_SDL).toContain(field);
    }
  });

  it('answers with the round the host read, so a move made meanwhile is refused instead of overwritten', () => {
    expect(ACCEPT_VENUE_COUNTER_OFFER_SDL).toContain('acceptVenueCounterOffer(pod_id: $pod_id, round: $round, pod_terms: $pod_terms)');
    expect(REJECT_VENUE_COUNTER_OFFER_SDL).toContain('rejectVenueCounterOffer(pod_id: $pod_id, reason: $reason, round: $round)');
    expect(COUNTER_VENUE_OFFER_AS_HOST_SDL).toContain(
      'counterVenueOfferAsHost(pod_id: $pod_id, terms: $terms, note: $note, round: $round, pod_terms: $pod_terms)'
    );
    expect(HOST_COUNTER_QUOTE_SDL).toContain('hostCounterQuote(pod_id: $pod_id, terms: $terms, pod_terms: $pod_terms)');
    expect(HOST_COUNTER_QUOTE_SDL).toContain('quote_min {');
    expect(HOST_COUNTER_QUOTE_SDL).toContain('payout {');
    // Accepting is checked first: whether it is possible with these terms, and what it pays.
    expect(HOST_ACCEPT_QUOTE_SDL).toContain('hostAcceptQuote(pod_id: $pod_id, pod_terms: $pod_terms)');
    expect(HOST_ACCEPT_QUOTE_SDL).toContain('reason');
    expect(HOST_ACCEPT_QUOTE_SDL).toContain('paid_guests');
  });
});

describe('openingOfferMinSpendShortfall', () => {
  const venue = { offer_min_spend: 5000, offer_min_guests: 8, capacity: 40, capacity_items: [{ label: 'Terrace', capacity: 6 }] };
  const offer = {
    model: 'PER_GUEST',
    rate: '500',
    spots: 20,
    spaceLabel: 'Terrace',
    start: '2027-01-04T18:00:00+05:30',
    end: '2027-01-04T20:00:00+05:30',
  };

  it("weighs a per-guest offer at the venue's minimum guests, capped by the picked space", () => {
    // The terrace holds 6, so the fewest guests are 6: ₹500 × 6 = ₹3,000.
    expect(openingOfferMinSpendShortfall(venue, offer)).toEqual({ min: 5000, offered: 3000, shortfall: 2000 });
    // The whole venue holds 40: the venue's own 8 guests count — ₹4,000.
    expect(openingOfferMinSpendShortfall({ ...venue, capacity_items: [] }, { ...offer, spaceLabel: 'Whole venue' })).toEqual({
      min: 5000,
      offered: 4000,
      shortfall: 1000,
    });
  });

  it('weighs an hourly offer over the picked window, and is null once it reaches the minimum', () => {
    expect(openingOfferMinSpendShortfall(venue, { ...offer, model: 'PER_HOUR', rate: 2000 })).toEqual({ min: 5000, offered: 4000, shortfall: 1000 });
    expect(openingOfferMinSpendShortfall(venue, { ...offer, model: 'PER_HOUR', rate: 2500 })).toBeNull();
    expect(openingOfferMinSpendShortfall(venue, { ...offer, model: 'FLAT', rate: 5000 })).toBeNull();
  });

  it('holds nothing back before a venue is picked, for a venue with no minimum, or a free ask', () => {
    expect(openingOfferMinSpendShortfall(null, offer)).toBeNull();
    expect(openingOfferMinSpendShortfall({ ...venue, offer_min_spend: 0 }, offer)).toBeNull();
    expect(openingOfferMinSpendShortfall(venue, { ...offer, model: 'FREE', rate: 0 })).toBeNull();
  });
});
