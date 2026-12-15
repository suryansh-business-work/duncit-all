jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));

import { Types } from 'mongoose';
import { computePodSettlement, collectedSplitForPod } from '../../settlement.service';
import { paymentReleaseService } from '../../paymentRelease.service';
import { PaymentReleaseModel } from '../../paymentRelease.model';
import { breakdownService } from '../../breakdown.service';
import { getFinanceSettings } from '../../finance.model';
import { effectiveGstPct } from '../../gstRegistration';
import { coinPayoutConversionService } from '@modules/finance/coin/coin.payoutConversion.service';
import { coinResolvers } from '@modules/finance/coin/coin.resolver';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PodMemberModel } from '@modules/pods/podMember/podMember.model';
import { TicketModel } from '@modules/pods/ticket/ticket.model';
import { UserModel } from '@modules/access/user/user.model';
import { makeContext } from '@test/harness';

/**
 * Duncit Coins are Duncit's to pay for. A booking paid partly in coins settles
 * exactly as if it had been paid in full cash, and the coins converted are
 * frozen on the host release, where Loyalty › Payout Conversions reads them.
 */

let seq = 0;

async function seedHost() {
  seq += 1;
  return UserModel.create({
    auth: { email: `coin-host${seq}@x.com` },
    profile: { first_name: 'Asha', last_name: 'Host' },
    finance: { host_commission_pct: 10 },
  });
}

/** A virtual (no venue) paid pod that has already run. */
async function seedPod(hostId: Types.ObjectId) {
  seq += 1;
  return PodModel.create({
    pod_id: `coin-pod-${seq}`,
    pod_title: `Coin Pod ${seq}`,
    pod_hosts_id: [hostId],
    club_id: new Types.ObjectId(),
    pod_description: 'desc',
    pod_date_time: new Date(Date.now() - 5 * 3_600_000),
    pod_type: 'PAID',
  });
}

/** A booking that paid `total` in cash and `coins` in Duncit Coins, its guest scanned in unless `attended` is false. */
async function seedBooking(podId: Types.ObjectId, total: number, coins = 0, attended = true, metadata: object = {}) {
  seq += 1;
  const payment = await PaymentModel.create({
    payment_id: `coin-pay-${seq}`,
    user_id: new Types.ObjectId(),
    user_name: 'Buyer',
    user_email: 'buyer@x.com',
    subtotal: total,
    total,
    coins_redeemed: coins,
    gst_pct: effectiveGstPct(await getFinanceSettings()),
    status: 'SUCCESS',
    pod_id: podId,
    metadata,
  });
  const member = await PodMemberModel.create({ pod_id: podId, user_id: payment.user_id, status: 'JOINED', payment_id: payment._id });
  if (attended) await checkIn(podId, member._id, payment.user_id);
  return payment;
}

async function checkIn(podId: Types.ObjectId, memberId: Types.ObjectId, userId: Types.ObjectId) {
  seq += 1;
  await TicketModel.create({
    ticket_code: `T-COIN-${seq}`,
    membership_id: memberId,
    pod_id: podId,
    user_id: userId,
    status: 'CHECKED_IN',
    checked_in_at: new Date(),
  });
}

/** One row in the coin ledger, against a payment. */
const ledgerRow = (paymentId: string, source: 'PAYMENT_REFUND' | 'PAYMENT_EARN', amount: number, backoutId: string | null = null) =>
  CoinTransactionModel.create({
    user_id: new Types.ObjectId(),
    type: 'CREDIT',
    amount,
    balance_after: amount,
    source,
    payment_id: paymentId,
    backout_id: backoutId,
  });

