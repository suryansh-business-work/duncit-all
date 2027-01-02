jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@services/payout/product-invoice.pdf', () => ({
  generateProductInvoicePdf: jest.fn().mockResolvedValue(Buffer.from('pdf')),
}));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { logs } from '@observability/log';
import { sendEmail } from '@services/email/email.service';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { UserModel } from '@modules/access/user/user.model';
import { WalletModel } from '@modules/finance/wallet/wallet.model';
import { walletService } from '@modules/finance/wallet/wallet.service';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PodShopReturnModel } from '@modules/commerce/podShopReturn/podShopReturn.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { PaymentReleaseModel } from '../../paymentRelease.model';
import { paymentReleaseService as svc } from '../../paymentRelease.service';

/**
 * A product seller's money waits for the buyers: nothing is paid while a return
 * window is open or a return is being worked, and goods that were cancelled or
 * returned are never paid for.
 */
useReplicaSet();

const DAY = 86_400_000;
const reviewer = String(new Types.ObjectId());
const admin = { id: String(new Types.ObjectId()), isAdmin: true };
const APPROVE = { status: 'APPROVED', approval_type: 'FULL' };
const partly = (amount: number) => ({
  status: 'APPROVED',
  approval_type: 'PARTIAL',
  approved_amount: amount,
  approval_reason: 'Goods came back',
});
const heldFor = (words: string) => ({
  message: expect.stringContaining(words),
  extensions: { code: 'CONFLICT', reason: 'SELLER_PAYOUT_HELD' },
});

let seq = 0;

const seedUser = () =>
  UserModel.create({ auth: { email: `hold-user${++seq}@x.com` }, profile: { first_name: 'Sel', last_name: 'Ler' } });

async function seedProduct(sellerId: Types.ObjectId) {
  return InventoryProductModel.create({
    product_name: `Toy ${++seq}`,
    sku: `SKU-HOLD-${seq}`,
    unit_cost: 100,
    commission_pct: 10,
    listing_submitted_by_id: String(sellerId),
    listing_submitted_by_name: 'Seller',
  });
}

type Product = Awaited<ReturnType<typeof seedProduct>>;

const seedPod = async (products: Product[]) =>
  PodModel.create({
    pod_id: `pod-hold-${++seq}`,
    pod_title: 'Dog Park Pod',
    pod_hosts_id: [(await seedUser())._id],
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    pod_date_time: new Date(Date.now() - 5 * 3600_000),
    pod_type: 'PAID',
    product_requests: products.map((p) => ({ product_id: p._id, product_name: p.product_name, quantity: 2, unit_cost: 100, total_cost: 200 })),
  });

interface Line {
  product: Product;
  qty?: number;
  window?: number;
}

/** A pod-shop order at 100 a unit; delivered `daysAgo` days ago unless `over` says otherwise. */
function seedOrder(podId: unknown, lines: Line[], daysAgo: number | null = 30, over: Record<string, unknown> = {}) {
  const items = lines.map(({ product, qty = 1, window = 7 }) => ({
    product_id: product._id,
    name: product.product_name,
    qty,
    unit_cost: 100,
    gross: 100 * qty,
    return_window_days: window,
  }));
  const total = items.reduce((sum, item) => sum + item.gross, 0);
  return ProductOrderModel.create({
    order_no: `ORD-HOLD-${++seq}`,
    buyer_id: new Types.ObjectId(),
    payment_id: new Types.ObjectId(),
    pod_id: podId,
    items_total: total,
    total,
    fulfilment_method: 'SHIP',
    fulfilment_status: daysAgo === null ? 'SHIPPED' : 'DELIVERED',
    delivered_at: daysAgo === null ? null : new Date(Date.now() - daysAgo * DAY),
    line_items: items,
    ...over,
  });
}

function seedReturn(order: Awaited<ReturnType<typeof seedOrder>>, product: Product, status: string) {
  return PodShopReturnModel.create({
    return_no: `RET-HOLD-${++seq}`,
    order_id: order._id,
    order_no: order.order_no,
    payment_id: order.payment_id,
    buyer_id: order.buyer_id,
    items: [{ product_id: product._id, qty: 1, unit_cost: 100 }],
    reason: 'Too small',
    gross: 100,
    status,
  });
}

