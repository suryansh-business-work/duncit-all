/**
 * Reopening a cancelled pod, replayed against the database the way Potluck
 * Picnic (P0 2026-12-15) went: a host's offer the venue accepted, a minimum of
 * paid guests, the minimum-paid-guests sweep cancelling it a day early under a
 * 24-hour cutoff, the cutoff then set to 4 hours, and an admin reopening it.
 *
 * Before the fix the cancel DELETED the venue slot it was booked on, the revoke
 * preview still said yes, the revoke said the slot no longer existed, and the
 * edit that could pick another slot said to restore the pod first.
 */
import { Types } from 'mongoose';
import { PodModel } from '../../pod.model';
import { podService } from '../../pod.service';
import { decideAtCutoff, type CutoffPod } from '../../pod.minPaidGuests';
import { planRevoke } from '../../pod.revoke.plan';
import { venueSlotService } from '@modules/venues/venueSlot/venueSlot.service';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { PodAuditLogModel } from '@modules/pods/podAudit/podAudit.model';
import { settingsService } from '@modules/platform/settings/settings.service';
import { notificationService } from '@modules/engagement/notification/notification.service';
import * as email from '@services/email/email.service';
import { logs } from '@observability/log';
import {
  eventually,
  placeOffer,
  seedWorld,
  stubOfferMessages,
  type OfferMessages,
  type World,
} from '@modules/venues/venueOffer/__tests__/integration-tests/offerWorld.fixture';

const HOUR_MS = 3_600_000;

let messages: OfferMessages;
let notify: jest.SpyInstance;