describe('Duncit Coins settle like cash, funded by Duncit', () => {
  it('pays the host of a pod paid partly in coins exactly what an all-cash pod pays', async () => {
    const host = await seedHost();
    const withCoins = await seedPod(host._id);
    const allCash = await seedPod(host._id);
    // ₹3000 of tickets: ₹1000 of it in coins on one pod, all cash on the other.
    await seedBooking(withCoins._id, 2000, 1000);
    await seedBooking(allCash._id, 3000);

    const coins = await computePodSettlement(String(withCoins._id), 0);
    const cash = await computePodSettlement(String(allCash._id), 0);

    expect(coins.attended_total).toBe(3000);
    expect(coins.collected_total).toBe(3000);
    expect(coins.coins_converted).toBe(1000);
    expect(cash.coins_converted).toBe(0);
    expect(coins.waterfall).toEqual(cash.waterfall);
    expect(coins.host_payout_amount).toBe(cash.host_payout_amount);
    expect(coins.host_payout_amount).toBeGreaterThan(0);
  });

  it('nets out the coins credited back on a backout, and no other ledger row', async () => {
    const host = await seedHost();
    const pod = await seedPod(host._id);
    // One seat of three released: ₹900 cash and 450 coins went back.
    const payment = await seedBooking(pod._id, 2000, 1000, true, { refunded_amount: 900 });
    await ledgerRow(payment.payment_id, 'PAYMENT_REFUND', 450, 'backout-1');
    // Neither a reward on this payment nor a refund on another one moves the pod.
    await ledgerRow(payment.payment_id, 'PAYMENT_EARN', 30);
    await ledgerRow('some-other-payment', 'PAYMENT_REFUND', 999, 'backout-2');

    expect(await collectedSplitForPod(pod._id)).toEqual({ total: 1650, coins: 550 });
    const settlement = await computePodSettlement(String(pod._id), 0);
    expect(settlement.coins_converted).toBe(550);
  });

  it('converts only the coins of guests who came, and counts a scanned-in guest without a payment as nothing', async () => {
    const host = await seedHost();
    const pod = await seedPod(host._id);
    await seedBooking(pod._id, 500, 500); // came
    await seedBooking(pod._id, 300, 700, false); // no-show
    // A guest on the roster with no payment behind them (comped), scanned in.
    const comped = await PodMemberModel.create({ pod_id: pod._id, user_id: new Types.ObjectId(), status: 'JOINED' });
    await checkIn(pod._id, comped._id, comped.user_id);

    const settlement = await computePodSettlement(String(pod._id), 0);
    expect(settlement.attended_total).toBe(1000);
    expect(settlement.coins_converted).toBe(500);
    expect(settlement.collected_total).toBe(2000);
    expect(settlement.attendees.find((row) => row.membership_id === String(comped._id))?.amount).toBe(0);
    expect(await collectedSplitForPod(pod._id)).toEqual({ total: 2000, coins: 1200 });
  });

  it('states the coins inside the live collected total on the pod finance breakdown', async () => {
    const host = await seedHost();
    const pod = await seedPod(host._id);
    await seedBooking(pod._id, 2000, 1000);

    const view = await breakdownService.podFinanceBreakdown(String(pod._id));
    expect(view.collected_total).toBe(3000);
    expect(view.coins_redeemed_total).toBe(1000);
    expect(view.coins_converted_total).toBe(1000);
    expect(view.waterfall.amount).toBe(3000);
  });

  it('freezes the coins converted on the host release at completion', async () => {
    const host = await seedHost();
    const pod = await seedPod(host._id);
    await seedBooking(pod._id, 2000, 1000);

    const result = await paymentReleaseService.completePod(
      { pod_id: String(pod._id), venue_bill_amount: 0, evidence_media: [{ url: 'https://x.com/p.jpg' }] },
      { id: String(host._id), isAdmin: false }
    );
    const hostRelease = result.releases.find((r) => r.kind === 'HOST_PAYMENT');
    expect(hostRelease?.breakdown?.coins_converted).toBe(1000);
    expect(hostRelease?.breakdown?.attended_total).toBe(3000);

    const [mine] = await paymentReleaseService.listMine(String(host._id));
    expect(mine.breakdown?.coins_converted).toBe(1000);

    const page = await coinPayoutConversionService.table();
    expect(page.total).toBe(1);
    expect(page.rows[0]).toMatchObject({
      pod_title: pod.pod_title,
      host_user_id: String(host._id),
      host_name: 'Asha Host',
      coins_converted: 1000,
      attended_total: 3000,
      status: 'PENDING',
      reviewed_at: null,
    });
  });

  it('reads a release written before coins were converted as converting none', async () => {
    const host = await seedHost();
    const release = await seedRelease({ host_user_id: host._id, coins: 0 });
    await PaymentReleaseModel.collection.updateOne({ _id: release._id }, { $set: { 'breakdown.coins_converted': null } });

    const [mine] = await paymentReleaseService.listMine(String(host._id));
    expect(mine.breakdown?.coins_converted).toBe(0);
  });
});

let releaseSeq = 0;