const seedRelease = (podId: unknown, sellerId: Types.ObjectId, amount: number, batch: string | null = null) =>
  PaymentReleaseModel.create({
    release_id: `rel_hold${++seq}`,
    batch_id: batch,
    kind: 'ECOMM_PAYMENT',
    pod_id: podId,
    pod_title: 'Dog Park Pod',
    host_user_id: sellerId,
    beneficiary_name: 'Sel Ler',
    beneficiary_email: 'seller@x.com',
    amount_requested: amount,
  });

/** One seller, one product, one pod. */
async function seedStall() {
  const seller = await seedUser();
  const product = await seedProduct(seller._id);
  const pod = await seedPod([product]);
  return { seller, product, pod };
}

const balanceOf = async (userId: Types.ObjectId) => (await WalletModel.findOne({ user_id: userId }))?.balance ?? 0;
const statusOf = async (id: unknown) => (await PaymentReleaseModel.findById(id).lean().orFail()).status;

afterEach(() => jest.restoreAllMocks());

describe('a seller release waits for the return window', () => {
  it('is held while an order has not reached its buyer, and can still be rejected', async () => {
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }], null);
    const release = await seedRelease(pod._id, seller._id, 90);

    await expect(svc.review(String(release._id), APPROVE, reviewer)).rejects.toMatchObject(heldFor('has not been delivered'));
    expect(await statusOf(release._id)).toBe('PENDING');
    expect(await balanceOf(seller._id)).toBe(0);

    const rejected = await svc.review(String(release._id), { status: 'REJECTED', approval_reason: 'No' }, reviewer);
    expect(rejected.status).toBe('REJECTED');
  });

  it('is held while the window is open', async () => {
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }], 1);
    const release = await seedRelease(pod._id, seller._id, 90);

    await expect(svc.review(String(release._id), APPROVE, reviewer)).rejects.toMatchObject(heldFor('is open until'));
    expect(await balanceOf(seller._id)).toBe(0);
  });

  it('is held while a return is still open, even after the window closed', async () => {
    const { seller, product, pod } = await seedStall();
    const order = await seedOrder(pod._id, [{ product }]);
    const ret = await seedReturn(order, product, 'RECEIVED');
    const release = await seedRelease(pod._id, seller._id, 90);

    await expect(svc.review(String(release._id), APPROVE, reviewer)).rejects.toMatchObject(
      heldFor(`return ${ret.return_no} is still open`)
    );
  });

  it('pays in full once the window has closed, a rejected return included', async () => {
    const { seller, product, pod } = await seedStall();
    const order = await seedOrder(pod._id, [{ product }]);
    await seedReturn(order, product, 'REJECTED');
    const release = await seedRelease(pod._id, seller._id, 90);

    const paid = await svc.review(String(release._id), APPROVE, reviewer);

    expect(paid).toMatchObject({ status: 'APPROVED', approved_amount: 90 });
    expect(await balanceOf(seller._id)).toBe(90);
  });

  it('is not held by another seller’s goods, or by its own that cannot be returned', async () => {
    const [first, second] = [await seedUser(), await seedUser()];
    const returnable = await seedProduct(first._id);
    const final = await seedProduct(second._id);
    const pod = await seedPod([returnable, final]);
    const order = await seedOrder(pod._id, [{ product: returnable }, { product: final, window: 0 }], 1);
    await seedReturn(order, returnable, 'REQUESTED');
    const release = await seedRelease(pod._id, second._id, 90);

    await svc.review(String(release._id), APPROVE, reviewer);

    expect(await balanceOf(second._id)).toBe(90);
  });
});

