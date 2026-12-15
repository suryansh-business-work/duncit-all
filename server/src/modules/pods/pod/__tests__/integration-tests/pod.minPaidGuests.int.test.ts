/**
 * The minimum-paid-guests rule at the booking cutoff, against the database:
 * an agreed venue booking whose cutoff — worked out LIVE from Pod Settings,
 * the pod's start and when it was agreed — has passed is decided once: enough
 * paid guests (the host's seat never counts) and the pod goes ahead, too few
 * and it is cancelled with a 100% refund and the venue's slot is released.
 * The cutoff stored on the agreement is only a copy: P0 of 2026-12-15 was a
 * pod cancelled 24 h early because the sweep trusted the copy written under an
 * older setting.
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
import { AppSettingsModel } from '@modules/platform/settings/settings.model';
import { settingsService } from '@modules/platform/settings/settings.service';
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
const MIN_MS = 60_000;

let messages: OfferMessages;
let logError: jest.SpyInstance;
let logInfo: jest.SpyInstance;

beforeEach(() => {
  messages = stubOfferMessages();
  jest.spyOn(email, 'sendEmail').mockResolvedValue({ status: 'SENT' } as never);
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
  logInfo = jest.spyOn(logs.server, 'info').mockImplementation(() => undefined as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

/**
 * An agreed booking needing `minPaid` paid guests with `paid` guests in, that
 * starts `startsInMs` from now and was agreed two weeks ago (so the cutoff is
 * the plain "hours before the start", not the late-booking halfway rule).
 */
async function agreedBooking(minPaid: number, paid: number, startsInMs: number) {
  const w = await seedWorld();
  await PodModel.updateOne({ _id: w.podId }, { $set: { min_paid_guests: minPaid } });
  const sent = (email.sendEmail as unknown as jest.Mock).mock.calls.length;
  const slotId = await placeOffer(messages, w);
  await venueSlotService.approveRequest(w.ownerId, slotId, 1);
  // The agreement's copies go out off the accept's path: let them land first.
  await eventually(() => expect(email.sendEmail).toHaveBeenCalledTimes(sent + 2));
  const guests = Array.from({ length: paid }, () => new Types.ObjectId());
  const start = new Date(Date.now() + startsInMs);
  await PodModel.updateOne(
    { _id: w.podId },
    {
      $set: {
        // The host's own seat is in the list and never counts as paid.
        pod_attendees: [new Types.ObjectId(w.hostId), ...guests],
        pod_date_time: start,
        'venue_agreement.agreed_at': new Date(Date.now() - 14 * 24 * HOUR_MS),
        // The copy as an older 24-hour setting wrote it.
        'venue_agreement.booking_cutoff_at': new Date(start.getTime() - 24 * HOUR_MS),
      },
    }
  );
  return { w, slotId, start };
}

/** Past its cutoff under the default 24 hours: starts in an hour. */
const pastCutoff = (minPaid: number, paid: number) => agreedBooking(minPaid, paid, HOUR_MS);

const agreementOf = async (podId: string) => (await PodModel.collection.findOne({ _id: new Types.ObjectId(podId) }))?.venue_agreement ?? null;
const outcomeOf = async (podId: string) => (await agreementOf(podId))?.outcome ?? null;
const podAsRead = async (podId: string) => (await PodModel.findById(podId).lean()) as unknown as CutoffPod;
const saveCutoffHours = (hours: number) => settingsService.updateAppSettings({ pod_booking_cutoff_hours: hours });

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

  it('a pod with no minimum, no agreement, or no longer in the database is never decided', async () => {
    await expect(decideAtCutoff({ _id: new Types.ObjectId(), min_paid_guests: 0 })).resolves.toBeNull();
    await expect(decideAtCutoff({ _id: new Types.ObjectId() })).resolves.toBeNull();
    await expect(decideAtCutoff({ _id: new Types.ObjectId(), min_paid_guests: 3, venue_agreement: null })).resolves.toBeNull();
    const gone = { _id: new Types.ObjectId(), min_paid_guests: 3, venue_agreement: {} } as CutoffPod;
    await expect(decideAtCutoff(gone)).resolves.toBeNull();
  });
});

