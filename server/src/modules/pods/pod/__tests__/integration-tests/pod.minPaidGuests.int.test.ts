/**
 * The minimum-paid-guests rule at the booking cutoff, against the database:
 * an agreed venue booking whose cutoff has passed is decided once — enough
 * paid guests (the host's seat never counts) and the pod goes ahead, too few
 * and it is cancelled with a 100% refund and the venue's slot is released.
 * A cancel that fails hands the decision back for the next tick.
 */
import { Types } from 'mongoose';
import { PodModel } from '../../pod.model';
import { podService } from '../../pod.service';
import {
  cutoffOutcome,
  decideAtCutoff,
  runMinPaidGuestsSweep,
  shortfallReason,
  startMinPaidGuestsScheduler,
  type CutoffPod,
} from '../../pod.minPaidGuests';
import { venueSlotService } from '@modules/venues/venueSlot/venueSlot.service';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import * as email from '@services/email/email.service';
import * as clusterJob from '@utils/clusterJob';
import { logs } from '@observability/log';
import {
  eventually,
  placeOffer,
  seedWorld,
  stubOfferMessages,
  type OfferMessages,
} from '@modules/venues/venueOffer/__tests__/integration-tests/offerWorld.fixture';

const HOUR_MS = 3_600_000;

let messages: OfferMessages;
let logError: jest.SpyInstance;