describe('goods that went back are never paid for', () => {
  it('caps a release at what is left after a refunded return', async () => {
    const { seller, product, pod } = await seedStall();
    const order = await seedOrder(pod._id, [{ product, qty: 2 }]);
    await seedReturn(order, product, 'REFUNDED');
    const release = await seedRelease(pod._id, seller._id, 180);

    await expect(svc.review(String(release._id), APPROVE, reviewer)).rejects.toMatchObject(heldFor('Release at most 90.00'));
    await expect(svc.review(String(release._id), partly(90.01), reviewer)).rejects.toMatchObject(heldFor('90.00'));
    const paid = await svc.review(String(release._id), partly(90), reviewer);

    expect(paid.approved_amount).toBe(90);
    expect(await balanceOf(seller._id)).toBe(90);
  });

  it('caps a release at what is left after a cancelled order', async () => {
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }]);
    await seedOrder(pod._id, [{ product }], null, { cancelled_at: new Date(), fulfilment_status: 'CANCELLED' });
    const release = await seedRelease(pod._id, seller._id, 180);

    await expect(svc.review(String(release._id), APPROVE, reviewer)).rejects.toMatchObject(heldFor('Release at most 90.00'));
    await svc.review(String(release._id), partly(90), reviewer);

    expect(await balanceOf(seller._id)).toBe(90);
  });

  it('leaves nothing to pay when every sale was cancelled', async () => {
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }], null, { cancelled_at: new Date(), fulfilment_status: 'CANCELLED' });
    const release = await seedRelease(pod._id, seller._id, 90);

    await expect(svc.review(String(release._id), partly(1), reviewer)).rejects.toMatchObject(heldFor('Release at most 0.00'));
  });

  it('asks Finance only for the kept units when the pod is completed afterwards', async () => {
    const { seller, product, pod } = await seedStall();
    const order = await seedOrder(pod._id, [{ product, qty: 3 }]);
    await seedReturn(order, product, 'REFUNDED');
    // A stray line on a return takes nothing off anybody's sales.
    const stray = await seedProduct(seller._id);
    await seedReturn(order, stray, 'REFUNDED');
    await seedOrder(pod._id, [{ product }], null, { cancelled_at: new Date() });

    await svc.completePod({ pod_id: String(pod._id) }, admin);

    const release = await PaymentReleaseModel.findOne({ pod_id: pod._id, kind: 'ECOMM_PAYMENT' }).lean().orFail();
    expect(release).toMatchObject({ amount_requested: 180, sale_gross_amount: 200 });
  });
});

describe('approving more than one payout at once', () => {
  it('pays the rest of a request and says why the seller is still waiting', async () => {
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }], 1);
    const host = await seedUser();
    const batch = `set_hold${++seq}`;
    const held = await seedRelease(pod._id, seller._id, 90, batch);
    await PaymentReleaseModel.create({
      release_id: `rel_hold${++seq}`,
      batch_id: batch,
      kind: 'HOST_PAYMENT',
      pod_id: pod._id,
      pod_title: 'Dog Park Pod',
      host_user_id: host._id,
      beneficiary_name: 'Host',
      beneficiary_email: 'host@x.com',
      amount_requested: 500,
    });

    await expect(svc.approveGroup(batch, reviewer)).rejects.toMatchObject({
      message: expect.stringContaining(`${held.release_id}: Seller payout held`),
      extensions: { code: 'CONFLICT' },
    });

    expect(await balanceOf(host._id)).toBe(500);
    expect(await statusOf(held._id)).toBe('PENDING');
  });
});

