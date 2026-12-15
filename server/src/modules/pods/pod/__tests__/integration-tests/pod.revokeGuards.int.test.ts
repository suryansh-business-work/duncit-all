/**
 * Reopening a cancelled pod: everything it must refuse, every claim it makes,
 * and the money it must never touch — against the database. The offer-and-
 * agreement lifecycle itself is replayed in pod.revoke.int.test.ts.
 */
import { Types } from 'mongoose';
import { PodModel } from '../../pod.model';
import { podService } from '../../pod.service';
import * as products from '../../pod.products';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { venueSlotService } from '@modules/venues/venueSlot/venueSlot.service';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { PodAuditLogModel } from '@modules/pods/podAudit/podAudit.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { logs } from '@observability/log';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const hostId = new Types.ObjectId();
const cancelledAt = new Date(Date.now() - HOUR);

let notify: jest.SpyInstance;
let logError: jest.SpyInstance;

beforeEach(() => {
  notify = jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
  jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const start = () => new Date(Date.now() + 2 * DAY);

/** A cancelled pod: ₹199, 15 spots, the host's own seat only. */
const cancelledPod = (over: Record<string, unknown> = {}) => {
  const at = start();
  return PodModel.create({
    pod_id: `potluck-${new Types.ObjectId().toString()}`,
    pod_title: 'Potluck picnic',
    pod_hosts_id: [hostId],
    pod_attendees: [hostId],
    club_id: new Types.ObjectId(),
    pod_description: 'Bring a dish',
    pod_type: 'PAID',
    pod_amount: 199,
    pod_date_time: at,
    pod_end_date_time: new Date(at.getTime() + 3 * HOUR),
    no_of_spots: 15,
    is_active: false,
    venue_approval_status: 'APPROVED',
    deleted_at: cancelledAt,
    ...over,
  });
};

const venue = () => new VenueModel({ owner_user_id: new Types.ObjectId(), venue_name: 'Janeshwar Mishra Park' }).save();

const slotFor = (venueId: unknown, pod: { pod_date_time: Date }, over: Record<string, unknown> = {}) =>
  VenueSlotModel.create({
    venue_id: venueId,
    owner_user_id: new Types.ObjectId(),
    start_at: pod.pod_date_time,
    end_at: new Date(pod.pod_date_time.getTime() + 3 * HOUR),
    status: 'AVAILABLE',
    ...over,
  });

const read = (id: unknown) => PodModel.findById(id).setOptions({ includeDeleted: true }).lean();

describe('what a revoke refuses', () => {
  it('a malformed id, an unknown pod, a live pod and a pod already started', async () => {
    await expect(podService.revokePreview('nope')).rejects.toThrow('Invalid pod id');
    await expect(podService.revokeCancellation('nope', 'admin')).rejects.toThrow('Invalid pod id');
    const unknown = String(new Types.ObjectId());
    await expect(podService.revokePreview(unknown)).rejects.toThrow('Pod not found');
    await expect(podService.revokeCancellation(unknown, 'admin')).rejects.toThrow('Pod not found');

    const live = await cancelledPod({ deleted_at: null, is_active: true });
    await expect(podService.revokePreview(String(live._id))).resolves.toMatchObject({
      is_cancelled: false,
      can_revoke: false,
      blocked_reason: 'NOT_CANCELLED',
      cancel_reason: '',
      cancelled_at: null,
    });
    await expect(podService.revokeCancellation(String(live._id), 'admin')).rejects.toThrow('This pod is not cancelled.');

    const past = await cancelledPod({ pod_date_time: new Date(Date.now() - HOUR) });
    await expect(podService.revokePreview(String(past._id))).resolves.toMatchObject({ blocked_reasons: ['POD_DATE_PASSED'] });
    await expect(podService.revokeCancellation(String(past._id), 'admin')).rejects.toThrow('This pod already started');
  });
});

describe('the venue slot', () => {
  it('an online pod has none to claim and comes straight back', async () => {
    const pod = await cancelledPod({ pod_type: 'FREE', pod_amount: 0 });
    await expect(podService.revokePreview(String(pod._id))).resolves.toMatchObject({
      can_revoke: true,
      slot_state: 'NONE',
      original_slot_id: null,
      currency_symbol: '₹',
      next_cutoff_at: null,
      auto_cancel_risk: false,
    });
    await expect(podService.revokeCancellation(String(pod._id), 'admin')).resolves.toMatchObject({ is_deleted: false, is_active: true });
    const note = (await PodAuditLogModel.findOne({ pod_id: pod._id, action: 'RESTORE' }).lean())?.note;
    expect(note).toContain('previous cancellation: no reason recorded');
    expect(note).toContain('venue slot: none -> none');
    expect(note).toContain('next booking cutoff: none');
  });

  it('books a free published slot for an approved pod and holds it for one still awaiting the venue', async () => {
    const v = await venue();
    const approved = await cancelledPod({ venue_id: v._id });
    const open = await slotFor(v._id, approved);
    await PodModel.updateOne({ _id: approved._id }, { $set: { venue_slot_id: open._id } }).setOptions({ includeDeleted: true });
    await podService.revokeCancellation(String(approved._id), 'admin');
    expect(await VenueSlotModel.findById(open._id).lean()).toMatchObject({ status: 'BOOKED' });

    const pending = await cancelledPod({ venue_id: v._id, venue_approval_status: 'PENDING' });
    const asked = await slotFor(v._id, pending);
    await PodModel.updateOne({ _id: pending._id }, { $set: { venue_slot_id: asked._id } }).setOptions({ includeDeleted: true });
    await expect(podService.revokePreview(String(pending._id))).resolves.toMatchObject({ needs_venue_approval: true, can_revoke: true });
    await expect(podService.revokeCancellation(String(pending._id), 'admin')).resolves.toMatchObject({ is_active: false, is_deleted: false });
    expect(await VenueSlotModel.findById(asked._id).lean()).toMatchObject({ status: 'PENDING' });
    const audit = await PodAuditLogModel.findOne({ pod_id: pending._id, action: 'RESTORE' }).lean();
    expect(audit?.changes).toEqual([{ field: 'status', from: 'CANCELLED', to: 'AWAITING_VENUE' }]);
  });

  it('a slot the pod still holds is kept as it is', async () => {
    const v = await venue();
    const pod = await cancelledPod({ venue_id: v._id });
    const held = await slotFor(v._id, pod, { status: 'BOOKED', booked_by_pod_id: pod._id });
    await PodModel.updateOne({ _id: pod._id }, { $set: { venue_slot_id: held._id } }).setOptions({ includeDeleted: true });
    await expect(podService.revokePreview(String(pod._id))).resolves.toMatchObject({ slot_state: 'HELD', can_revoke: true });
    await podService.revokeCancellation(String(pod._id), 'admin');
    expect(String((await VenueSlotModel.findById(held._id).lean())!.booked_by_pod_id)).toBe(String(pod._id));
  });

  it('a pod with no agreement or end time takes any open slot covering its start — or one it already holds', async () => {
    const v = await venue();
    const pod = await cancelledPod({ venue_id: v._id, venue_slot_id: new Types.ObjectId(), pod_end_date_time: null });
    const open = await slotFor(v._id, pod, { price: 2500 });
    const preview = await podService.revokePreview(String(pod._id), String(open._id));
    expect(preview).toMatchObject({ slot_state: 'MISSING', can_revoke: true, replacement_slot: { price: 2500 } });
    expect(preview.replacement_options.map((s: { id: string }) => s.id)).toEqual([String(open._id)]);

    const mine = await slotFor(v._id, pod, { status: 'BOOKED', booked_by_pod_id: pod._id });
    await podService.revokeCancellation(String(pod._id), 'admin', String(mine._id));
    expect(String((await read(pod._id))?.venue_slot_id)).toBe(String(mine._id));
    expect(await VenueSlotModel.findById(open._id).lean()).toMatchObject({ status: 'AVAILABLE' });
  });

  it('a slot lost between the preview and the claim rolls the pod back to cancelled at its original time', async () => {
    const v = await venue();
    const pod = await cancelledPod({ venue_id: v._id });
    const open = await slotFor(v._id, pod);
    await PodModel.updateOne({ _id: pod._id }, { $set: { venue_slot_id: open._id } }).setOptions({ includeDeleted: true });
    jest.spyOn(venueSlotService, 'bookForPod').mockRejectedValue(new Error('This slot is no longer available. Pick another slot.'));
    await expect(podService.revokeCancellation(String(pod._id), 'admin')).rejects.toThrow('no longer available');
    expect(await read(pod._id)).toMatchObject({ deleted_at: cancelledAt, is_active: false });
    expect(await PodAuditLogModel.countDocuments({ pod_id: pod._id, action: 'RESTORE' })).toBe(0);
  });
});

describe('money and bookings', () => {
  async function refundedPod(over: Record<string, unknown> = {}) {
    const paidBack = new Types.ObjectId();
    const held = new Types.ObjectId();
    const pod = await cancelledPod({ pod_attendees: [hostId, paidBack, held], extra_seats: 1, ...over });
    const payment = (userId: unknown, status: string, metadata: Record<string, unknown>) =>
      new PaymentModel({
        payment_id: `pay-${new Types.ObjectId()}`,
        user_id: userId,
        user_name: 'Payer',
        user_email: 'payer@example.com',
        billing_address: 'addr',
        checkout_url: 'https://mweb.duncit.com/checkout',
        target_type: 'POD',
        pod_id: pod._id,
        description: 'pod booking',
        subtotal: 398,
        total: 398,
        status,
        gateway: 'DUMMY',
        metadata,
      }).save();
    const refunded = await payment(paidBack, 'REFUNDED', { cancel_refund_amount: 398 });
    const kept = await payment(held, 'SUCCESS', { refund_hold: true, refund_hold_amount: 199 });
    await payment(null, 'REFUNDED', { cancel_refund_amount: 50 });
    const voided = await PodMemberModel.create({ pod_id: pod._id, user_id: paidBack, seats: 2, payment_id: refunded._id });
    const stays = await PodMemberModel.create({ pod_id: pod._id, user_id: held, payment_id: kept._id });
    return { pod, paidBack, held, kept, voided, stays };
  }

  it('prices the loss and voids refunded bookings instead of restoring them as seats; held refunds are dropped', async () => {
    const { pod, paidBack, held, kept, voided, stays } = await refundedPod();
    const preview = await podService.revokePreview(String(pod._id));
    expect(preview).toMatchObject({ loss_total: 448, held_total: 199, voided_booking_count: 1, paid_guests: 1, can_revoke: true });
    expect(preview.refunds.map((r: { user_id: string | null; state: string }) => [r.user_id, r.state])).toEqual(
      expect.arrayContaining([[String(paidBack), 'PAID'], [String(held), 'HELD'], [null, 'PAID']])
    );

    await podService.revokeCancellation(String(pod._id), 'admin');
    const after = await read(pod._id);
    expect(after?.pod_attendees.map(String)).toEqual([String(hostId), String(held)]);
    expect(after?.extra_seats).toBe(0);
    expect(await PodMemberModel.findById(voided._id).lean()).toMatchObject({ status: 'BACKED_OUT', refund_status: 'PROCESSED' });
    expect(await PodMemberModel.findById(stays._id).lean()).toMatchObject({ status: 'JOINED' });
    expect(await PaymentModel.findById(kept._id).lean()).toMatchObject({ status: 'SUCCESS', metadata: { refund_hold: false } });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ target_user_ids: [String(hostId), String(held)] }));
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ target_user_ids: [String(paidBack)], body: expect.stringContaining('Your refund stands') })
    );
  });

  it('a refunded booking that left on its own meanwhile is not released a second time', async () => {
    const { pod, paidBack, voided } = await refundedPod();
    const real = PodMemberModel.updateOne.bind(PodMemberModel);
    jest.spyOn(PodMemberModel, 'updateOne').mockImplementationOnce((async (...args: Parameters<typeof real>) => {
      // The person's own backout lands between the plan and the void.
      await real({ _id: voided._id }, { $set: { status: 'BACKED_OUT' } });
      await PodModel.updateOne({ _id: pod._id }, { $pull: { pod_attendees: paidBack }, $set: { extra_seats: 0 } }).setOptions({ includeDeleted: true });
      return real(...args);
    }) as never);
    await podService.revokeCancellation(String(pod._id), 'admin');
    // Had it been released again, the second release would have logged a negative seat counter.
    expect(logError).not.toHaveBeenCalledWith('pods', 'releaseSeats', expect.anything());
    expect((await read(pod._id))?.extra_seats).toBe(0);
  });

  it('a failed notification is logged and the reopened pod stands', async () => {
    const { pod } = await refundedPod({ pod_hosts_id: [], pod_attendees: [] });
    notify.mockRejectedValue(new Error('push down'));
    await expect(podService.revokeCancellation(String(pod._id), 'admin')).resolves.toMatchObject({ is_deleted: false });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith('pod', 'notifyPodReopened', expect.objectContaining({ pod_id: String(pod._id) }));
  });

  it('a cutoff the booking already passed is left as decided', async () => {
    const pod = await cancelledPod({ venue_agreement: { agreed_at: new Date(Date.now() - DAY), outcome: 'CONFIRMED' } });
    await expect(podService.revokePreview(String(pod._id))).resolves.toMatchObject({ min_paid_guests: 0, next_cutoff_at: null });
    await podService.revokeCancellation(String(pod._id), 'admin');
    expect((await read(pod._id))?.venue_agreement).toMatchObject({ outcome: 'CONFIRMED' });
  });
});

