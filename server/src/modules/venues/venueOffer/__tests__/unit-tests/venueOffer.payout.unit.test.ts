/**
 * The rules of the host's own terms in a venue booking, without the database:
 * how many paid guests a pod sells (the host's seat never counts), the fewest
 * it runs with, the host's minimum as sent, the ₹0 floor at that minimum, and
 * the ticket and minimum a host may change while the venue chat is open.
 */
import { GraphQLError } from 'graphql';
import {
  assertHostEarnsAtMinimum,
  cleanMinPaidGuests,
  defaultMinPaidGuests,
  effectiveMinPaidGuests,
  maxPaidGuests,
  payoutInputsOf,
  type BookingPayout,
} from '../../venueOffer.payout';
import { payoutView, podTermsAfter, type TermsPod } from '../../venueOffer.hostTerms';
import type { VenueOfferProposal } from '../../venueOffer.types';

const payout = (hostMin: number): BookingPayout => ({
  host: { min: { paid_guests: 8, amount: hostMin }, max: { paid_guests: 11, amount: 2136 } },
  venue: { min: { paid_guests: 8, amount: 2250 }, max: { paid_guests: 11, amount: 3000 } },
});

const reasonOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as GraphQLError).extensions;
  }
  return null;
};

describe('paid guests', () => {
  it('a pod sells every spot but the host’s own', () => {
    expect(maxPaidGuests(12)).toBe(11);
    expect(maxPaidGuests(1)).toBe(0);
    expect(maxPaidGuests(0)).toBe(0);
    expect(maxPaidGuests(Number.NaN)).toBe(0);
    expect(maxPaidGuests(7.9)).toBe(6);
  });

  it('the fewest it runs with is the host’s own number, held to what it sells', () => {
    expect(effectiveMinPaidGuests(8, 6, 12)).toBe(8);
    expect(effectiveMinPaidGuests(20, 6, 12)).toBe(11);
  });

  it('without the host’s number: the venue’s minimum less the host’s seat, never below one', () => {
    expect(effectiveMinPaidGuests(null, 6, 12)).toBe(5);
    expect(effectiveMinPaidGuests(undefined, 1, 12)).toBe(1);
    expect(effectiveMinPaidGuests(0, 0, 12)).toBe(1);
    expect(effectiveMinPaidGuests(null, 30, 12)).toBe(11);
    // A one-spot pod still needs one guest.
    expect(effectiveMinPaidGuests(null, 6, 1)).toBe(1);
  });

  it('the minimum stored when the host names none: the venue’s own less the host’s seat, the same number its least payout is worked out at', () => {
    expect(defaultMinPaidGuests(6, 12)).toBe(5);
    expect(defaultMinPaidGuests(6, 12)).toBe(effectiveMinPaidGuests(null, 6, 12));
    // A venue paid for whoever comes still needs one paying guest; one asking more than the pod sells is held to what it sells.
    expect(defaultMinPaidGuests(0, 12)).toBe(1);
    expect(defaultMinPaidGuests(30, 12)).toBe(11);
  });

  it('no minimum at all for a pod that sells no paid seat', () => {
    expect(defaultMinPaidGuests(6, 1)).toBeNull();
    expect(defaultMinPaidGuests(6, 0)).toBeNull();
  });
});

describe('the host’s minimum as sent', () => {
  it('left out by builds from before the field', () => {
    expect(cleanMinPaidGuests(undefined, 12)).toBeNull();
    expect(cleanMinPaidGuests(null, 12)).toBeNull();
  });

  it('a whole number from one up to the paid guests the pod sells', () => {
    expect(cleanMinPaidGuests(1, 12)).toBe(1);
    expect(cleanMinPaidGuests('11', 12)).toBe(11);
  });

  it('refuses zero, a fraction, more than it sells or not a number, saying the range', () => {
    for (const raw of [0, 2.5, 12, 'abc', -1]) {
      expect(() => cleanMinPaidGuests(raw, 12)).toThrow('Pick between 1 and 11 paid guests for the pod to go ahead');
    }
    expect(reasonOf(() => cleanMinPaidGuests(0, 12))).toMatchObject({ code: 'BAD_USER_INPUT', reason: 'MIN_PAID_GUESTS_RANGE', max: 11 });
    // A pod with no paid seat still names a range a person can read.
    expect(() => cleanMinPaidGuests(1, 1)).toThrow('Pick between 1 and 1 paid guests');
  });
});