describe('a pod settled by hand', () => {
  const settle = async (podId: unknown) => {
    const request = await svc.create(
      { kind: 'HOST_PAYMENT', amount_requested: 500, pod_id: podId, evidence_media: [{ url: 'https://cdn.test/p.jpg' }] },
      reviewer
    );
    return svc.review(request.id, APPROVE, reviewer);
  };

  it('leaves a held seller release waiting for Finance instead of auto-approving it', async () => {
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }], 1);

    const info = jest.spyOn(logs.server, 'info');
    await settle(pod._id);

    const release = await PaymentReleaseModel.findOne({ pod_id: pod._id, kind: 'ECOMM_PAYMENT' }).lean().orFail();
    expect(release.status).toBe('PENDING');
    expect(await balanceOf(seller._id)).toBe(0);
    expect(info).toHaveBeenCalledWith('paymentRelease', 'autoApprove', {
      release_id: release.release_id,
      msg: expect.stringContaining('Seller payout held'),
    });
  });

  it('still reports any other failure of the seller credit', async () => {
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }]);
    const credit = walletService.creditPodPayout.bind(walletService);
    jest.spyOn(walletService, 'creditPodPayout').mockImplementation((userId, amount, options) =>
      userId === String(seller._id) ? Promise.reject(new Error('ledger down')) : credit(userId, amount, options)
    );

    const warn = jest.spyOn(logs.server, 'warn');

    await settle(pod._id);

    expect(warn).toHaveBeenCalledWith(
      'paymentRelease',
      'paySellersWithHost',
      expect.objectContaining({ error: expect.objectContaining({ message: 'ledger down' }) })
    );
    expect(await balanceOf(seller._id)).toBe(0);
  });
});

