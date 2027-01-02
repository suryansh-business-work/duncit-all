/**
 * A booking request the venue never answered before the slot began.
 *
 * Reported from Partners > Venue Owner > Slot Requests: requests for dates that
 * had long since passed still sat in the queue saying "Awaiting decision". The
 * pod behind each one was stuck offline with `venue_approval_status: PENDING`,
 * its host never told, and the slot stayed held against a pod that could not
 * possibly run.
 *
 * The deadline is the slot's own start time, and passing it IS the decision.
 */
import { Types } from 'mongoose';

// The decision fan-out is part of what this file asserts on, so it is captured
// rather than left to hit the WhatsApp/email lookups behind it.
const notifyEach = jest.fn().mockResolvedValue([]);
jest.mock('@services/notify/notify.service', () => ({
  notifyEach: (...args: unknown[]) => notifyEach(...args),
}));

const sendEmail = jest.fn().mockResolvedValue({ skipped: false });
jest.mock('@services/email/email.service', () => ({
  ...jest.requireActual('@services/email/email.service'),
  sendEmail: (...args: unknown[]) => sendEmail(...args),
}));

import { venueSlotService } from '../../venueSlot.service';
import { VenueSlotModel } from '../../venueSlot.model';
import {
  SLOT_REQUEST_EXPIRED_REASON,
  runSlotRequestExpirySweep,
} from '../../venueSlot.expiry';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { PodAuditLogModel } from '@modules/pods/podAudit/podAudit.model';
import { NotificationModel } from '@modules/engagement/notification/notification.model';
import { logs } from '@observability/log';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { notifyRequestExpired } from '../../venueSlot.expiredNotice';

const ownerId = new Types.ObjectId().toString();
const hostId = new Types.ObjectId().toString();
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000);

/** Real accounts for both sides — the decision fan-out reads their contact
 * details, and with no documents behind the ids it sends nobody anything. */
async function seedAccounts() {
  await UserModel.create({
    _id: new Types.ObjectId(ownerId),
    auth: { email: 'owner@duncit.com' },
    profile: { first_name: 'Rohit', last_name: 'Nair' },
  });
  await UserModel.create({
    _id: new Types.ObjectId(hostId),
    auth: { email: 'host@duncit.com' },
    profile: { first_name: 'Meera', last_name: 'Nair' },
  });
}

async function seedVenue() {
  const v = await VenueModel.create({
    owner_user_id: ownerId,
    status: 'APPROVED',
    is_active: true,
    venue_name: 'Flow Sports Life',
  });
  return String(v._id);
}

async function seedPod() {
  return PodModel.create({
    pod_id: `pod-${new Types.ObjectId().toString()}`,
    pod_title: 'Community Meetup #4',
    pod_hosts_id: [new Types.ObjectId(hostId)],
    club_id: new Types.ObjectId(),
    pod_description: 'A community meetup',
    pod_date_time: inDays(2),
    pod_type: 'PAID',
    is_active: false,
    venue_approval_status: 'PENDING',
  });
}

/**
 * A request held against a slot that starts `days` from now. Written straight
 * to the collection because `create` refuses a slot in the past — which is the
 * whole point: these rows are old requests that were valid when they were made.
 */
async function seedRequest(days: number) {
  const venueId = await seedVenue();
  const pod = await seedPod();
  const slot = await VenueSlotModel.create({
    venue_id: new Types.ObjectId(venueId),
    owner_user_id: new Types.ObjectId(ownerId),
    start_at: inDays(days),
    end_at: inDays(days + 0.05),
    price: 599,
    status: 'PENDING',
    booked_by_pod_id: pod._id,
  });
  return { venueId, slotId: String(slot._id), podId: String(pod._id) };
}

