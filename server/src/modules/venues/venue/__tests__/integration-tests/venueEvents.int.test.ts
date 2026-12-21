/**
 * Events Conducted / Upcoming / Ongoing of a venue — the one roll-up every
 * client reads. The regression case is The Nook Cafe (VEN-000035): its only pod
 * is the hidden "Test Nook Pod", approved and long past its end time.
 */
import { Types } from 'mongoose';
import { venuePodsService } from '../../venuePods.service';
import { venueResolvers } from '../../venue.resolver';
import { VenueModel } from '../../venue.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podService } from '@modules/pods/pod/pod.service';
import { makeContext } from '@test/harness';

const HOUR = 3_600_000;
const ownerId = new Types.ObjectId();
const adminId = String(new Types.ObjectId());
const at = (hours: number) => new Date(Date.now() + hours * HOUR);

const makeVenue = (name: string, owner = ownerId) =>
  VenueModel.create({ owner_user_id: owner, venue_name: name } as never);

const makePod = (venueId: unknown, over: Record<string, unknown> = {}) =>
  PodModel.create({
    pod_id: `ve-${new Types.ObjectId().toString()}`,
    pod_title: 'Venue event',
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    pod_type: 'PAID',
    pod_amount: 300,
    pod_date_time: at(24),
    pod_end_date_time: at(26),
    no_of_spots: 8,
    is_active: true,
    venue_id: venueId,
    venue_approval_status: 'APPROVED',
    ...over,
  });

const ENDED = { pod_date_time: at(-26), pod_end_date_time: at(-24) };
const RUNNING = { pod_date_time: at(-1), pod_end_date_time: at(1) };

const figures = async (venueId?: unknown, owner = ownerId) => {
  const summary = await venuePodsService.summaryForOwner(String(owner), venueId ? String(venueId) : undefined);
  const { total, events_conducted, upcoming, ongoing, completed, cancelled } = summary;
  return { total, events_conducted, upcoming, ongoing, completed, cancelled };
};
const NONE = { total: 0, events_conducted: 0, upcoming: 0, ongoing: 0, completed: 0, cancelled: 0 };

describe('venue event figures', () => {
  it('The Nook Cafe: a past, approved test pod is never an event conducted, and once marked it is in no figure', async () => {
    const nook = await makeVenue('The Nook Cafe');
    const testPod = await makePod(nook._id, { ...ENDED, pod_title: 'Test Nook Pod', is_hidden: true });
    // Its end time passed but nobody completed it: "past", not conducted.
    expect(await figures(nook._id)).toEqual({ ...NONE, total: 1, completed: 1 });

    await podService.setTestEvent(String(testPod._id), true, adminId);
    expect(await figures(nook._id)).toEqual(NONE);
    // The booking itself is still listed, and labelled.
    const rows = await venuePodsService.listForOwner(String(ownerId), String(nook._id));
    expect(rows).toEqual([expect.objectContaining({ pod_title: 'Test Nook Pod', is_test: true })]);

    // Marked by mistake: the next read counts it again, nothing is cached.
    await podService.setTestEvent(String(testPod._id), false, adminId);
    expect(await figures(nook._id)).toEqual({ ...NONE, total: 1, completed: 1 });
  });

  it('answers zeros for a newly onboarded venue and for an owner with no venue', async () => {
    const fresh = await makeVenue('Just Onboarded');
    expect(await figures(fresh._id)).toEqual(NONE);
    expect(await figures(undefined, new Types.ObjectId())).toEqual(NONE);
  });

  it('follows one event through its life, in exactly one bucket at every stage', async () => {
    const venue = await makeVenue('Lifecycle Hall');
    const pod = await makePod(venue._id, { venue_approval_status: 'PENDING' });
    const move = (set: Record<string, unknown>) => PodModel.updateOne({ _id: pod._id }, { $set: set });
    expect(await figures(venue._id)).toEqual(NONE);

    await move({ venue_approval_status: 'APPROVED' });
    expect(await figures(venue._id)).toEqual({ ...NONE, total: 1, upcoming: 1 });

    await move(RUNNING);
    expect(await figures(venue._id)).toEqual({ ...NONE, total: 1, ongoing: 1 });

    await move(ENDED);
    expect(await figures(venue._id)).toEqual({ ...NONE, total: 1, completed: 1 });

    await move({ completed_at: new Date() });
    expect(await figures(venue._id)).toEqual({ ...NONE, total: 1, completed: 1, events_conducted: 1 });

    await PodModel.collection.updateOne({ _id: pod._id }, { $set: { deleted_at: new Date() } });
    expect(await figures(venue._id)).toEqual({ ...NONE, total: 1, cancelled: 1 });
  });

  it('completing an event early ends it: conducted, no longer ongoing', async () => {
    const venue = await makeVenue('Early Finish');
    await makePod(venue._id, { ...RUNNING, completed_at: new Date() });
    expect(await figures(venue._id)).toEqual({ ...NONE, total: 1, completed: 1, events_conducted: 1 });
  });

  it('leaves drafts and unapproved bookings out, and keeps a hidden real event', async () => {
    const venue = await makeVenue('Mixed Hall');
    await makePod(venue._id, { is_active: false }); // a draft
    await makePod(venue._id, { venue_approval_status: 'DECLINED' });
    await makePod(venue._id, { venue_approval_status: 'NONE' });
    await makePod(venue._id, { ...ENDED, completed_at: at(-23), is_hidden: true });
    // Taken off the listings after it was held: it still happened.
    await makePod(venue._id, { ...ENDED, completed_at: at(-23), is_active: false });
    expect(await figures(venue._id)).toEqual({ ...NONE, total: 2, completed: 2, events_conducted: 2 });
  });

  it('keeps venues and owners apart', async () => {
    const mine = await makeVenue('Mine A');
    const alsoMine = await makeVenue('Mine B');
    const rival = new Types.ObjectId();
    const theirs = await makeVenue('Theirs', rival);
    await makePod(mine._id);
    await makePod(alsoMine._id, RUNNING);
    await makePod(theirs._id, { ...ENDED, completed_at: at(-23) });

    expect(await figures(mine._id)).toEqual({ ...NONE, total: 1, upcoming: 1 });
    expect(await figures()).toEqual({ ...NONE, total: 2, upcoming: 1, ongoing: 1 });
    expect(await figures(theirs._id, rival)).toEqual({ ...NONE, total: 1, completed: 1, events_conducted: 1 });
    await expect(figures(theirs._id)).rejects.toThrow('You do not own this venue');
  });

  it('leaves test events out of the venue pod_count, which counts every other live booking', async () => {
    const venue = await makeVenue('Counted Hall');
    await makePod(venue._id);
    await makePod(venue._id, { is_test: true });
    const count = await venueResolvers.Venue.pod_count({ id: String(venue._id) } as never);
    expect(count).toBe(1);
  });

  it('refuses the figures to a signed-out caller', async () => {
    await expect(
      (async () => venueResolvers.Query.venuePodsSummary(null, {}, makeContext(null)))()
    ).rejects.toThrow('Authentication required');
  });
});
