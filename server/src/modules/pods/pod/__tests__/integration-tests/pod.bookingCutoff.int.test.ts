/**
 * The shown booking cutoff is kept on the current setting: every upcoming
 * booking still waiting for its decision is rewritten, and nothing else is.
 */
import { Types } from 'mongoose';
import { PodModel } from '../../pod.model';
import { resyncBookingCutoffs } from '../../pod.bookingCutoff';

const HOUR_MS = 3_600_000;
const now = new Date();
const start = new Date(now.getTime() + 30 * HOUR_MS);
const agreedAt = new Date(now.getTime() - 7 * 24 * HOUR_MS);

async function pod(overrides: Record<string, unknown> = {}, agreement: Record<string, unknown> = {}) {
  const { insertedId } = await PodModel.collection.insertOne({
    pod_id: new Types.ObjectId().toHexString(),
    pod_date_time: start,
    min_paid_guests: 7,
    deleted_at: null,
    completed_at: null,
    ...overrides,
    venue_agreement: { agreed_at: agreedAt, booking_cutoff_at: new Date(start.getTime() - 24 * HOUR_MS), outcome: null, ...agreement },
  });
  return insertedId;
}

const cutoffOf = async (id: Types.ObjectId) => (await PodModel.collection.findOne({ _id: id }))?.venue_agreement.booking_cutoff_at;

describe('resyncBookingCutoffs', () => {
  it('rewrites an upcoming undecided booking to the current hours, and leaves decided, past and cancelled ones', async () => {
    const live = await pod();
    const decided = await pod({}, { outcome: 'CANCELLED' });
    const started = await pod({ pod_date_time: new Date(now.getTime() - HOUR_MS) });
    const cancelled = await pod({ deleted_at: new Date() });
    const stale = new Date(start.getTime() - 24 * HOUR_MS);

    await expect(resyncBookingCutoffs(4, now)).resolves.toBe(1);

    expect(await cutoffOf(live)).toEqual(new Date(start.getTime() - 4 * HOUR_MS));
    for (const id of [decided, started, cancelled]) expect(await cutoffOf(id)).toEqual(stale);
  });

  it('writes nothing when every copy is already right, or an agreement has no agreed time', async () => {
    await pod({}, { booking_cutoff_at: new Date(start.getTime() - 4 * HOUR_MS) });
    await pod({}, { agreed_at: null });
    const write = jest.spyOn(PodModel, 'bulkWrite');

    await expect(resyncBookingCutoffs(4, now)).resolves.toBe(0);

    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });

  it('defaults to now', async () => {
    const live = await pod();
    await expect(resyncBookingCutoffs(6)).resolves.toBe(1);
    expect(await cutoffOf(live)).toEqual(new Date(start.getTime() - 6 * HOUR_MS));
  });
});
