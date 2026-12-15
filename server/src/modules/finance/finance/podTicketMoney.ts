import { Types } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { roundOffOf } from '@modules/finance/payment/payment.roundoff';
import { CoinTransactionModel } from '@modules/finance/coin/coin.model';
import { addOnMoneyOf } from '@modules/venues/venueRental/rentalLines';

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const positive = (n: unknown) => Math.max(0, Number(n) || 0);

/** The fields of a payment the ticket-money rule reads. */
export interface TicketMoneySource {
  total?: number | null;
  round_off?: number | null;
  coins_redeemed?: number | null;
  metadata?: unknown;
}

/** One booking's ticket money, by what paid it. */
export interface TicketMoneySplit {
  /** Rupees the buyer paid in cash and still holds a seat for. */
  cash: number;
  /** Duncit Coins the buyer spent on those tickets and did not get back — each
   * worth ₹1. Duncit funds them: they settle exactly like the cash beside them. */
  coins: number;
  /** cash + coins: what the pod is settled on for this booking. */
  total: number;
}

/**
 * The pod-settlement share of one payment, split into the cash and the Duncit
 * Coins that paid for its tickets.
 *
 * Duncit Coins are Duncit's loyalty programme, so Duncit — never the host or the
 * venue — pays for them. At checkout they cut the bill like a coupon; at payout
 * every coin still spent on the tickets is converted back at ₹1 and settles like
 * the cash beside it. A booking paid partly in coins settles exactly as if it
 * had been paid in full.
 *
 * Both halves net out the same things:
 * - product add-ons and rented items (metadata.product_cost_total /
 *   rental_total) settle to sellers outside the pod. They are taken off the cash
 *   first, so coins only count once the cash has run out;
 * - money handed back on a backout: the cash refund (metadata.refunded_amount)
 *   and the coins credited back (`coinsRefunded`, from the coin ledger);
 * - the round-off, which is Duncit's and never the pod's — only the share still
 *   held after a part refund is taken off.
 *
 * `total` is already net of the member's Smart Incentive, so that discount stays
 * host-funded by construction — never add `smart_incentive_amount` back here.
 */
export function ticketMoneySplit(p: TicketMoneySource, coinsRefunded = 0): TicketMoneySplit {
  const products = addOnMoneyOf(p.metadata);
  const meta = (p.metadata ?? {}) as { refunded_amount?: unknown };
  const cashRefunded = positive(meta.refunded_amount);
  const roundOff = roundOffOf(p);
  const coinsSpent = positive(p.coins_redeemed);
  const coinsBack = Math.min(coinsSpent, positive(coinsRefunded));

  const cash = heldAfterRoundOff(positive(p.total) - products, cashRefunded, roundOff);
  const all = heldAfterRoundOff(positive(p.total) + coinsSpent - products, cashRefunded + coinsBack, roundOff);
  const coins = round2(Math.max(0, all - cash));
  return { cash, coins, total: round2(cash + coins) };
}

/** What is still held of `paid` once `refunded` went back, less the share of
 * the round-off that comes with it. */
function heldAfterRoundOff(paid: number, refunded: number, roundOff: number): number {
  const kept = Math.max(0, paid - refunded);
  const share = paid > 0 ? (roundOff * kept) / paid : 0;
  return round2(Math.max(0, kept - share));
}

/** A pod's successful payment, with the coins its buyer has been given back. */
export interface PodTicketPayment {
  _id: Types.ObjectId;
  payment_id: string;
  total?: number | null;
  round_off?: number | null;
  coins_redeemed?: number | null;
  gst_pct?: number | null;
  metadata?: unknown;
  /** Coins credited back on this payment (PAYMENT_REFUND rows in the ledger). */
  coins_refunded: number;
}

/**
 * Every SUCCESS payment of a pod, each with the coins its buyer got back.
 *
 * The coin refunds live only in the coin ledger (a backout's COINS part writes a
 * PAYMENT_REFUND row keyed on the payment), so they are read in one grouped query
 * — and only when one of the payments spent coins at all.
 */
export async function podTicketPayments(podId: string | Types.ObjectId): Promise<PodTicketPayment[]> {
  const payments = await PaymentModel.find({ pod_id: new Types.ObjectId(String(podId)), status: 'SUCCESS' })
    .select('_id payment_id total round_off coins_redeemed gst_pct metadata')
    .lean<Omit<PodTicketPayment, 'coins_refunded'>[]>();

  const spentCoins = payments.filter((p) => positive(p.coins_redeemed) > 0).map((p) => p.payment_id);
  const refunded = new Map<string, number>();
  if (spentCoins.length > 0) {
    const rows = await CoinTransactionModel.aggregate<{ _id: string; coins: number }>([
      { $match: { payment_id: { $in: spentCoins }, source: 'PAYMENT_REFUND', type: 'CREDIT' } },
      { $group: { _id: '$payment_id', coins: { $sum: '$amount' } } },
    ]);
    for (const row of rows) refunded.set(String(row._id), positive(row.coins));
  }
  return payments.map((p) => ({ ...p, coins_refunded: refunded.get(p.payment_id) ?? 0 }));
}

/** One payment's split, with its own ledger refunds applied. */
export const ticketMoneyOfPayment = (p: PodTicketPayment): TicketMoneySplit => ticketMoneySplit(p, p.coins_refunded);