beforeEach(() => {
  messages = stubOfferMessages();
  jest.spyOn(email, 'sendEmail').mockResolvedValue({ status: 'SENT' } as never);
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

/** An agreed booking needing `minPaid` paid guests, with `paid` guests in and its cutoff an hour ago. */
async function pastCutoff(minPaid: number, paid: number) {
  const w = await seedWorld();
  await PodModel.updateOne({ _id: w.podId }, { $set: { min_paid_guests: minPaid } });
  const sent = (email.sendEmail as unknown as jest.Mock).mock.calls.length;
  const slotId = await placeOffer(messages, w);
  await venueSlotService.approveRequest(w.ownerId, slotId, 1);
  // The agreement's copies go out off the accept's path: let them land first.
  await eventually(() => expect(email.sendEmail).toHaveBeenCalledTimes(sent + 2));
  const guests = Array.from({ length: paid }, () => new Types.ObjectId());
  await PodModel.updateOne(
    { _id: w.podId },
    {
      $set: {
        // The host's own seat is in the list and never counts as paid.
        pod_attendees: [new Types.ObjectId(w.hostId), ...guests],
        'venue_agreement.booking_cutoff_at': new Date(Date.now() - HOUR_MS),
      },
    }
  );
  return { w, slotId };
}

const outcomeOf = async (podId: string) =>
  (await PodModel.collection.findOne({ _id: new Types.ObjectId(podId) }))?.venue_agreement?.outcome ?? null;

describe('the rule itself', () => {
  it('counts paid guests only, never the host, against the minimum', () => {
    const pod = (attendees: string[], extra = 0): CutoffPod => ({
      _id: 'p',
      pod_hosts_id: ['host'],
      pod_attendees: attendees,
      extra_seats: extra,
      min_paid_guests: 2,
    });
    expect(cutoffOutcome(pod(['host', 'a']))).toBe('CANCELLED');
    expect(cutoffOutcome(pod(['host', 'a', 'b']))).toBe('CONFIRMED');
    // A guest's extra seats are paid seats too.
    expect(cutoffOutcome(pod(['host', 'a'], 1))).toBe('CONFIRMED');
    expect(cutoffOutcome({ _id: 'p' })).toBe('CONFIRMED');
  });

  it('names the shortfall in the refund reason', () => {
    expect(shortfallReason(8)).toBe('Cancelled automatically — fewer than 8 paid guests by the booking cutoff');
  });

  it('a pod with no minimum or no agreement is never decided', async () => {
    await expect(decideAtCutoff({ _id: new Types.ObjectId(), min_paid_guests: 0 })).resolves.toBeNull();
    await expect(decideAtCutoff({ _id: new Types.ObjectId() })).resolves.toBeNull();
    await expect(decideAtCutoff({ _id: new Types.ObjectId(), min_paid_guests: 3, venue_agreement: null })).resolves.toBeNull();
  });
});

describe('the sweep at the cutoff', () => {
  it('enough paid guests: the pod goes ahead and both sides are told', async () => {
    const { w, slotId } = await pastCutoff(3, 3);

    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);

    expect(await outcomeOf(w.podId)).toBe('CONFIRMED');
    expect(await PodModel.findById(w.podId).lean()).toMatchObject({ is_active: true });
    expect(await VenueSlotModel.findById(slotId).lean()).toMatchObject({ status: 'BOOKED' });
    expect(messages.inApp).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Pod confirmed', body: 'Rooftop Jam reached 3 paid guests — it is going ahead.', target_user_ids: [w.hostId] })
    );
    expect(messages.inApp).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pod confirmed', target_user_ids: [w.ownerId] }));
    // Decided once: the next tick finds nothing left to do.
    await expect(runMinPaidGuestsSweep()).resolves.toBe(0);
  });

  it('too few paid guests: the pod is cancelled with a 100% refund, the slot is freed and the venue told', async () => {
    const { w, slotId } = await pastCutoff(8, 2);
    const cancel = jest.spyOn(podService, 'systemCancelPod');

    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);

    expect(cancel).toHaveBeenCalledWith(w.podId, shortfallReason(8), 100);
    expect(await outcomeOf(w.podId)).toBe('CANCELLED');
    expect(await PodModel.findById(w.podId).lean()).toBeNull();
    expect(await VenueSlotModel.findOne({ _id: slotId, status: 'BOOKED', booked_by_pod_id: w.podId }).lean()).toBeNull();
    expect(messages.inApp).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Pod cancelled',
        body: 'Rooftop Jam did not reach 8 paid guests by the cutoff. It is cancelled, every guest gets a full refund and the slot is free again.',
        target_user_ids: [w.ownerId],
      })
    );
  });

  it('a cancel that fails hands the decision back and is logged; the sweep goes on to the next pod', async () => {
    const failing = await pastCutoff(8, 0);
    const fine = await pastCutoff(1, 1);
    // The failing pod's cutoff is the older one, so it is decided first.
    await PodModel.updateOne({ _id: failing.w.podId }, { $set: { 'venue_agreement.booking_cutoff_at': new Date(Date.now() - 2 * HOUR_MS) } });
    jest.spyOn(podService, 'systemCancelPod').mockRejectedValueOnce(new Error('refund gateway down'));

    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);

    expect(await outcomeOf(failing.w.podId)).toBeNull();
    expect(await outcomeOf(fine.w.podId)).toBe('CONFIRMED');
    expect(logError).toHaveBeenCalledWith('pod-min-paid-guests', 'decideAtCutoff', expect.objectContaining({ pod_id: failing.w.podId }));
  });

  it('leaves alone a pod whose cutoff is still ahead, and one already decided', async () => {
    const { w } = await pastCutoff(3, 0);
    await PodModel.updateOne({ _id: w.podId }, { $set: { 'venue_agreement.booking_cutoff_at': new Date(Date.now() + HOUR_MS) } });
    await expect(runMinPaidGuestsSweep()).resolves.toBe(0);

    const pod = await PodModel.findById(w.podId).lean();
    await PodModel.updateOne({ _id: w.podId }, { $set: { 'venue_agreement.outcome': 'CONFIRMED' } });
    // A second process that read the pod before the first decided it: the claim fails, nothing is done twice.
    await expect(decideAtCutoff(pod as CutoffPod)).resolves.toBeNull();
    expect(messages.inApp).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Pod confirmed' }));
  });

  it('a pod another process decided between the read and the claim is not counted', async () => {
    const { w } = await pastCutoff(1, 1);
    jest.spyOn(PodModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);
    await expect(runMinPaidGuestsSweep()).resolves.toBe(0);
    expect(await outcomeOf(w.podId)).toBeNull();
    expect(messages.inApp).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Pod confirmed' }));
  });

  it('a pod with no title is called "Your pod"; one with no hosts tells only the venue', async () => {
    const { w } = await pastCutoff(1, 1);
    const pod = { ...(await PodModel.findById(w.podId).lean()), pod_title: null, pod_hosts_id: null } as CutoffPod;
    pod.pod_attendees = [new Types.ObjectId()];

    await expect(decideAtCutoff(pod)).resolves.toBe('CONFIRMED');

    expect(messages.inApp).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Pod confirmed', body: 'Your pod reached 1 paid guests — it is going ahead.', target_user_ids: [w.ownerId] })
    );
  });
});

describe('the scheduler', () => {
  it('runs the sweep every ten minutes, first two minutes after boot', async () => {
    const start = jest.spyOn(clusterJob, 'startClusterJob').mockReturnValue(() => undefined);
    const stop = startMinPaidGuestsScheduler();
    expect(typeof stop).toBe('function');
    const job = start.mock.calls[0][0];
    expect(job).toMatchObject({ component: 'pod-min-paid-guests', operation: 'sweep', firstDelayMs: 120_000, intervalMs: 600_000 });
    await expect(job.run()).resolves.toBeUndefined();
  });
});