beforeEach(() => {
  messages = stubOfferMessages();
  jest.spyOn(email, 'sendEmail').mockResolvedValue({ status: 'SENT' } as never);
  jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
  jest.spyOn(logs.server, 'info').mockImplementation(() => undefined as never);
  notify = jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const podAsRead = async (podId: string) => (await PodModel.findById(podId).setOptions({ includeDeleted: true }).lean()) as unknown as CutoffPod;
const rawPod = async (podId: string) => PodModel.collection.findOne({ _id: new Types.ObjectId(podId) });
const saveCutoffHours = (hours: number) => settingsService.updateAppSettings({ pod_booking_cutoff_hours: hours });

/** Potluck Picnic: an agreed booking needing 7 paid guests, with only its host, cancelled by the sweep a day before it starts. */
async function cancelledByTheSweep(): Promise<{ w: World; slotId: string; start: Date }> {
  const w = await seedWorld();
  await PodModel.updateOne({ _id: w.podId }, { $set: { min_paid_guests: 7 } });
  const sent = (email.sendEmail as unknown as jest.Mock).mock.calls.length;
  const slotId = await placeOffer(messages, w);
  await venueSlotService.approveRequest(w.ownerId, slotId, 1);
  await eventually(() => expect(email.sendEmail).toHaveBeenCalledTimes(sent + 2));
  const slot = (await VenueSlotModel.findById(slotId).lean())!;
  await PodModel.updateOne(
    { _id: w.podId },
    {
      $set: {
        pod_attendees: [new Types.ObjectId(w.hostId)],
        pod_date_time: slot.start_at,
        pod_end_date_time: slot.end_at,
        'venue_agreement.agreed_at': new Date(Date.now() - 14 * 24 * HOUR_MS),
      },
    }
  );
  await saveCutoffHours(24);
  const start = slot.start_at;
  await expect(decideAtCutoff(await podAsRead(w.podId), new Date(start.getTime() - 23 * HOUR_MS))).resolves.toBe('CANCELLED');
  return { w, slotId, start };
}

describe('the cancellation keeps the agreed booking', () => {
  it("keeps an approved host window BLOCKED for the pod, with its accepted offer, instead of deleting it", async () => {
    const { w, slotId } = await cancelledByTheSweep();
    const slot = await VenueSlotModel.findById(slotId).lean();
    expect(slot).toMatchObject({ status: 'BLOCKED', booked_by_pod_id: null, decision: 'APPROVED' });
    expect(String(slot!.decided_pod_id)).toBe(w.podId);
    expect(slot!.offer?.status).toBe('ACCEPTED');
    expect((await rawPod(w.podId))?.venue_agreement?.outcome).toBe('CANCELLED');
  });

  it('a retained slot can only be taken back by its own pod', async () => {
    const { slotId } = await cancelledByTheSweep();
    await expect(venueSlotService.reclaimRetainedForPod(slotId, String(new Types.ObjectId()))).rejects.toThrow('no longer available');
  });
});

describe('reopening Potluck Picnic', () => {
  it('previews and reopens on the same answers, and re-arms the 4-hour cutoff', async () => {
    const { w, slotId, start } = await cancelledByTheSweep();
    await saveCutoffHours(4);
    const fourHoursBefore = new Date(start.getTime() - 4 * HOUR_MS).toISOString();

    const preview = await podService.revokePreview(w.podId);
    expect(preview).toMatchObject({
      can_revoke: true,
      blocked_reason: null,
      blocked_reasons: [],
      slot_state: 'RECLAIMABLE',
      requires_replacement_slot: false,
      replacement_options: [],
      min_paid_guests: 7,
      paid_guests: 0,
      next_cutoff_at: fourHoursBefore,
      auto_cancel_risk: true,
      loss_total: 0,
      voided_booking_count: 0,
      needs_venue_approval: false,
    });
    expect(preview.cancel_reason).toContain('fewer than 7 paid guests');
    expect(preview.cancelled_at).not.toBeNull();

    const pod = await podService.revokeCancellation(w.podId, w.ownerId);
    expect(pod).toMatchObject({ id: w.podId, is_active: true, is_deleted: false });

    const after = await rawPod(w.podId);
    expect(String(after?.venue_slot_id)).toBe(slotId);
    expect(after?.venue_agreement).toMatchObject({ outcome: null, outcome_at: null, cutoff_decision: null });
    expect(new Date(after?.venue_agreement?.booking_cutoff_at).toISOString()).toBe(fourHoursBefore);
    const slot = await VenueSlotModel.findById(slotId).lean();
    expect(slot).toMatchObject({ status: 'BOOKED' });
    expect(String(slot!.booked_by_pod_id)).toBe(w.podId);
    expect(slot!.offer?.status).toBe('ACCEPTED');

    const restore = await PodAuditLogModel.findOne({ pod_id: w.podId, action: 'RESTORE' }).lean();
    expect(restore?.changes).toEqual([{ field: 'status', from: 'CANCELLED', to: 'LIVE' }]);
    expect(restore?.note).toContain('previous cancellation: Cancelled automatically — fewer than 7 paid guests');
    expect(restore?.note).toContain(`venue slot: ${slotId} -> ${slotId}`);
    expect(restore?.note).toContain(`next booking cutoff: ${fourHoursBefore}`);
    const owner = (await VenueModel.findById(w.venueId).lean())!.owner_user_id;
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Rooftop Jam is back on', target_user_ids: expect.arrayContaining([w.hostId, String(owner)]) })
    );
  });

  it('a sweep running before the new deadline leaves it alone; at the deadline, still short, it cancels again and the cycle repeats', async () => {
    const { w, start } = await cancelledByTheSweep();
    await saveCutoffHours(4);
    await podService.revokeCancellation(w.podId, w.ownerId);

    // The stale 24-hour moment: nothing is due any more.
    await expect(decideAtCutoff(await podAsRead(w.podId), new Date(start.getTime() - 23 * HOUR_MS))).resolves.toBeNull();
    // The 4-hour deadline passes with nobody else booked: cancelled again, slot kept again.
    await expect(decideAtCutoff(await podAsRead(w.podId), new Date(start.getTime() - 3 * HOUR_MS))).resolves.toBe('CANCELLED');
    const again = await PodModel.findById(w.podId).setOptions({ includeDeleted: true }).orFail();
    expect(again.deleted_at).not.toBeNull();

    // Past the deadline and short, reopening would only be undone by the next sweep.
    const late = await planRevoke(again, null, new Date(start.getTime() - 3 * HOUR_MS));
    expect(late.blocked).toEqual(['BELOW_MINIMUM_AFTER_CUTOFF']);
    // Before it, the same pod reopens a second time on its kept slot.
    await expect(podService.revokeCancellation(w.podId, w.ownerId)).resolves.toMatchObject({ is_deleted: false });
  });

  it('two admins reopening at once: one wins, the slot is claimed once', async () => {
    const { w, slotId } = await cancelledByTheSweep();
    const results = await Promise.allSettled([
      podService.revokeCancellation(w.podId, w.ownerId),
      podService.revokeCancellation(w.podId, w.ownerId),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const [lost] = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(String(lost.reason.message)).toMatch(/not cancelled|no longer available/);
    expect(await VenueSlotModel.countDocuments({ booked_by_pod_id: w.podId })).toBe(1);
    expect(await PodAuditLogModel.countDocuments({ pod_id: w.podId, action: 'RESTORE' })).toBe(1);
    expect(String((await VenueSlotModel.findById(slotId).lean())!.booked_by_pod_id)).toBe(w.podId);
  });
});

describe('reopening when the slot is gone (cancelled before the fix)', () => {
  /** What the old cancel left behind: the host window deleted outright. */
  async function slotDeleted() {
    const world = await cancelledByTheSweep();
    await VenueSlotModel.deleteOne({ _id: world.slotId });
    const pod = await rawPod(world.w.podId);
    return { ...world, venueTotal: Number(pod?.venue_agreement?.venue_total) };
  }

  const slotAt = (venueId: string, start: Date, end: Date, over: Record<string, unknown> = {}) =>
    VenueSlotModel.create({
      venue_id: venueId,
      owner_user_id: new Types.ObjectId(),
      start_at: start,
      end_at: end,
      status: 'AVAILABLE',
      ...over,
    });

  it('refuses without a replacement — in the preview and the revoke alike', async () => {
    const { w } = await slotDeleted();
    await expect(podService.revokePreview(w.podId)).resolves.toMatchObject({
      can_revoke: false,
      blocked_reason: 'REPLACEMENT_SLOT_REQUIRED',
      slot_state: 'MISSING',
      requires_replacement_slot: true,
      replacement_options: [],
    });
    await expect(podService.revokeCancellation(w.podId, w.ownerId)).rejects.toMatchObject({
      message: expect.stringContaining('Pick a replacement slot'),
      extensions: { code: 'CONFLICT', reasons: ['REPLACEMENT_SLOT_REQUIRED'] },
    });
    expect((await PodModel.findById(w.podId).setOptions({ includeDeleted: true }))?.deleted_at).not.toBeNull();
  });

  it('checks each replacement: same venue, open, not started, covering the schedule, big enough, at the agreed price', async () => {
    const { w, start, venueTotal } = await slotDeleted();
    const pod = (await rawPod(w.podId))!;
    const end: Date = pod.pod_end_date_time;
    const otherVenue = await new VenueModel({ owner_user_id: new Types.ObjectId(), venue_name: 'Elsewhere' }).save();
    const ok = { price: venueTotal };
    const cases: Array<[string, Promise<{ _id: unknown }> | null, string]> = [
      ['nope', null, 'does not exist'],
      ['', slotAt(String(otherVenue._id), start, end, ok), "pod's own venue"],
      ['', slotAt(w.venueId, start, end, { ...ok, status: 'BOOKED', booked_by_pod_id: new Types.ObjectId() }), 'not available'],
      ['', slotAt(w.venueId, new Date(Date.now() - HOUR_MS), end, ok), 'already started'],
      ['', slotAt(w.venueId, new Date(start.getTime() + HOUR_MS), end, ok), "cover the pod's original date and time"],
      ['', slotAt(w.venueId, start, end, { ...ok, capacity: 2 }), "cannot hold the pod's spots"],
      ['', slotAt(w.venueId, start, end, { price: venueTotal + 1 }), 'agreed venue price'],
    ];
    for (const [id, made, message] of cases) {
      const slotId = made ? String((await made)._id) : id;
      const preview = await podService.revokePreview(w.podId, slotId);
      expect(preview).toMatchObject({ can_revoke: false, blocked_reason: 'REPLACEMENT_SLOT_INVALID', replacement_slot: null });
      expect(preview.replacement_error).toContain(message);
      await expect(podService.revokeCancellation(w.podId, w.ownerId, slotId)).rejects.toThrow(message);
    }
  });

  it("reopens on a valid replacement, moving the booking and the agreement onto it", async () => {
    const { w, slotId: lost, start, venueTotal } = await slotDeleted();
    const end: Date = (await rawPod(w.podId))!.pod_end_date_time;
    const good = await slotAt(w.venueId, start, end, { price: venueTotal });
    const preview = await podService.revokePreview(w.podId, String(good._id));
    expect(preview.replacement_options.map((s: { id: string }) => s.id)).toEqual([String(good._id)]);
    expect(preview).toMatchObject({ can_revoke: true, replacement_slot: { id: String(good._id), price: venueTotal }, replacement_error: null });

    await podService.revokeCancellation(w.podId, w.ownerId, String(good._id));
    const after = await rawPod(w.podId);
    expect(after?.deleted_at).toBeNull();
    expect(String(after?.venue_slot_id)).toBe(String(good._id));
    expect(String(after?.venue_agreement?.venue_slot_id)).toBe(String(good._id));
    expect(await VenueSlotModel.findById(good._id).lean()).toMatchObject({ status: 'BOOKED' });
    const restore = await PodAuditLogModel.findOne({ pod_id: w.podId, action: 'RESTORE' }).lean();
    expect(restore?.changes).toContainEqual({ field: 'venue_slot_id', from: lost, to: String(good._id) });
  });

  it('a kept slot another booking took counts as TAKEN and needs a replacement too', async () => {
    const { w, slotId } = await cancelledByTheSweep();
    await VenueSlotModel.updateOne({ _id: slotId }, { $set: { status: 'BOOKED', booked_by_pod_id: new Types.ObjectId() } });
    await expect(podService.revokePreview(w.podId)).resolves.toMatchObject({ slot_state: 'TAKEN', blocked_reason: 'REPLACEMENT_SLOT_REQUIRED' });
  });
});
