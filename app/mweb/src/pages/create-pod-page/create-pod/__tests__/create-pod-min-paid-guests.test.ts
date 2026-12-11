/**
 * Create Pod's minimum paid guests: asked beside a paid pod's priced offer
 * only, required (1 to the spots less the host's own seat) except at the
 * host's own venue, sent with the pod only when typed, and the pod terms the
 * host's payout is priced with.
 */
import { describe, expect, it } from 'vitest';
import { CREATE_POD_MONEY_STEP } from '@duncit/utils';

import { createPodSchema, makeCreatePodSchema, stepForField } from '../create-pod.form';
import { asksMinPaidGuests, minPaidGuestsInput, payoutPodTermsOf } from '../create-pod.min-paid-guests';
import { buildCreatePodInput } from '../create-pod.payload';
import { blankCreatePodForm, type CreatePodFormValues } from '../create-pod.types';

/** A paid pod for 20 that sends its venue a per-guest offer. */
const OFFER: CreatePodFormValues = {
  ...blankCreatePodForm,
  pod_mode: 'PHYSICAL',
  venue_id: 'venue-1',
  pod_type: 'PAID',
  pod_amount: 500,
  no_of_spots: 20,
  venue_offer_model: 'PER_GUEST',
  venue_offer_rate: '300',
};

const minIssue = (values: CreatePodFormValues, schema = createPodSchema) =>
  schema.safeParse(values).error?.issues.find((issue) => issue.path[0] === 'min_paid_guests')?.message;

/** The schema as the hook builds it when the picked venue is the host's own. */
const ownVenueSchema = makeCreatePodSchema(undefined, undefined, undefined, null, undefined, (values) => values.venue_id === 'venue-1');

describe('asksMinPaidGuests', () => {
  it('asks a paid pod sending a priced offer', () => {
    expect(asksMinPaidGuests(OFFER)).toBe(true);
  });

  it.each([
    ['a free pod', { pod_type: 'FREE' }],
    ['a free venue', { venue_offer_model: 'FREE' }],
    ['a virtual pod', { pod_mode: 'VIRTUAL' as const }],
    ['a held slot', { venue_slot_id: 'slot-1' }],
    ['a Pod Request', { partner_request_id: 'req-1' }],
  ])('does not ask %s', (_name, change) => {
    expect(asksMinPaidGuests({ ...OFFER, ...change })).toBe(false);
  });
});

describe('the schema rule', () => {
  it('lets one up to the spots less the host’s seat through', () => {
    expect(minIssue({ ...OFFER, min_paid_guests: '1' })).toBeUndefined();
    expect(minIssue({ ...OFFER, min_paid_guests: '19' })).toBeUndefined();
  });

  it.each(['', '   '])('requires a minimum beside a priced offer (%j)', (typed) => {
    expect(minIssue({ ...OFFER, min_paid_guests: typed })).toBe('Enter a whole number from 1 to 19');
  });

  it('lets the host’s own venue leave it empty, but still checks a number typed there', () => {
    expect(minIssue(OFFER, ownVenueSchema)).toBeUndefined();
    expect(minIssue({ ...OFFER, min_paid_guests: '20' }, ownVenueSchema)).toBe('Enter a whole number from 1 to 19');
    expect(minIssue({ ...OFFER, venue_id: 'venue-2' }, ownVenueSchema)).toBe('Enter a whole number from 1 to 19');
  });

  it.each(['0', '20', '2.5', 'abc'])('refuses %s with the bounds named', (typed) => {
    expect(minIssue({ ...OFFER, min_paid_guests: typed })).toBe('Enter a whole number from 1 to 19');
  });

  it('refuses any minimum while the pod has no seat that pays', () => {
    expect(minIssue({ ...OFFER, no_of_spots: 1, min_paid_guests: '1' })).toBe('Enter a whole number from 1 to 0');
    expect(minIssue({ ...OFFER, no_of_spots: 1 })).toBeUndefined();
  });

  it('ignores a minimum a free pod still carries', () => {
    expect(minIssue({ ...OFFER, pod_type: 'FREE', pod_amount: 0, min_paid_guests: '99' })).toBeUndefined();
  });

  it('holds the Money step', () => {
    expect(stepForField('min_paid_guests')).toBe(CREATE_POD_MONEY_STEP);
  });
});

describe('what the pod sends', () => {
  it('sends a typed minimum with the pod', () => {
    expect(minPaidGuestsInput({ ...OFFER, min_paid_guests: ' 8 ' })).toEqual({ min_paid_guests: 8 });
    expect(buildCreatePodInput({ ...OFFER, min_paid_guests: '8' }).min_paid_guests).toBe(8);
  });

  it('sends none when nothing is typed or none is asked', () => {
    expect(minPaidGuestsInput(OFFER)).toEqual({});
    expect(buildCreatePodInput(OFFER)).not.toHaveProperty('min_paid_guests');
    expect(buildCreatePodInput({ ...OFFER, pod_type: 'FREE', min_paid_guests: '8' })).not.toHaveProperty('min_paid_guests');
  });
});

describe('payoutPodTermsOf', () => {
  it('prices the payout with the ticket and the minimum typed', () => {
    expect(payoutPodTermsOf({ ...OFFER, min_paid_guests: '8' })).toEqual({ ticket_price: 500, min_paid_guests: 8 });
  });

  it('prices it with the ticket alone when no minimum is typed', () => {
    expect(payoutPodTermsOf(OFFER)).toEqual({ ticket_price: 500 });
  });

  it.each([
    ['no price yet', { pod_amount: null }],
    ['a price past the server’s bound', { pod_amount: 2000 }],
    ['a price with paise', { pod_amount: 99.5 }],
    ['a minimum out of range', { min_paid_guests: '20' }],
    ['a free pod', { pod_type: 'FREE' }],
  ])('asks nothing with %s', (_name, change) => {
    expect(payoutPodTermsOf({ ...OFFER, ...change })).toBeNull();
  });
});
