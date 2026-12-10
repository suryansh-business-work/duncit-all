/**
 * A booking's minimum business once both sides agreed it: the basis is the one
 * they agreed (the venue's counter when it had the last word), and the venue's
 * minimums are the ones frozen with the agreement — a venue that raises its
 * minimums later never moves a booking it already took.
 */
import { Types } from 'mongoose';
import { bookedPodMinimum, slotBasisOf } from '../../bookingMinimum';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';

describe('the basis a booking pays the venue on', () => {
  it('an agreed per-guest basis wins over everything', () => {
    expect(slotBasisOf({ price_basis: { model: 'PER_GUEST' }, pricing_mode: 'FLAT', offer: { status: 'ACCEPTED', model: 'FLAT' } })).toBe('PER_GUEST');
  });

  it('else the accepted offer: the venue’s counter when it had the last word, else the host’s model', () => {
    expect(slotBasisOf({ pricing_mode: 'FLAT', offer: { status: 'ACCEPTED', model: 'PER_GUEST', counter: { model: 'PER_HOUR' } } })).toBe('PER_HOUR');
    expect(slotBasisOf({ pricing_mode: 'FLAT', offer: { status: 'ACCEPTED', model: 'PER_GUEST', counter: null } })).toBe('PER_GUEST');
    expect(slotBasisOf({ pricing_mode: 'HOURLY', offer: { status: 'ACCEPTED', counter: { model: null } } })).toBe('PER_HOUR');
  });

  it('an offer still being bargained over does not count: the slot’s own pricing mode does', () => {
    expect(slotBasisOf({ pricing_mode: 'PER_PAX', offer: { status: 'SENT', model: 'FLAT' } })).toBe('PER_GUEST');
    expect(slotBasisOf({ pricing_mode: 'HOURLY' })).toBe('PER_HOUR');
  });

  it('no slot, or nothing to go on, is no basis', () => {
    expect(slotBasisOf(null)).toBeNull();
    expect(slotBasisOf({})).toBeNull();
    expect(slotBasisOf({ pricing_mode: 'SOMETHING_NEW' })).toBeNull();
  });
});

describe('the minimum an agreed booking is judged on', () => {
  const start = new Date('2027-03-10T12:30:00Z');
  const end = new Date('2027-03-10T14:30:00Z');

  async function booking(offer: Record<string, unknown>) {
    const venue = await VenueModel.create({
      owner_user_id: new Types.ObjectId(),
      status: 'APPROVED',
      is_active: true,
      venue_name: 'Sky Deck',
      settings: { offers: { min_business: [{ model: 'PER_GUEST', amount: 900 }], min_spend: 0 } },
    });
    const slot = await VenueSlotModel.collection.insertOne({
      venue_id: venue._id,
      owner_user_id: venue.owner_user_id,
      start_at: start,
      end_at: end,
      status: 'BOOKED',
      pricing_mode: 'FLAT',
      offer,
    });
    return { venue_id: venue._id, venue_slot_id: slot.insertedId };
  }

  it('on the minimums frozen with the agreement, never on the venue’s settings changed since', async () => {
    const pod = await booking({ status: 'ACCEPTED', model: 'PER_GUEST', agreed_minimums: { min_business: [{ model: 'PER_GUEST', amount: 400 }], min_spend: 0 } });
    // 10 guests at the agreed ₹400 a guest — not the ₹900 the venue asks today.
    await expect(bookedPodMinimum(pod, 10)).resolves.toBe(4000);
  });

  it('an agreement from before minimums were frozen is judged on the venue’s settings, as before', async () => {
    const pod = await booking({ status: 'ACCEPTED', model: 'PER_GUEST' });
    await expect(bookedPodMinimum(pod, 10)).resolves.toBe(9000);
  });

  it('frozen minimums of an offer not accepted do not apply', async () => {
    const pod = await booking({ status: 'SENT', model: 'PER_GUEST', agreed_minimums: { min_business: [{ model: 'FLAT', amount: 1 }], min_spend: 0 } });
    // Still bargained over: the slot's FLAT mode, and the venue sets no FLAT minimum.
    await expect(bookedPodMinimum(pod, 10)).resolves.toBe(0);
  });
});