describe('product stock', () => {
  async function stockedPod() {
    const make = (sku: string, stock: number) =>
      new InventoryProductModel({ product_name: sku, sku, inventory_count: stock, requested_count: 0, unit_cost: 10 }).save();
    const plates = await make('PLATES', 10);
    const mats = await make('MATS', 1);
    const row = (p: { _id: unknown; product_name: string }, quantity: number) => ({
      product_id: p._id,
      product_name: p.product_name,
      unit_cost: 10,
      quantity,
      total_cost: 10 * quantity,
    });
    const v = await venue();
    const pod = await cancelledPod({ venue_id: v._id, product_requests: [row(plates, 2), row(mats, 1)] });
    const slot = await slotFor(v._id, pod);
    await PodModel.updateOne({ _id: pod._id }, { $set: { venue_slot_id: slot._id } }).setOptions({ includeDeleted: true });
    return { pod, plates, mats, slot };
  }

  it('refuses when a product sold out meanwhile, naming it', async () => {
    const { pod, mats } = await stockedPod();
    await InventoryProductModel.updateOne({ _id: mats._id }, { $set: { requested_count: 1 } });
    await expect(podService.revokePreview(String(pod._id))).resolves.toMatchObject({
      can_revoke: false,
      blocked_reason: 'INVENTORY_SHORT',
      inventory_shortfalls: [{ product_id: String(mats._id), product_name: 'MATS', needed: 1, available: 0 }],
    });
    await expect(podService.revokeCancellation(String(pod._id), 'admin')).rejects.toThrow('Not enough inventory for MATS');
  });

  it('a product removed from the shop since counts as none left', async () => {
    const { pod, plates } = await stockedPod();
    await InventoryProductModel.deleteOne({ _id: plates._id });
    await expect(podService.revokePreview(String(pod._id))).resolves.toMatchObject({
      inventory_shortfalls: [{ product_id: String(plates._id), product_name: '', needed: 2, available: 0 }],
    });
  });

  it('a reservation failing half-way hands back what was taken, the slot, and the cancellation', async () => {
    const { pod, plates, slot } = await stockedPod();
    const real = products.applyProductDeltas;
    let calls = 0;
    jest.spyOn(products, 'applyProductDeltas').mockImplementation(async (from, to) => {
      calls += 1;
      if (calls === 2) throw new Error('Not enough inventory for MATS');
      return real(from, to);
    });
    await expect(podService.revokeCancellation(String(pod._id), 'admin')).rejects.toThrow('Not enough inventory for MATS');
    expect((await InventoryProductModel.findById(plates._id).lean())?.requested_count).toBe(0);
    expect(await VenueSlotModel.findById(slot._id).lean()).toMatchObject({ status: 'AVAILABLE', booked_by_pod_id: null });
    expect(await read(pod._id)).toMatchObject({ deleted_at: cancelledAt, is_active: false });
  });

  it('reserves every row when the stock is there', async () => {
    const { pod, plates, mats } = await stockedPod();
    await podService.revokeCancellation(String(pod._id), 'admin');
    expect((await InventoryProductModel.findById(plates._id).lean())?.requested_count).toBe(2);
    expect((await InventoryProductModel.findById(mats._id).lean())?.requested_count).toBe(1);
  });
});

describe('a cancel landing while the reopen runs', () => {
  it('stands: nothing is rolled back twice and no restore is recorded', async () => {
    const pod = await cancelledPod();
    const real = PodModel.findOneAndUpdate.bind(PodModel);
    let calls = 0;
    jest.spyOn(PodModel, 'findOneAndUpdate').mockImplementation(((...args: Parameters<typeof real>) => {
      calls += 1;
      return calls === 2 ? Promise.resolve(null) : real(...args);
    }) as never);
    const release = jest.spyOn(venueSlotService, 'releaseForCancelledPod');
    await expect(podService.revokeCancellation(String(pod._id), 'admin')).rejects.toThrow('cancelled again while it was being reopened');
    expect(release).not.toHaveBeenCalled();
    expect(await PodAuditLogModel.countDocuments({ pod_id: pod._id, action: 'RESTORE' })).toBe(0);
  });
});
