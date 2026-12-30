import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { PodModel } from '@modules/pods/pod/pod.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { RentalBookingModel } from '../../rentalBooking.model';
import { runRentalPayoutSweep } from '../../rentalPayout.service';

/** The rent a venue earned, handed to Finance on a database that really has transactions. */
useReplicaSet();

const HOUR = 3600_000;

async function makePod(venueId: Types.ObjectId, endedHoursAgo: number) {
  const { insertedId } = await PodModel.collection.insertOne({
    pod_id: String(new Types.ObjectId()),
    pod_title: 'Board games night',
    venue_id: venueId,
    pod_date_time: new Date(Date.now() - (endedHoursAgo + 2) * HOUR),
    pod_end_date_time: new Date(Date.now() - endedHoursAgo * HOUR),
  } as never);
  return insertedId as unknown as Types.ObjectId;
}
async function makeVenue(over: Record<string, unknown> = {}) {
  const { insertedId } = await VenueModel.collection.insertOne({ venue_name: 'Chai Loft', owner_email: 'owner@x.com', ...over } as never);
  return insertedId as unknown as Types.ObjectId;
}
const makeBooking = (podId: Types.ObjectId, venueId: Types.ObjectId, over: Record<string, unknown> = {}) =>
  RentalBookingModel.create({
    payment_doc_id: new Types.ObjectId(),
    payment_ref: 'PAY-R',
    pod_id: podId,
    venue_id: venueId,
    user_id: new Types.ObjectId(),
    item_id: new Types.ObjectId(),
    name: 'UNO Cards',
    unit: 'SLOT',
    rate: 100,
    units: 1,
    quantity: 1,
    rent_amount: 100,
    deposit_amount: 0,
    status: 'RETURNED',
    venue_amount: 90,
    ...over,
  });
const stampsOf = async (podId: Types.ObjectId) =>
  (await RentalBookingModel.find({ pod_id: podId }).sort({ venue_amount: 1 }).lean()).map((b) => b.release_id ?? null);

afterEach(() => jest.restoreAllMocks());

describe('runRentalPayoutSweep', () => {
  it('leaves the bookings unpaid when the payout cannot be raised, so the next sweep pays them', async () => {
    const venue = await makeVenue();
    const pod = await makePod(venue, 1);
    await makeBooking(pod, venue);
    await makeBooking(pod, venue, { venue_amount: 45.5 });
    // What a crash right here would leave behind: bookings stamped with a payout nobody raised are never paid.
    let savedWhenItFailed: (string | null)[] = [];
    jest.spyOn(PaymentReleaseModel, 'create').mockImplementationOnce((async () => {
      savedWhenItFailed = await stampsOf(pod);
      throw new Error('db down');
    }) as never);

    expect(await runRentalPayoutSweep()).toBe(0);
    expect(savedWhenItFailed).toEqual([null, null]);
    expect(await stampsOf(pod)).toEqual([null, null]);

    expect(await runRentalPayoutSweep()).toBe(1);
    const [release, ...others] = await PaymentReleaseModel.find({ pod_id: pod }).lean();
    expect(others).toEqual([]);
    expect(release).toMatchObject({ kind: 'VENUE_RENTAL', status: 'PENDING', amount_requested: 135.5, beneficiary_name: 'Chai Loft' });
    expect(release.notes).toContain('2 bookings');
    expect(await stampsOf(pod)).toEqual([release.release_id, release.release_id]);
    expect(await runRentalPayoutSweep()).toBe(0);
  });

  it('pays each booking once when two sweeps run together', async () => {
    const venue = await makeVenue({ venue_name: '', owner_name: 'Owner' });
    const pod = await makePod(venue, 1);
    await makeBooking(pod, venue);

    const raised = await Promise.all([runRentalPayoutSweep(), runRentalPayoutSweep()]);

    expect(raised.reduce((sum, n) => sum + n, 0)).toBe(1);
    expect(await PaymentReleaseModel.find({ pod_id: pod }).lean()).toEqual([
      expect.objectContaining({ amount_requested: 90, beneficiary_name: 'Owner', notes: expect.stringContaining('1 booking ') }),
    ]);
  });

  it('names a venue without a name plainly, and says what older bookings handed back in cash', async () => {
    const venue = await makeVenue({ venue_name: '' });
    const pod = await makePod(venue, 1);
    await makeBooking(pod, venue, { venue_amount: 290, deposit_amount: 200, deposit_at_venue: 200, deposit_policy: null, refund_due: 0 });

    expect(await runRentalPayoutSweep()).toBe(1);
    const release = await PaymentReleaseModel.findOne({ pod_id: pod }).lean().orFail();
    expect(release.beneficiary_name).toBe('Venue');
    expect(release.notes).toContain('200 handed back to guests at the venue');
  });

  it('waits for the pod to end and for the venue to have an owner email', async () => {
    const venue = await makeVenue();
    const running = await makePod(venue, -1);
    await makeBooking(running, venue);
    const noEmail = await makeVenue({ owner_email: '' });
    const ended = await makePod(noEmail, 1);
    await makeBooking(ended, noEmail);

    expect(await runRentalPayoutSweep()).toBe(0);
    expect([...(await stampsOf(running)), ...(await stampsOf(ended))]).toEqual([null, null]);
  });
});