describe('the ₹0 floor at the minimum', () => {
  it('passes a host who takes something home at the minimum', () => {
    expect(() => assertHostEarnsAtMinimum(payout(1), 499)).not.toThrow();
  });

  it('refuses a host who would take home nothing or lose money, saying how much', () => {
    expect(() => assertHostEarnsAtMinimum(payout(0), 499)).toThrow('At 8 paid guests you would take home ₹0.');
    expect(reasonOf(() => assertHostEarnsAtMinimum(payout(-120), 499))).toMatchObject({
      reason: 'HOST_PAYOUT_NOT_POSITIVE',
      field: 'min_paid_guests',
      paid_guests: 8,
      payout_min: -120,
    });
  });

  it('a free pod sells no tickets and is never held to it', () => {
    expect(() => assertHostEarnsAtMinimum(payout(-500), 0)).not.toThrow();
  });
});

describe('the payout’s inputs', () => {
  const terms = { model: 'PER_GUEST', rate: 250, min_guests: 0, charges: undefined, quote: { total: 3000 } } as unknown as VenueOfferProposal;
  const slot = { venue_id: 'v1', start_at: new Date('2027-03-10T12:30:00Z'), end_at: new Date('2027-03-10T14:30:00Z') };

  it('prices for the lead host, the venue and window, and the spots the pod sells', () => {
    const inputs = payoutInputsOf({ pod_hosts_id: ['h1', 'h2'], no_of_spots: 12.6 } as never, { ...slot, offer: { pets: true } }, terms);
    expect(inputs.terms).toMatchObject({ model: 'PER_GUEST', rate: 250, min_guests: 0, charges: null });
    expect(inputs.booking).toMatchObject({ hostUserId: 'h1', venueId: 'v1', pets: true, spots: 12, window: { start: slot.start_at, end: slot.end_at } });
  });

  it('a pod with no host or spots prices for nobody and no seats', () => {
    const inputs = payoutInputsOf({} as never, slot, terms);
    expect(inputs.booking).toMatchObject({ hostUserId: null, pets: false, spots: 0 });
  });
});

describe('the ticket and minimum a host may change beside a move', () => {
  const pod = (over: Partial<TermsPod> = {}): TermsPod => ({ _id: 'p', pod_type: 'PAID', pod_amount: 499, min_paid_guests: 8, no_of_spots: 12, ...over });

  it('nothing sent: the stored terms, nothing to write', () => {
    expect(podTermsAfter(pod(), null)).toEqual({ ticket: 499, minPaid: 8, set: {} });
    expect(podTermsAfter(pod({ pod_amount: null, min_paid_guests: undefined }), { ticket_price: null, min_paid_guests: null })).toEqual({
      ticket: 0,
      minPaid: null,
      set: {},
    });
  });

  it('writes only what changed', () => {
    expect(podTermsAfter(pod(), { ticket_price: 599, min_paid_guests: 6 })).toEqual({ ticket: 599, minPaid: 6, set: { pod_amount: 599, min_paid_guests: 6 } });
    expect(podTermsAfter(pod(), { ticket_price: 499, min_paid_guests: 8 })).toEqual({ ticket: 499, minPaid: 8, set: {} });
  });

  it('refuses a ticket on a free pod, and a ticket outside 1 to the cap', () => {
    expect(reasonOf(() => podTermsAfter(pod({ pod_type: 'FREE', pod_amount: 0 }), { ticket_price: 100 }))).toMatchObject({
      code: 'BAD_USER_INPUT',
      field: 'ticket_price',
    });
    for (const ticket of [0, 99.5, 10_000_000]) {
      expect(reasonOf(() => podTermsAfter(pod(), { ticket_price: ticket }))).toMatchObject({ code: 'BAD_USER_INPUT', field: 'ticket_price' });
    }
  });

  it('refuses a minimum the pod cannot sell', () => {
    expect(reasonOf(() => podTermsAfter(pod(), { min_paid_guests: 12 }))).toMatchObject({ reason: 'MIN_PAID_GUESTS_RANGE', max: 11 });
    expect(reasonOf(() => podTermsAfter(pod({ no_of_spots: null }), { min_paid_guests: 1 }))).toMatchObject({ reason: 'MIN_PAID_GUESTS_RANGE', max: 0 });
  });

  it('each side reads only its own payout', () => {
    expect(payoutView(payout(916), 'HOST')).toEqual({ side: 'HOST', min: { paid_guests: 8, amount: 916 }, max: { paid_guests: 11, amount: 2136 } });
    expect(payoutView(payout(916), 'VENUE')).toEqual({ side: 'VENUE', min: { paid_guests: 8, amount: 2250 }, max: { paid_guests: 11, amount: 3000 } });
  });
});