describe('the sweep at the cutoff', () => {
  it('enough paid guests: the pod goes ahead, both sides are told and the decision is audited', async () => {
    const { w, slotId, start } = await pastCutoff(3, 3);

    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);

    expect(await outcomeOf(w.podId)).toBe('CONFIRMED');
    expect(await PodModel.findById(w.podId).lean()).toMatchObject({ is_active: true });
    expect(await VenueSlotModel.findById(slotId).lean()).toMatchObject({ status: 'BOOKED' });
    expect(messages.inApp).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Pod confirmed', body: 'Rooftop Jam reached 3 paid guests — it is going ahead.', target_user_ids: [w.hostId] })
    );
    expect(messages.inApp).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pod confirmed', target_user_ids: [w.ownerId] }));
    expect((await agreementOf(w.podId))?.cutoff_decision).toEqual({
      scheduler: 'pod-min-paid-guests',
      policy: 'MIN_PAID_GUESTS_AT_BOOKING_CUTOFF',
      cutoff_hours: 24,
      config_source: 'DEFAULT',
      config_version: null,
      pod_start_at: start,
      deadline_at: new Date(start.getTime() - 24 * HOUR_MS),
      executed_at: expect.any(Date),
      required_paid_guests: 3,
      actual_paid_guests: 3,
      outcome: 'CONFIRMED',
      reason: 'Reached 3 paid guests by the booking cutoff',
    });
    // Decided once: the next tick finds nothing left to do.
    await expect(runMinPaidGuestsSweep()).resolves.toBe(0);
  });

  it('too few paid guests: the pod is cancelled with a 100% refund, the slot is freed, the venue told and the decision logged', async () => {
    await saveCutoffHours(4);
    const { w, slotId, start } = await pastCutoff(8, 2);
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
    const decision = (await agreementOf(w.podId))?.cutoff_decision;
    expect(decision).toMatchObject({
      cutoff_hours: 4,
      config_source: 'APP_SETTINGS',
      config_version: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
      deadline_at: new Date(start.getTime() - 4 * HOUR_MS),
      required_paid_guests: 8,
      actual_paid_guests: 2,
      outcome: 'CANCELLED',
      reason: shortfallReason(8),
    });
    expect((await agreementOf(w.podId))?.booking_cutoff_at).toEqual(decision.deadline_at);
    expect(logInfo).toHaveBeenCalledWith('pod-min-paid-guests', 'decision', expect.objectContaining({ pod_id: w.podId, outcome: 'CANCELLED', cutoff_hours: 4 }));
  });

  it('a cancel that fails hands the decision back and is logged; the sweep goes on to the next pod', async () => {
    const failing = await pastCutoff(8, 0);
    const fine = await pastCutoff(1, 1);
    // The failing pod starts first, so it is decided first.
    await PodModel.updateOne({ _id: failing.w.podId }, { $set: { pod_date_time: new Date(Date.now() + 30 * MIN_MS) } });
    jest.spyOn(podService, 'systemCancelPod').mockRejectedValueOnce(new Error('refund gateway down'));

    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);

    expect(await outcomeOf(failing.w.podId)).toBeNull();
    expect((await agreementOf(failing.w.podId))?.cutoff_decision).toBeNull();
    expect(await outcomeOf(fine.w.podId)).toBe('CONFIRMED');
    expect(logError).toHaveBeenCalledWith('pod-min-paid-guests', 'decideAtCutoff', expect.objectContaining({ pod_id: failing.w.podId }));
  });

  it('leaves alone a pod already decided, one that has started, and one with no agreed time', async () => {
    const { w } = await pastCutoff(3, 0);
    const pod = await podAsRead(w.podId);
    await PodModel.updateOne({ _id: w.podId }, { $set: { 'venue_agreement.outcome': 'CONFIRMED' } });
    // A second process that read the pod before the first decided it: nothing is done twice.
    await expect(decideAtCutoff(pod)).resolves.toBeNull();

    await PodModel.updateOne({ _id: w.podId }, { $set: { 'venue_agreement.outcome': null, pod_date_time: new Date(Date.now() - MIN_MS) } });
    await expect(decideAtCutoff(pod)).resolves.toBeNull();

    await PodModel.updateOne({ _id: w.podId }, { $set: { pod_date_time: new Date(Date.now() + HOUR_MS), 'venue_agreement.agreed_at': null } });
    await expect(decideAtCutoff(pod)).resolves.toBeNull();

    await PodModel.collection.updateOne({ _id: new Types.ObjectId(w.podId) }, { $set: { pod_date_time: null } });
    await expect(decideAtCutoff(pod)).resolves.toBeNull();
    await PodModel.updateOne({ _id: w.podId }, { $set: { pod_date_time: new Date(Date.now() + HOUR_MS), min_paid_guests: null } });
    await expect(decideAtCutoff(pod)).resolves.toBeNull();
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
    const pod = await podAsRead(w.podId);
    await PodModel.collection.updateOne({ _id: new Types.ObjectId(w.podId) }, { $set: { pod_title: null, pod_hosts_id: null } });

    await expect(decideAtCutoff(pod)).resolves.toBe('CONFIRMED');

    expect(messages.inApp).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Pod confirmed', body: 'Your pod reached 1 paid guests — it is going ahead.', target_user_ids: [w.ownerId] })
    );
  });
});