describe('a slot request nobody answered in time', () => {
  it('declines it, naming the deadline rather than pretending the venue looked', async () => {
    const { slotId, podId } = await seedRequest(-3);

    expect(await runSlotRequestExpirySweep()).toBe(1);

    const slot = await VenueSlotModel.findById(slotId);
    expect(slot?.decision).toBe('DECLINED');
    expect(slot?.decline_reason).toBe(SLOT_REQUEST_EXPIRED_REASON);
    // The slot is usable again, and still says which pod it was about — the
    // decision page has nothing to render without `decided_pod_id`.
    expect(slot?.status).toBe('AVAILABLE');
    expect(slot?.booked_by_pod_id).toBeNull();
    expect(String(slot?.decided_pod_id)).toBe(podId);
  });

  it('takes the pod out of PENDING so the host is not left waiting on it', async () => {
    const { podId } = await seedRequest(-1);

    await runSlotRequestExpirySweep();

    const pod = await PodModel.findById(podId);
    expect(pod?.venue_approval_status).toBe('DECLINED');
    expect(pod?.is_active).toBe(false);
    expect(pod?.venue_slot_id ?? null).toBeNull();
  });

  it('records it against the SYSTEM, not against the venue owner', async () => {
    // The owner did not decline this pod — they never saw it. An audit row
    // blaming them would be a lie told to whoever reads Pod Monitoring later.
    const { podId } = await seedRequest(-2);

    await runSlotRequestExpirySweep();

    const row = await PodAuditLogModel.findOne({ pod_id: new Types.ObjectId(podId) });
    expect(row?.action).toBe('VENUE_DECLINED');
    expect(row?.source).toBe('SYSTEM');
    expect(row?.actor_user_id ?? null).toBeNull();
    expect(row?.note).toBe(SLOT_REQUEST_EXPIRED_REASON);
  });

  it('leaves a request the venue can still answer alone', async () => {
    const { slotId } = await seedRequest(3);

    expect(await runSlotRequestExpirySweep()).toBe(0);

    expect((await VenueSlotModel.findById(slotId))?.status).toBe('PENDING');
  });

  it('declines each request once, however often the sweep runs', async () => {
    await seedRequest(-4);

    expect(await runSlotRequestExpirySweep()).toBe(1);
    expect(await runSlotRequestExpirySweep()).toBe(0);
  });

  it('ignores a slot that has no pod on it at all', async () => {
    // A PENDING slot with no booking is not a request; nothing to decline.
    const venueId = await seedVenue();
    await VenueSlotModel.create({
      venue_id: new Types.ObjectId(venueId),
      owner_user_id: new Types.ObjectId(ownerId),
      start_at: inDays(-2),
      end_at: inDays(-1.95),
      status: 'PENDING',
      booked_by_pod_id: null,
    });

    expect(await runSlotRequestExpirySweep()).toBe(0);
  });

  it('carries on through a request it cannot decline', async () => {
    // One bad row must not strand every request behind it — the pod for this
    // one is gone, which is exactly the shape of a half-deleted record.
    const { podId } = await seedRequest(-5);
    await PodModel.deleteOne({ _id: new Types.ObjectId(podId) });
    await seedRequest(-4);

    expect(await runSlotRequestExpirySweep()).toBe(2);
  });
});

