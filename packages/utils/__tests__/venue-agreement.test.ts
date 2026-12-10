import { describe, expect, it } from 'vitest';
import { agreementStateKey, changedPodTerms, minPaidGuestsBounds, payoutRangeText } from '../src';

const rupees = (value: number) => `₹${value.toLocaleString('en-IN')}`;

describe('minPaidGuestsBounds', () => {
  it('lets a host ask from 1 paid guest up to every place but their own', () => {
    expect(minPaidGuestsBounds(12)).toEqual({ min: 1, max: 11 });
    expect(minPaidGuestsBounds(2)).toEqual({ min: 1, max: 1 });
  });

  it('has nothing to ask when only the host fits, or the spots are not a number', () => {
    expect(minPaidGuestsBounds(1)).toEqual({ min: 0, max: 0 });
    expect(minPaidGuestsBounds(0)).toEqual({ min: 0, max: 0 });
    expect(minPaidGuestsBounds(Number.NaN)).toEqual({ min: 0, max: 0 });
  });

  it('counts whole places only', () => {
    expect(minPaidGuestsBounds(8.7)).toEqual({ min: 1, max: 7 });
  });
});

describe('payoutRangeText', () => {
  it('reads the least and the most as a range', () => {
    expect(payoutRangeText(916, 2136, rupees)).toBe('₹916 – ₹2,136');
  });

  it('says one amount when both ends meet', () => {
    expect(payoutRangeText(1500, 1500, rupees)).toBe('₹1,500');
  });
});

describe('changedPodTerms', () => {
  const pod = { ticket_price: 499, min_paid_guests: 8 };

  it('sends nothing when the host changed nothing', () => {
    expect(changedPodTerms(pod, { ticket_price: 499, min_paid_guests: 8 })).toBeNull();
  });

  it('sends only what changed', () => {
    expect(changedPodTerms(pod, { ticket_price: 599, min_paid_guests: 8 })).toEqual({ ticket_price: 599 });
    expect(changedPodTerms(pod, { ticket_price: 499, min_paid_guests: 6 })).toEqual({ min_paid_guests: 6 });
    expect(changedPodTerms(pod, { ticket_price: 599, min_paid_guests: 6 })).toEqual({ ticket_price: 599, min_paid_guests: 6 });
  });

  it('never sends an empty minimum — leaving it empty keeps the pod as it is', () => {
    expect(changedPodTerms(pod, { ticket_price: 499, min_paid_guests: null })).toBeNull();
  });

  it('treats a pod with no stored terms as changed by anything typed', () => {
    expect(changedPodTerms({ ticket_price: null, min_paid_guests: undefined }, { ticket_price: 300, min_paid_guests: 4 })).toEqual({
      ticket_price: 300,
      min_paid_guests: 4,
    });
  });
});

describe('agreementStateKey', () => {
  it('says the pod goes ahead, or was cancelled, once the cutoff decided it', () => {
    expect(agreementStateKey({ outcome: 'CONFIRMED', min_paid_guests: 8 })).toBe('availability.agreement.state.confirmed');
    expect(agreementStateKey({ outcome: 'CANCELLED', min_paid_guests: 8 })).toBe('availability.agreement.state.cancelled');
  });

  it('waits for the cutoff when there is a minimum, and is simply booked without one', () => {
    expect(agreementStateKey({ outcome: null, min_paid_guests: 8 })).toBe('availability.agreement.state.waiting');
    expect(agreementStateKey({ outcome: null, min_paid_guests: null })).toBe('availability.agreement.state.booked');
  });
});
