import type { ClientSession } from 'mongoose';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { withTransaction } from '@utils/mongoTransaction';
import { PaymentModel, type IPayment } from '@modules/finance/payment/payment.model';
import { creditCoinsBack, recordPaymentRefund } from '@modules/finance/payment/payment.refundRecord';
import { roundOffOf } from '@modules/finance/payment/payment.roundoff';
import { createRazorpayRefund, listRazorpayRefunds } from '@modules/finance/payment/razorpay.gateway';
import type { IOrderRefund } from './productOrder.model';
import { alertStaff } from '@services/notify/staffAlert';

/**
 * Money going back to a pod-shop buyer — for a cancelled order or a returned
 * part of one. One routine for both, so the share, the Razorpay call and the
 * ledger stamp are worked out the same way everywhere.
 *
 * The share: a pod-shop payment can carry a pod seat, several product orders,
 * a coupon and coins. Coupons and coins cut the gross (GST is inclusive), so
 * the buyer's money behind `gross` worth of goods is the same fraction of what
 * was actually charged — and of the coins they spent, which go back as coins.
 * The coupon part is a discount nobody paid, so it does not come back.
 *
 * Two steps, so a crash never loses money or gives it twice:
 *  1. {@link claimRefund} — one transaction, joined by the caller's own: the
 *     refund's amount, the coins back in the buyer's wallet and the entry in
 *     Finance › User Refund Logs, all or none, once per refund.
 *  2. {@link sendRefund} — Razorpay is asked, and its answer written down. One
 *     left without an answer is picked up again by the sweep
 *     (productOrder.refundSweep) and looked up by its receipt before anything
 *     is sent a second time.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Anything carrying a refund record: a product order or a pod-shop return. */
export interface Refundable {
  _id: unknown;
  refund: IOrderRefund;
}

/** The collection a refund record lives on, which every write to it goes through. */
export interface RefundStore {
  updateOne(
    filter: object,
    update: object,
    options?: { session?: ClientSession }
  ): PromiseLike<{ modifiedCount: number }>;
}

export interface RefundRequest {
  paymentId: unknown;
  /** Goods value being reversed, at the prices the order recorded (incl. GST). */
  gross: number;
  /** Unique per refund (order or return number) — Razorpay's receipt and our coin dedupe key. */
  receipt: string;
  reason: string;
  initiatedBy: string;
}

/** What the buyer gets back for `gross` worth of goods on this payment. */
export function refundShare(payment: IPayment, gross: number) {
  const coinsSpent = Math.max(0, Math.floor(payment.coins_redeemed ?? 0));
  // The round-off is not goods: it is taken out of the base so that all of the
  // goods is a ratio of exactly 1 — a full refund then returns every rupee
  // charged (round-off included) and every coin spent, and a part refund
  // returns its share of both.
  const before = Math.max(
    0,
    (payment.total ?? 0) + (payment.coupon_discount ?? 0) + coinsSpent - roundOffOf(payment)
  );
  const ratio = before > 0 ? Math.min(1, Math.max(0, gross) / before) : 0;
  const alreadyBack = Number(payment.metadata?.refunded_amount) || 0;
  const cashLeft = Math.max(0, round2((payment.total ?? 0) - alreadyBack));
  return {
    amount: Math.min(cashLeft, round2((payment.total ?? 0) * ratio)),
    coins: Math.floor(coinsSpent * ratio),
  };
}

const MANUAL_SUFFIX = ':MANUAL_PAYOUT';
const NO_PAYMENT: Partial<IOrderRefund> = { status: 'FAILED', error: 'The payment behind this order was not found' };

/** The captured Razorpay payment behind a payment row, or '' when it never went through Razorpay. */
function razorpayPaymentOf(payment: IPayment): string {
  if (payment.gateway !== 'RAZORPAY') return '';
  return String(payment.metadata?.razorpay_payment_id ?? '');
}

/** The given fields of a refund record, as an update of the document it lives on. */
const onRecord = (fields: Partial<IOrderRefund>) =>
  Object.fromEntries(Object.entries(fields).map(([key, value]) => [`refund.${key}`, value]));