describe('the cutoff follows the current Pod Settings (P0 2026-12-15)', () => {
  it('the incident: a booking agreed under 24 hours, setting now 4, 23 h 56 min before the start — the pod stays live', async () => {
    const { w, start } = await agreedBooking(7, 0, 23 * HOUR_MS + 56 * MIN_MS);
    await AppSettingsModel.collection.updateOne({ singleton_key: 'app' }, { $set: { pod_booking_cutoff_hours: 4 } }, { upsert: true });
    // The stale copy says the cutoff passed — the old sweep cancelled on exactly this.
    expect((await agreementOf(w.podId))?.booking_cutoff_at.getTime()).toBeLessThan(Date.now());
    const cancel = jest.spyOn(podService, 'systemCancelPod');

    await expect(runMinPaidGuestsSweep()).resolves.toBe(0);

    expect(cancel).not.toHaveBeenCalled();
    expect(await PodModel.findById(w.podId).lean()).toMatchObject({ is_active: true });
    expect(await outcomeOf(w.podId)).toBeNull();
    // The copy every screen shows is rewritten to the deadline the sweep will act on.
    expect((await agreementOf(w.podId))?.booking_cutoff_at).toEqual(new Date(start.getTime() - 4 * HOUR_MS));
  });

  it('24 hours before the start under a 4-hour cutoff the pod stays live', async () => {
    await saveCutoffHours(4);
    const { w } = await agreedBooking(7, 0, 24 * HOUR_MS);
    await expect(runMinPaidGuestsSweep()).resolves.toBe(0);
    expect(await outcomeOf(w.podId)).toBeNull();
  });

  it('4 hours and 1 minute before the start nothing is decided; at 3 h 59 min it is', async () => {
    await saveCutoffHours(4);
    const { w } = await agreedBooking(7, 0, 4 * HOUR_MS + MIN_MS);
    await expect(runMinPaidGuestsSweep()).resolves.toBe(0);
    expect(await outcomeOf(w.podId)).toBeNull();

    await PodModel.updateOne({ _id: w.podId }, { $set: { pod_date_time: new Date(Date.now() + 4 * HOUR_MS - MIN_MS) } });
    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);
    expect(await outcomeOf(w.podId)).toBe('CANCELLED');
  });

  it('enough paid guests at the 4-hour cutoff: the pod stays live', async () => {
    await saveCutoffHours(4);
    const { w } = await agreedBooking(7, 7, 3 * HOUR_MS);
    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);
    expect(await outcomeOf(w.podId)).toBe('CONFIRMED');
    expect(await PodModel.findById(w.podId).lean()).toMatchObject({ is_active: true });
  });

  it('a setting saved during the sweep is read again before the decision', async () => {
    const { w } = await agreedBooking(7, 0, 10 * HOUR_MS);
    // Read as a candidate under 24 hours…
    const candidate = await podAsRead(w.podId);
    // …then an admin saves 4 before this pod's turn comes.
    await saveCutoffHours(4);
    await expect(decideAtCutoff(candidate)).resolves.toBeNull();
    expect(await PodModel.findById(w.podId).lean()).toMatchObject({ is_active: true });
  });

  it('a guest who paid during the sweep is counted', async () => {
    const { w } = await pastCutoff(1, 0);
    const candidate = await podAsRead(w.podId);
    await PodModel.updateOne({ _id: w.podId }, { $push: { pod_attendees: new Types.ObjectId() } });
    await expect(decideAtCutoff(candidate)).resolves.toBe('CONFIRMED');
  });

  it('two workers deciding the same pod at once: one cancellation, one refund run', async () => {
    const { w } = await pastCutoff(7, 0);
    const pod = await podAsRead(w.podId);
    const cancel = jest.spyOn(podService, 'systemCancelPod');

    const results = await Promise.all([decideAtCutoff(pod), decideAtCutoff(pod)]);

    expect(results.filter(Boolean)).toEqual(['CANCELLED']);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(messages.inApp.mock.calls.filter(([n]) => n.title === 'Pod cancelled')).toHaveLength(1);
  });

  it('after a restart the persisted setting is what applies (nothing is cached in the process)', async () => {
    const { w } = await agreedBooking(7, 0, 5 * HOUR_MS);
    await AppSettingsModel.collection.updateOne({ singleton_key: 'app' }, { $set: { pod_booking_cutoff_hours: 6 } }, { upsert: true });
    await expect(runMinPaidGuestsSweep()).resolves.toBe(1);
    expect((await agreementOf(w.podId))?.cutoff_decision).toMatchObject({ cutoff_hours: 6, config_source: 'APP_SETTINGS' });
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