describe('what the venue owner can still see and do', () => {
  it('drops a passed request off the Slot Requests page immediately', async () => {
    // Not "once the sweep next runs" — a row labelled Awaiting decision invites
    // a decision that can no longer be made.
    await seedRequest(-1);
    await seedRequest(4);

    const requests = await venueSlotService.listRequests(ownerId);

    expect(requests).toHaveLength(1);
    expect(new Date(requests[0].start_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('refuses to approve a slot that has already started', async () => {
    // The window between the slot starting and the sweep running is real, and
    // an owner sitting on an old page must not be able to put a pod live for a
    // time that has been and gone.
    const { slotId } = await seedRequest(-1);

    await expect(venueSlotService.approveRequest(ownerId, slotId)).rejects.toThrow(
      /already started/i,
    );

    expect((await VenueSlotModel.findById(slotId))?.status).toBe('PENDING');
  });

  it('still approves one that has not', async () => {
    const { slotId, podId } = await seedRequest(2);

    const approved = await venueSlotService.approveRequest(ownerId, slotId);

    expect(approved.status).toBe('BOOKED');
    expect((await PodModel.findById(podId))?.is_active).toBe(true);
  });

  it('offers no decision for a slot booked outright, which was never a request', async () => {
    const { slotId, podId } = await seedRequest(3);
    // The owner's own pod (or a free pod on a ₹0 slot) books the slot directly.
    await VenueSlotModel.updateOne({ _id: slotId }, { $set: { status: 'BOOKED', decision: 'NONE' } });

    await expect(venueSlotService.decisionDetail(ownerId, slotId)).rejects.toThrow(
      'This slot has no booking request',
    );
    // A pending request on the same kind of slot still reads as one.
    await VenueSlotModel.updateOne({ _id: slotId }, { $set: { status: 'PENDING', booked_by_pod_id: podId } });
    expect((await venueSlotService.decisionDetail(ownerId, slotId)).decision).toBe('NONE');
  });

  it('reads the outcome back on the decision page the request email links to', async () => {
    const { slotId } = await seedRequest(-2);
    await runSlotRequestExpirySweep();

    const detail = await venueSlotService.decisionDetail(ownerId, slotId);

    expect(detail.decision).toBe('DECLINED');
    expect(detail.decline_reason).toBe(SLOT_REQUEST_EXPIRED_REASON);
  });
});

describe('who gets told', () => {
  beforeEach(seedAccounts);

  const eventsSent = () =>
    notifyEach.mock.calls.flatMap(([sends]) => (sends ?? []).map((n: any) => n.event));

  it('tells the host the time ran out, once, in the app and by email — not that the venue said no', async () => {
    sendEmail.mockClear();
    notifyEach.mockClear();
    await seedRequest(-1);

    await runSlotRequestExpirySweep();
    await runSlotRequestExpirySweep();

    const notes = await NotificationModel.find({ target_user_ids: new Types.ObjectId(hostId) }).lean();
    expect(notes).toHaveLength(1);
    expect(notes[0].title).toBe('Time ran out on your slot request');
    expect(notes[0].body).toContain('"Community Meetup #4"');
    expect(notes[0].body).toContain('cancelled automatically because the time to answer ran out');
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'host@duncit.com',
        template: 'host-slot-expired',
        subject: 'Time ran out — Community Meetup #4',
        vars: expect.objectContaining({ name: 'Meera Nair', venue: 'Flow Sports Life' }),
      })
    );
    // No approved WhatsApp template says this, so none is sent.
    expect(eventsSent()).toEqual([]);
  });

  it('logs a failed email and a failed host read without undoing the cancel', async () => {
    const logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    sendEmail.mockRejectedValueOnce(new Error('smtp down'));
    const { podId } = await seedRequest(-1);

    expect(await runSlotRequestExpirySweep()).toBe(1);
    expect((await PodModel.findById(podId))?.venue_approval_status).toBe('DECLINED');
    expect(logError).toHaveBeenCalledWith('venueSlot', 'emailRequestExpired', expect.objectContaining({ msg: 'auto-cancel notice failed' }));

    const find = jest.spyOn(UserModel, 'find').mockImplementationOnce(() => {
      throw new Error('database away');
    });
    sendEmail.mockClear();
    await expect(
      notifyRequestExpired({ pod_title: null, pod_hosts_id: null }, { _id: new Types.ObjectId(), venue_id: new Types.ObjectId(), start_at: new Date() }, '/host/manage')
    ).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith('venueSlot', 'notifyRequestExpired', expect.objectContaining({ msg: 'auto-cancel notice failed' }));
    expect(sendEmail).not.toHaveBeenCalled();
    find.mockRestore();
    logError.mockRestore();
  });

  it('tells every host it can reach when the lead host or the venue is gone, and logs an in-app failure', async () => {
    const logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    sendEmail.mockClear();
    const silent = await UserModel.create({ auth: {}, profile: { first_name: 'No', last_name: 'Mail' } });
    const create = jest.spyOn(notificationService, 'create').mockRejectedValueOnce(new Error('push down'));

    await notifyRequestExpired(
      { pod_title: 'Chess night', pod_hosts_id: [new Types.ObjectId(), new Types.ObjectId(hostId), silent._id] },
      { _id: new Types.ObjectId(), venue_id: new Types.ObjectId(), start_at: inDays(1) },
      '/host/manage'
    );

    // A host with no address is skipped; the deleted venue leaves its name empty.
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'host@duncit.com', vars: expect.objectContaining({ venue: '' }) })
    );
    expect(logError).toHaveBeenCalledWith('venueSlot', 'notifyRequestExpired', expect.objectContaining({ msg: 'auto-cancel notice failed' }));
    create.mockRestore();
    logError.mockRestore();
  });

  it('does NOT tell the venue owner they declined it, because they did not', async () => {
    // Their copy is subjected "You declined a slot". Sending that to somebody
    // who never opened the page is a false account of their own actions, and
    // silence is the honest option until a template says what really happened.
    await seedRequest(-1);

    await runSlotRequestExpirySweep();

    expect(eventsSent()).not.toContain('VENUE_SLOT_REJECTED');
  });

  it('still sends the owner their copy when they DID decline it', async () => {
    const { slotId } = await seedRequest(3);

    await venueSlotService.declineRequest(ownerId, slotId, 'Double booked');

    expect(eventsSent()).toContain('VENUE_SLOT_REJECTED');
  });
});

describe('expireRequest on its own', () => {
  it('refuses a slot that is not a live request', async () => {
    const { slotId } = await seedRequest(-1);
    const slot = (await VenueSlotModel.findById(slotId))!;
    slot.status = 'BOOKED';

    expect(await venueSlotService.expireRequest(slot, SLOT_REQUEST_EXPIRED_REASON)).toBe(false);
  });
});