describe('a seller hears about money only once it has been paid', () => {
  const sendWhatsapp = () =>
    jest.spyOn(whatsappService, 'send').mockResolvedValue({ status: 'SENT', reason: '', message_id: 'm-1' });

  const toldOnWhatsapp = (send: ReturnType<typeof sendWhatsapp>) =>
    send.mock.calls.map(([message]) => message).filter((message) => message.event === 'ECOMM_PAYMENT_SENT');

  const invoicesTo = (email: unknown) => (sendEmail as jest.Mock).mock.calls.filter(([mail]) => mail.to === email);

  beforeEach(() => (sendEmail as jest.Mock).mockClear());

  it('says nothing while the payout is held, then tells the seller once when it is released', async () => {
    const send = sendWhatsapp();
    const { seller, product, pod } = await seedStall();
    const order = await seedOrder(pod._id, [{ product }], 1);
    const request = await svc.create(
      { kind: 'HOST_PAYMENT', amount_requested: 500, pod_id: pod._id, evidence_media: [{ url: 'https://cdn.test/p.jpg' }] },
      reviewer
    );

    await svc.review(request.id, APPROVE, reviewer);

    expect(toldOnWhatsapp(send)).toEqual([]);
    expect(invoicesTo(seller.auth.email)).toEqual([]);

    await ProductOrderModel.updateOne({ _id: order._id }, { delivered_at: new Date(Date.now() - 30 * DAY) });
    const release = await PaymentReleaseModel.findOne({ pod_id: pod._id, kind: 'ECOMM_PAYMENT' }).lean().orFail();
    await svc.review(String(release._id), APPROVE, reviewer);

    expect(await balanceOf(seller._id)).toBe(90);
    expect(toldOnWhatsapp(send)).toEqual([expect.objectContaining({ params: expect.arrayContaining(['90.00']) })]);
    expect(invoicesTo(seller.auth.email)).toHaveLength(1);
    expect(invoicesTo(seller.auth.email)[0][0].vars).toMatchObject({ payout_amount: expect.stringContaining('90.00'), approval_type: 'FULL' });

    await expect(svc.review(String(release._id), APPROVE, reviewer)).rejects.toThrow('Only pending requests can be reviewed');
    expect(toldOnWhatsapp(send)).toHaveLength(1);
    expect(invoicesTo(seller.auth.email)).toHaveLength(1);
  });

  it('quotes what a partial release paid, with its reason, and only to that seller', async () => {
    const send = sendWhatsapp();
    const [first, second] = [await seedUser(), await seedUser()];
    const mine = await seedProduct(first._id);
    const theirs = await seedProduct(second._id);
    const pod = await seedPod([mine, theirs]);
    await seedOrder(pod._id, [{ product: mine }, { product: theirs }]);
    const release = await seedRelease(pod._id, first._id, 90);
    await seedRelease(pod._id, second._id, 90);

    await svc.review(String(release._id), partly(40), reviewer);

    expect(toldOnWhatsapp(send)).toEqual([expect.objectContaining({ params: expect.arrayContaining(['40.00']) })]);
    expect(invoicesTo(first.auth.email)[0][0].vars).toMatchObject({
      payout_amount: expect.stringContaining('40.00'),
      approval_type: 'PARTIAL',
      reason: 'Goods came back',
    });
    expect(invoicesTo(second.auth.email)).toEqual([]);
  });

  it('stays paid when the invoice cannot be sent', async () => {
    const send = sendWhatsapp();
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }]);
    const release = await seedRelease(pod._id, seller._id, 90);
    (sendEmail as jest.Mock).mockRejectedValueOnce(new Error('smtp down'));
    const warn = jest.spyOn(logs.server, 'warn');

    const paid = await svc.review(String(release._id), APPROVE, reviewer);

    expect(paid.status).toBe('APPROVED');
    expect(await balanceOf(seller._id)).toBe(90);
    expect(toldOnWhatsapp(send)).toEqual([]);
    expect(warn).toHaveBeenCalledWith('paymentRelease', 'sendSellerProductInvoice', {
      error: expect.objectContaining({ message: 'smtp down' }),
      release_id: paid.release_id,
    });
  });

  /** The host's payment as it stood when it was approved before this release of the server. */
  const seedPaidHost = async (podId: unknown) =>
    PaymentReleaseModel.create({
      release_id: `rel_hold${++seq}`,
      kind: 'HOST_PAYMENT',
      status: 'APPROVED',
      pod_id: podId,
      pod_title: 'Dog Park Pod',
      host_user_id: (await seedUser())._id,
      beneficiary_name: 'Host',
      beneficiary_email: 'host@x.com',
      amount_requested: 500,
    });

  it('does not invoice again a seller who was invoiced when the host was paid', async () => {
    const send = sendWhatsapp();
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }]);
    await seedPaidHost(pod._id);
    const release = await seedRelease(pod._id, seller._id, 90);

    await svc.review(String(release._id), APPROVE, reviewer);

    expect(await balanceOf(seller._id)).toBe(90);
    expect(invoicesTo(seller.auth.email)).toEqual([]);
    expect(toldOnWhatsapp(send)).toEqual([]);
  });

  it('invoices a request that recorded its sale, though the host was paid first', async () => {
    const send = sendWhatsapp();
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }]);
    await seedPaidHost(pod._id);
    const release = await seedRelease(pod._id, seller._id, 90);
    await PaymentReleaseModel.updateOne({ _id: release._id }, { sale_gross_amount: 100, sale_commission_amount: 10 });

    await svc.review(String(release._id), APPROVE, reviewer);

    expect(invoicesTo(seller.auth.email)).toHaveLength(1);
    expect(toldOnWhatsapp(send)).toHaveLength(1);
  });

  it('still invoices an older request whose host is only paid now', async () => {
    const send = sendWhatsapp();
    const { seller, product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }]);
    const release = await seedRelease(pod._id, seller._id, 90);
    const request = await svc.create(
      { kind: 'HOST_PAYMENT', amount_requested: 500, pod_id: pod._id, evidence_media: [{ url: 'https://cdn.test/p.jpg' }] },
      reviewer
    );

    await svc.review(request.id, APPROVE, reviewer);
    await svc.review(String(release._id), APPROVE, reviewer);

    expect(invoicesTo(seller.auth.email)).toHaveLength(1);
    expect(toldOnWhatsapp(send)).toHaveLength(1);
  });

  it('raises no seller payout for a host payment nobody is named on', async () => {
    const { product, pod } = await seedStall();
    await seedOrder(pod._id, [{ product }]);
    const request = await svc.create({
      kind: 'HOST_PAYMENT',
      amount_requested: 500,
      pod_id: pod._id,
      evidence_media: [{ url: 'https://cdn.test/p.jpg' }],
    });

    await svc.review(request.id, APPROVE);

    expect(await PaymentReleaseModel.countDocuments({ pod_id: pod._id, kind: 'ECOMM_PAYMENT' })).toBe(0);
  });
});