/** A completed pod's release, with what its payout converted. */
function seedRelease(over: {
  kind?: 'HOST_PAYMENT' | 'VENUE_BILLING';
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
  coins: number;
  host_user_id?: Types.ObjectId | null;
  title?: string;
  requested_at?: Date;
}) {
  releaseSeq += 1;
  const approved = over.status === 'APPROVED';
  return PaymentReleaseModel.create({
    release_id: `rel-coin-${releaseSeq}`,
    batch_id: `set_coin${releaseSeq}`,
    kind: over.kind ?? 'HOST_PAYMENT',
    status: over.status ?? 'PENDING',
    pod_id: new Types.ObjectId(),
    pod_title: over.title ?? `Pod ${releaseSeq}`,
    host_user_id: over.host_user_id === undefined ? new Types.ObjectId() : over.host_user_id,
    beneficiary_name: `Host ${releaseSeq}`,
    beneficiary_email: `host${releaseSeq}@x.com`,
    amount_requested: 700,
    requested_at: over.requested_at ?? new Date(),
    reviewed_at: approved ? new Date() : null,
    breakdown: { version: 2, attended_total: 1000, coins_converted: over.coins },
  });
}

describe('Loyalty › Duncit Coin › Payout Conversions', () => {
  it('lists each completed pod once, newest first, and only when its payout converted coins', async () => {
    const day = 86_400_000;
    const paid = await seedRelease({ status: 'APPROVED', coins: 250, title: 'Paid pod', requested_at: new Date(Date.now() - 2 * day) });
    const waiting = await seedRelease({ coins: 100, title: 'Waiting pod', host_user_id: null, requested_at: new Date(Date.now() - day) });
    await seedRelease({ status: 'REJECTED', coins: 40, title: 'Rejected pod', requested_at: new Date(Date.now() - 3 * day) });
    // The venue release carries the same frozen figure; a pod without coins converts nothing.
    await seedRelease({ kind: 'VENUE_BILLING', coins: 100 });
    await seedRelease({ coins: 0, title: 'Cash pod' });

    const page = await coinPayoutConversionService.table();
    expect(page.total).toBe(3);
    expect(page.rows.map((row) => row.pod_title)).toEqual(['Waiting pod', 'Paid pod', 'Rejected pod']);
    expect(page.rows[0]).toMatchObject({ id: String(waiting._id), host_user_id: null, coins_converted: 100, host_payout: 700 });
    expect(page.rows[1]).toMatchObject({ id: String(paid._id), status: 'APPROVED', batch_id: paid.batch_id });
    expect(page.rows[1].reviewed_at).toEqual(expect.any(String));

    const filtered = await coinPayoutConversionService.table({
      filters: [{ field: 'coins_converted', op: 'gte', value: '200' }],
    });
    expect(filtered.rows.map((row) => row.pod_title)).toEqual(['Paid pod']);
    const byHost = await coinPayoutConversionService.table({ search: 'Waiting', sort_by: 'host_payout', sort_dir: 'asc' });
    expect(byHost.rows.map((row) => row.pod_title)).toEqual(['Waiting pod']);
  });

  it('adds up what Duncit funded on paid payouts and on payouts still waiting, never a rejected one', async () => {
    await seedRelease({ status: 'APPROVED', coins: 250.5 });
    await seedRelease({ status: 'APPROVED', coins: 100 });
    await seedRelease({ coins: 60 });
    await seedRelease({ status: 'REJECTED', coins: 1000 });
    await seedRelease({ kind: 'VENUE_BILLING', status: 'APPROVED', coins: 500 });

    expect(await coinPayoutConversionService.stats()).toEqual({
      converted_paid: 350.5,
      converted_pending: 60,
      pods_paid: 2,
      pods_pending: 1,
      currency_symbol: (await getFinanceSettings()).currency_symbol,
    });
  });

  it('reads zero before any pod converted a coin', async () => {
    expect(await coinPayoutConversionService.stats()).toMatchObject({
      converted_paid: 0,
      converted_pending: 0,
      pods_paid: 0,
      pods_pending: 0,
    });
  });

  it('opens both reads to the Loyalty seats only', async () => {
    await seedRelease({ status: 'APPROVED', coins: 80 });
    const member = makeContext({ roles: ['USER'] });
    const loyalty = makeContext({ roles: ['LOYALTY_MANAGER'] });
    const { Query } = coinResolvers;

    await expect(Query.coinPayoutConversionsTable(null, {}, member)).rejects.toThrow();
    await expect(Query.coinPayoutConversionStats(null, {}, member)).rejects.toThrow();
    await expect(Query.coinPayoutConversionsTable(null, {}, loyalty)).resolves.toMatchObject({ total: 1 });
    await expect(Query.coinPayoutConversionStats(null, {}, loyalty)).resolves.toMatchObject({ converted_paid: 80, pods_paid: 1 });
  });
});