/**
 * Start a refund, once: work out what goes back, put the coins in the buyer's
 * wallet and write the cash in Finance's log, all in one transaction — the
 * caller's own when it passes its session. False when the refund was started
 * already. The cash itself goes back with {@link sendRefund} afterwards.
 */
export async function claimRefund(
  target: Refundable,
  req: RefundRequest,
  store: RefundStore,
  joined?: ClientSession
): Promise<boolean> {
  return withTransaction(async (session) => {
    const payment = await PaymentModel.findById(req.paymentId, null, { session });
    const claim: Partial<IOrderRefund> = payment
      ? {
          ...refundShare(payment, req.gross),
          status: 'PENDING',
          initiated_by: req.initiatedBy,
          attempted_at: new Date(),
          finance_recorded: true,
        }
      : { ...NO_PAYMENT, initiated_by: req.initiatedBy };
    const claimed = await store.updateOne(
      // An order older than the refund record has none at all.
      { _id: target._id, 'refund.status': { $in: ['', null] } },
      { $set: onRecord(claim) },
      { session }
    );
    if (claimed.modifiedCount === 0) return false;
    if (payment) {
      await creditCoinsBack(payment, Number(claim.coins), `pod-shop-refund:${req.receipt}`, req.reason, session);
      await recordPaymentRefund(payment, Number(claim.amount), req.reason, req.initiatedBy, null, session);
    }
    Object.assign(target.refund, claim);
    return true;
  }, joined);
}

/** Send the Razorpay refund — or find the one an earlier try already sent. Answers its id; throws Razorpay's refusal. */
async function sendToRazorpay(
  target: Refundable,
  payment: IPayment,
  req: RefundRequest,
  rzpPaymentId: string,
  resumed: boolean
) {
  const account = (payment.metadata?.razorpay_account as string | undefined) || null;
  if (resumed) {
    // Sent once before with no answer on record — it may well exist.
    const existing = (await listRazorpayRefunds(rzpPaymentId, account)).find((r) => r.receipt === req.receipt);
    if (existing) return existing.id;
  }
  const refund = await createRazorpayRefund({
    paymentId: rzpPaymentId,
    amountPaise: Math.round(target.refund.amount * 100),
    receipt: req.receipt,
    notes: { receipt: req.receipt, reason: req.reason.slice(0, 250) },
    account,
  });
  return refund.id;
}

/**
 * Finance's log learns how the send ended: a refusal is flagged for a manual
 * payout; a send that went through clears that flag, and leaves the Razorpay
 * refund id Finance finds it by.
 */
async function tellFinance(target: Refundable, payment: IPayment, req: RefundRequest, session?: ClientSession) {
  const flagged = `${req.initiatedBy}${MANUAL_SUFFIX}`;
  const refused = target.refund.status === 'FAILED';
  await PaymentModel.updateOne(
    { _id: payment._id, 'metadata.refund_initiated_by': refused ? req.initiatedBy : flagged },
    { $set: { 'metadata.refund_initiated_by': refused ? flagged : req.initiatedBy } },
    { session }
  );
  if (!target.refund.razorpay_refund_id) return;
  await PaymentModel.updateOne(
    { _id: payment._id },
    { $addToSet: { 'metadata.razorpay_refund_ids': target.refund.razorpay_refund_id } },
    { session }
  );
}

/** What asking Razorpay came to: accepted, refused, or nothing to send at all. */
async function outcomeOf(
  target: Refundable,
  payment: IPayment,
  req: RefundRequest,
  resumed: boolean
): Promise<Partial<IOrderRefund>> {
  const rzpPaymentId = razorpayPaymentOf(payment);
  if (target.refund.amount <= 0 || !rzpPaymentId) return { status: 'RECORDED', refunded_at: new Date() };
  try {
    const id = await sendToRazorpay(target, payment, req, rzpPaymentId, resumed);
    return { status: 'PROCESSED', razorpay_refund_id: id, error: '', refunded_at: new Date() };
  } catch (error) {
    logs.server.error('productOrder', 'sendRefund', { error, receipt: req.receipt, amount: target.refund.amount });
    return { status: 'FAILED', error: (error as Error).message };
  }
}

