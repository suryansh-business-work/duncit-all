jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { sendEmail } from '@services/email/email.service';
import { UserModel } from '@modules/access/user/user.model';
import { WalletModel, WalletTransactionModel } from '@modules/finance/wallet/wallet.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podService } from '@modules/pods/pod/pod.service';
import { podAuditService } from '@modules/pods/podAudit/podAudit.service';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { PaymentReleaseModel } from '../../paymentRelease.model';
import { paymentReleaseService as svc } from '../../paymentRelease.service';

/** Payout requests and the wallets they fill, on a database that really has transactions — as production does. */
useReplicaSet();

const reviewer = String(new Types.ObjectId());
const admin = { id: String(new Types.ObjectId()), isAdmin: true };
const media = [{ url: 'https://cdn.test/party.jpg' }];
const APPROVE = { status: 'APPROVED', approval_type: 'FULL' };
const REJECT = { status: 'REJECTED', approval_reason: 'No proof' };
const CONFLICT = { extensions: { code: 'CONFLICT' } };

let seq = 0;
const seedUser = () =>
  UserModel.create({ auth: { email: `tx-user${++seq}@x.com` }, profile: { first_name: 'Asha', last_name: 'Host' } });

async function seedPod(over: Record<string, unknown> = {}) {
  return PodModel.create({
    pod_id: `pod-tx-${++seq}`,
    pod_title: 'Sunset Pod',
    pod_hosts_id: [(await seedUser())._id],
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    pod_date_time: new Date(Date.now() - 5 * 3600_000),
    pod_type: 'PAID',
    ...over,
  });
}

/** A pod at a venue whose booked slot costs 300, so completing it owes the venue too. */
async function seedVenuePod() {
  const owner = await seedUser();
  const venue = await VenueModel.create({ owner_user_id: owner._id, venue_name: 'Cafe', owner_email: 'venue@x.com' });
  const slot = await VenueSlotModel.create({
    venue_id: venue._id,
    owner_user_id: owner._id,
    start_at: new Date(),
    end_at: new Date(Date.now() + 3600_000),
    price: 300,
    status: 'BOOKED',
  });
  return { venue, pod: await seedPod({ venue_id: venue._id, venue_slot_id: slot._id }) };
}

/** One request for 1000 waiting for Finance, and the person it pays. */
async function seedRequest(batch: string | null = null) {
  const host = await seedUser();
  const pod = await seedPod({ pod_hosts_id: [host._id] });
  const doc = await PaymentReleaseModel.create({
    release_id: `rel_tx${++seq}`,
    batch_id: batch,
    kind: 'HOST_PAYMENT',
    pod_id: pod._id,
    pod_title: 'Sunset Pod',
    host_user_id: host._id,
    beneficiary_name: 'Asha Host',
    beneficiary_email: 'asha@x.com',
    amount_requested: 1000,
  });
  return { id: String(doc._id), releaseId: doc.release_id, hostId: host._id, podId: pod._id };
}

const releaseOf = (id: string) => PaymentReleaseModel.findById(id).lean().orFail();
const balanceOf = async (userId: Types.ObjectId) => (await WalletModel.findOne({ user_id: userId }))?.balance ?? 0;
const failLedgerOnce = () =>
  jest.spyOn(WalletTransactionModel, 'create').mockRejectedValueOnce(new Error('ledger down') as never);
/** The refusals among answers that raced each other. */
const refusals = (answers: PromiseSettledResult<unknown>[]) =>
  answers.filter((a): a is PromiseRejectedResult => a.status === 'rejected').map((a) => a.reason);

afterEach(() => jest.restoreAllMocks());

