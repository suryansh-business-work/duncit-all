import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { PLAN_LOG } from './venuePlan.constants';
import { termAfter } from './venuePlan.math';
import { VenuePlanHoldingModel, VenuePlanPurchaseModel, type IVenuePlanPurchase } from './venuePlan.model';

/**
 * Turning received money into a running plan. The purchase is marked PAID
 * (once, guarded by its PENDING status), then the venue's plan is changed
 * (once, guarded by the purchase id on it). A crash between the two leaves a
 * PAID purchase with no `applied_at`, which the sweep finishes.
 */

const ATTEMPTS = 5;

/** The venue's plan row, made on first need. */
export const holdingOf = (venueId: Types.ObjectId) =>
  VenuePlanHoldingModel.findOneAndUpdate(
    { venue_id: venueId },
    { $setOnInsert: { venue_id: venueId } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  )
    .lean()
    .orFail();

const settle = (id: Types.ObjectId, values: Partial<IVenuePlanPurchase>) =>
  VenuePlanPurchaseModel.findByIdAndUpdate(id, { $set: values }, { new: true }).orFail();

/** Give a paid purchase's year to its venue. Safe to run any number of times. */
export async function applyPurchase(purchase: IVenuePlanPurchase, now = new Date()): Promise<IVenuePlanPurchase> {
  const ids = { purchaseId: purchase._id.toHexString(), venueId: purchase.venue_id.toHexString() };
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const held = await holdingOf(purchase.venue_id);
    if (held.applied_purchase_ids.some((id) => id.equals(purchase._id))) {
      return settle(purchase._id, { applied_at: now, starts_at: held.starts_at, ends_at: held.ends_at });
    }
    const term = termAfter(held, purchase.plan, purchase.price_paise, now);
    if (!term) {
      logs.server.error(PLAN_LOG, 'review', { ...ids, msg: 'paid for a plan below the one running; a person must decide' });
      return settle(purchase._id, { status: 'REVIEW' });
    }
    const changed = await VenuePlanHoldingModel.updateOne(
      { _id: held._id, version: held.version },
      { $set: { ...term, requested_plan: null }, $push: { applied_purchase_ids: purchase._id }, $inc: { version: 1 } }
    );
    if (changed.modifiedCount === 1) {
      logs.server.info(PLAN_LOG, 'started', { ...ids, plan: term.plan, endsAt: term.ends_at.toISOString() });
      return settle(purchase._id, { applied_at: now, starts_at: term.starts_at, ends_at: term.ends_at });
    }
  }
  // Other payments kept winning the write. The purchase stays PAID and the sweep applies it.
  logs.server.warn(PLAN_LOG, 'apply', { ...ids, msg: 'plan row busy, left for the sweep' });
  return purchase;
}

/** Mark an online purchase paid, once, and start its plan. */
export async function markPurchasePaid(purchase: IVenuePlanPurchase, razorpayPaymentId: string): Promise<IVenuePlanPurchase> {
  const now = new Date();
  const paid = await VenuePlanPurchaseModel.findOneAndUpdate(
    { _id: purchase._id, status: 'PENDING' },
    { $set: { status: 'PAID', razorpay_payment_id: razorpayPaymentId, paid_at: now } },
    { new: true }
  );
  if (paid) return applyPurchase(paid, now);
  return VenuePlanPurchaseModel.findById(purchase._id).orFail();
}