/**
 * Send a claimed refund. Never throws for a gateway refusal: the refund is left
 * FAILED with Razorpay's reason (and flagged to Finance), so a cancellation is
 * never half-done because the gateway said no. `resumed` — an earlier try may
 * have reached Razorpay, so it is looked for there first.
 */
export async function sendRefund(
  target: Refundable,
  req: RefundRequest,
  store: RefundStore,
  resumed = false
): Promise<IOrderRefund> {
  if (target.refund.status !== 'PENDING') return target.refund;
  const payment = await PaymentModel.findById(req.paymentId);
  if (!payment) {
    await store.updateOne({ _id: target._id }, { $set: onRecord(NO_PAYMENT) });
    return Object.assign(target.refund, NO_PAYMENT);
  }
  const outcome = await outcomeOf(target, payment, req, resumed);
  Object.assign(target.refund, outcome);
  await withTransaction(async (session) => {
    await store.updateOne({ _id: target._id }, { $set: onRecord(outcome) }, { session });
    await tellFinance(target, payment, req, session);
  });
  // A refused refund leaves a buyer short of money until somebody retries
  // it, and the FAILED flag on the row was the only trace.
  if (outcome.status === 'FAILED') {
    await alertStaff({
      desk: 'FINANCE',
      title: `Refund failed: ${req.receipt}`,
      lines: [
        `Amount: ${target.refund.amount}`,
        `Gateway said: ${target.refund.error}`,
        'Retry it from the order in the Finance console.',
      ],
      refusedRefund: {
        entityId: String(payment._id),
        reference: req.receipt,
        path: `/payment-logs/${String(payment._id)}`,
        amount: target.refund.amount,
        reason: target.refund.error,
        name: payment.user_name,
      },
    });
  }
  logs.server.info('productOrder', 'refund', {
    receipt: req.receipt,
    status: target.refund.status,
    amount: target.refund.amount,
    coins: target.refund.coins,
    razorpay_refund_id: target.refund.razorpay_refund_id,
    initiated_by: req.initiatedBy,
  });
  return target.refund;
}

/**
 * How long a refund sent to Razorpay can still be on the wire. `outboundFetch`
 * sets no timeout of its own, so undici's defaults bound one call: two 10s
 * connect attempts, then up to 300s for the headers and 300s for the body. A
 * PENDING refund whose last attempt is older than this is not in flight — it
 * was left behind by a crash.
 */
export const IN_FLIGHT_MS = 15 * 60_000;

/**
 * Try again a refund Razorpay refused, or one a crash left PENDING — an
 * operator's button, and the sweep. A PENDING refund still inside
 * {@link IN_FLIGHT_MS} may be on its way to Razorpay right now, and resending it
 * would refund the buyer twice, so it is refused. The claim is one conditional
 * write that also restamps `attempted_at`: of two retries at once only one can
 * win, and the winner's fresh stamp keeps a third from treating it as abandoned.
 */
export async function retryRefund(target: Refundable, req: RefundRequest, store: RefundStore): Promise<IOrderRefund> {
  if (target.refund.status !== 'FAILED' && target.refund.status !== 'PENDING') return target.refund;
  const now = new Date();
  const claimed = await store.updateOne(
    {
      _id: target._id,
      $or: [
        { 'refund.status': 'FAILED' },
        { 'refund.status': 'PENDING', 'refund.attempted_at': { $lt: new Date(now.getTime() - IN_FLIGHT_MS) } },
      ],
    },
    { $set: { 'refund.status': 'PENDING', 'refund.attempted_at': now } }
  );
  if (claimed.modifiedCount === 0) {
    logs.server.warn('productOrder', 'retryRefund', { receipt: req.receipt, status: target.refund.status });
    throw new GraphQLError('This refund may still be on its way to Razorpay. Reload and try again in a few minutes.', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  Object.assign(target.refund, { status: 'PENDING', attempted_at: now });
  return sendRefund(target, req, store, true);
}