describe('a payout request and its wallet credit are one step', () => {
  it('leaves the request waiting when the credit fails, so approving again pays it once', async () => {
    const { id, hostId } = await seedRequest();
    failLedgerOnce();

    await expect(svc.review(id, APPROVE, reviewer)).rejects.toThrow('ledger down');

    expect(await releaseOf(id)).toMatchObject({ status: 'PENDING', approved_amount: null, reviewed_by: null });
    expect(await balanceOf(hostId)).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    await svc.review(id, APPROVE, reviewer);
    expect((await releaseOf(id)).status).toBe('APPROVED');
    expect(await balanceOf(hostId)).toBe(1000);
  });

  it('pays the rest of a group when one credit fails, and names the one still waiting', async () => {
    const [first, second] = [await seedRequest('set_tx'), await seedRequest('set_tx')];
    failLedgerOnce();

    await expect(svc.approveGroup('set_tx', reviewer)).rejects.toMatchObject({
      message: expect.stringContaining(first.releaseId),
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    });
    expect(await releaseOf(first.id)).toMatchObject({
      status: 'PENDING',
      approval_type: null,
      approved_amount: null,
      reviewed_by: null,
      reviewed_at: null,
    });
    expect(await balanceOf(first.hostId)).toBe(0);
    expect((await releaseOf(second.id)).status).toBe('APPROVED');
    expect(await balanceOf(second.hostId)).toBe(1000);

    await svc.approveGroup('set_tx', reviewer);
    expect(await balanceOf(first.hostId)).toBe(1000);
    expect(await balanceOf(second.hostId)).toBe(1000);
  });

  it('lets only one of an approval and a rejection count', async () => {
    const { id, hostId } = await seedRequest();

    const answers = await Promise.allSettled([svc.review(id, APPROVE, reviewer), svc.review(id, REJECT, reviewer)]);

    expect(refusals(answers)).toEqual([expect.objectContaining({ message: 'Only pending requests can be reviewed' })]);
    const { status } = await releaseOf(id);
    expect(await balanceOf(hostId)).toBe(status === 'APPROVED' ? 1000 : 0);
  });

  it('does not pay a request in a group that somebody rejected meanwhile', async () => {
    const { id, hostId } = await seedRequest('set_race');

    await Promise.allSettled([svc.approveGroup('set_race', reviewer), svc.review(id, REJECT, reviewer)]);

    const { status } = await releaseOf(id);
    expect(await balanceOf(hostId)).toBe(status === 'APPROVED' ? 1000 : 0);
  });

  it('pays once when two people approve together, and tells the host once', async () => {
    const { id, hostId } = await seedRequest();

    const answers = await Promise.allSettled([svc.review(id, APPROVE, reviewer), svc.review(id, APPROVE, reviewer)]);

    expect(refusals(answers)).toHaveLength(1);
    expect(await balanceOf(hostId)).toBe(1000);
    expect(await WalletTransactionModel.countDocuments({ user_id: hostId, type: 'CREDIT' })).toBe(1);
    expect((sendEmail as jest.Mock).mock.calls.filter(([mail]) => mail.template === 'payout-statement')).toHaveLength(1);
  });

  it('refuses a second ledger credit for one request, whoever writes it', async () => {
    const credit = {
      user_id: new Types.ObjectId(),
      type: 'CREDIT',
      amount: 10,
      balance_after: 10,
      source: 'POD_COMPLETION',
      release_id: 'rel_same',
    };
    await WalletTransactionModel.create(credit);
    await expect(WalletTransactionModel.create({ ...credit, user_id: new Types.ObjectId() })).rejects.toMatchObject({ code: 11000 });
    // Rows that belong to no request are never compared with each other.
    await WalletTransactionModel.create([{ ...credit, release_id: null }, { ...credit, release_id: null }]);
  });
});

describe('a pod is submitted for settlement once', () => {
  it('keeps one set of requests when two completions arrive together', async () => {
    const { pod } = await seedVenuePod();
    const input = { pod_id: String(pod._id) };

    const answers = await Promise.allSettled([svc.completePod(input, admin), svc.completePod(input, admin)]);

    expect(refusals(answers)).toEqual([expect.objectContaining(CONFLICT)]);
    const rows = await PaymentReleaseModel.find({ pod_id: pod._id });
    expect(rows.map((r) => r.kind).sort()).toEqual(['HOST_PAYMENT', 'VENUE_BILLING']);
    expect(new Set(rows.map((r) => r.batch_id)).size).toBe(1);
  });

  it('keeps one set even when the two completions name different hosts', async () => {
    const [one, two] = [await seedUser(), await seedUser()];
    const pod = await seedPod({ pod_hosts_id: [one._id, two._id], completed_at: new Date() });
    const completeFor = (host: { _id: Types.ObjectId }) =>
      svc.completePod({ pod_id: String(pod._id), host_user_id: String(host._id) }, admin);

    const answers = await Promise.allSettled([completeFor(one), completeFor(two)]);

    expect(refusals(answers)).toEqual([expect.objectContaining(CONFLICT)]);
    expect(await PaymentReleaseModel.countDocuments({ pod_id: pod._id })).toBe(1);
  });

  it('saves nothing when the venue cannot be paid, and completes once its record is fixed', async () => {
    const { pod, venue } = await seedVenuePod();
    await VenueModel.collection.updateOne({ _id: venue._id }, { $set: { owner_email: '' } });
    const input = { pod_id: String(pod._id) };

    await expect(svc.completePod(input, admin)).rejects.toThrow('Venue owner email is missing');
    expect(await PaymentReleaseModel.countDocuments({ pod_id: pod._id })).toBe(0);
    expect((await PodModel.findById(pod._id))?.completed_at).toBeNull();

    await VenueModel.collection.updateOne({ _id: venue._id }, { $set: { owner_email: 'venue@x.com' } });
    expect((await svc.completePod(input, admin)).releases).toHaveLength(2);
  });

  it('completes a free pod once when two completions arrive together', async () => {
    const pod = await seedPod({ pod_type: 'FREE' });
    const input = { pod_id: String(pod._id) };

    const answers = await Promise.allSettled([svc.completePod(input, admin), svc.completePod(input, admin)]);

    expect(refusals(answers)).toEqual([expect.objectContaining(CONFLICT)]);
    expect((await PodModel.findById(pod._id))?.completed_at).toBeInstanceOf(Date);
  });
});

describe('what a completed pod owes its product sellers', () => {
  /** A pod on which one unit of each seller's product, at 100, was sold. */
  async function podSelling(sellers: { _id: Types.ObjectId }[]) {
    const products = await InventoryProductModel.create(
      sellers.map((seller) => ({
        product_name: `Soap ${++seq}`,
        sku: `SKU-TX-${seq}`,
        unit_cost: 100,
        commission_pct: 10,
        listing_submitted_by_id: String(seller._id),
        listing_submitted_by_name: 'Seller',
      }))
    );
    const pod = await seedPod({
      product_requests: products.map((p) => ({ product_id: p._id, product_name: p.product_name, quantity: 1, unit_cost: 100, total_cost: 100 })),
    });
    await ProductOrderModel.create({
      order_no: `ORD-TX-${++seq}`,
      buyer_id: new Types.ObjectId(),
      payment_id: new Types.ObjectId(),
      pod_id: pod._id,
      items_total: 100 * products.length,
      total: 100 * products.length,
      fulfilment_method: 'PICKUP',
      line_items: products.map((p) => ({ product_id: p._id, name: p.product_name, qty: 1, unit_cost: 100, gross: 100 })),
    });
    return pod;
  }
  const requestsOf = (podId: unknown) => PaymentReleaseModel.find({ pod_id: podId, kind: 'ECOMM_PAYMENT' });

  it('is asked for with the completion, for every seller who still has an account', async () => {
    const seller = await seedUser();
    // Signed up with a number only: there is no address, and the money is still owed.
    const numberOnly = await UserModel.create({ auth: {}, profile: { first_name: 'No', last_name: 'Mail' } });
    const gone = { _id: new Types.ObjectId() };
    const pod = await podSelling([seller, numberOnly, gone]);

    await svc.completePod({ pod_id: String(pod._id) }, admin);

    const requests = await requestsOf(pod._id);
    expect(requests).toHaveLength(2);
    expect(requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ status: 'PENDING', host_user_id: seller._id, beneficiary_name: 'Asha Host', amount_requested: 90 }),
        expect.objectContaining({ status: 'PENDING', host_user_id: numberOnly._id, beneficiary_name: 'No Mail', beneficiary_email: '', amount_requested: 90 }),
      ])
    );
  });

  it('is paid with the host when the pod was settled by hand, once', async () => {
    const seller = await seedUser();
    const pod = await podSelling([seller]);
    const request = await svc.create({ kind: 'HOST_PAYMENT', amount_requested: 500, pod_id: pod._id, evidence_media: media }, reviewer);

    await svc.review(request.id, APPROVE, reviewer);

    expect(await requestsOf(pod._id)).toEqual([
      expect.objectContaining({ status: 'APPROVED', approved_amount: 90, approval_reason: 'Auto-approved on pod completion' }),
    ]);
    expect(await balanceOf(seller._id)).toBe(90);
  });
});

describe('a payout already saved', () => {
  it('stays paid when the stock or the audit trail behind it fails', async () => {
    const { id, hostId, podId } = await seedRequest();
    const stock = jest.spyOn(podService, 'releaseCompletedPodStock').mockRejectedValueOnce(new Error('stock down'));
    const audit = jest.spyOn(podAuditService, 'record').mockRejectedValueOnce(new Error('audit down'));

    expect((await svc.review(id, APPROVE, reviewer)).status).toBe('APPROVED');

    expect(stock).toHaveBeenCalledWith(podId);
    expect(audit).toHaveBeenCalledWith(expect.objectContaining({ action: 'COMPLETE', source: 'SYSTEM', actorUserId: reviewer }));
    expect(await balanceOf(hostId)).toBe(1000);
    expect((await PodModel.findById(podId))?.completed_at).toBeInstanceOf(Date);
  });
});

describe('a hand-raised request', () => {
  const ask = (podId: unknown) =>
    svc.create({ kind: 'HOST_PAYMENT', amount_requested: 500, pod_id: podId, evidence_media: media }, reviewer);

  it('is raised once, however often it is sent', async () => {
    const pod = await seedPod();

    const answers = await Promise.allSettled([ask(pod._id), ask(pod._id)]);

    expect(refusals(answers)).toEqual([expect.objectContaining(CONFLICT)]);
    await expect(ask(pod._id)).rejects.toMatchObject(CONFLICT);
    expect(await PaymentReleaseModel.countDocuments({ pod_id: pod._id })).toBe(1);
  });

  it('is refused when the pod was already completed with that payment on it', async () => {
    const pod = await seedPod();
    await svc.completePod({ pod_id: String(pod._id) }, admin);
    await expect(ask(pod._id)).rejects.toMatchObject(CONFLICT);
  });

  it('can be raised again after Finance turned it down', async () => {
    const pod = await seedPod();
    const first = await ask(pod._id);
    await svc.review(first.id, REJECT, reviewer);
    expect((await ask(pod._id)).status).toBe('PENDING');
  });
});
