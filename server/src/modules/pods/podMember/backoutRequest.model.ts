import { Schema, model, Types, type Document } from 'mongoose';
import { copiedInTransaction } from '@utils/copiedInTransaction';

/**
 * One record per "Confirm Backout" — the unit the Finance portal's Backout
 * Refunds page lists. Requests are immutable audit rows: status moves
 * IN_PROCESS → CANCELLED (user kept their spot) or IN_PROCESS → SPOT_FILLED
 * (a replacement booked the released seat; refund becomes eligible), and every
 * transition is appended to the `events` timeline — events are never edited
 * or removed.
 */
export type BackoutStatus = 'IN_PROCESS' | 'CANCELLED' | 'SPOT_FILLED';
export const BACKOUT_STATUSES: BackoutStatus[] = ['IN_PROCESS', 'CANCELLED', 'SPOT_FILLED'];

export interface IBackoutEvent {
  status: BackoutStatus;
  /** The user's backout-attempt count for this pod when the event happened. */
  backout_count: number;
  at: Date;
}

export interface IBackoutRequest extends Document {
  /** Permanent, globally unique human-readable id (DUN-BKO-000001). */
  backout_no: string;
  pod_id: Types.ObjectId;
  user_id: Types.ObjectId;
  member_id: Types.ObjectId;
  payment_id: Types.ObjectId | null;
  /** 1-based backout attempt for this user+pod (each request = one attempt). */
  attempt_no: number;
  /**
   * Seats this request releases. A booking can cover several people and a buyer
   * may only need to give some of them back, so the request — not the
   * membership — is the unit of release: the refund, the "spot filled" trigger
   * and the Finance row are all per-request.
   */
  seats: number;
  /**
   * Seats the booking held BEFORE this request. `seats < seats_before` is a
   * PARTIAL backout: the member is still going, with fewer seats. Stored rather
   * than derived because the membership keeps changing and these rows are
   * immutable audit.
   */
  seats_before: number;
  status: BackoutStatus;
  /**
   * The member whose join closed this request (set once, with SPOT_FILLED).
   * Null on CANCELLED/IN_PROCESS requests and on any request filled before
   * this was recorded — Finance renders those as "—".
   */
  replacement_user_id: Types.ObjectId | null;
  /** Refund snapshot taken at request time (what the user was shown). */
  payment_amount: number | null;
  deduction_pct: number;
  refund_amount: number | null;
  /** Duncit Coins this release's share of the booking was paid with, BEFORE the
   * deduction — the coin twin of `payment_amount`. */
  coins_paid: number;
  /** Coins actually handed back, after the same Backouts deduction the cash
   * refund takes. Stored rather than derived so the number the member was shown
   * is the number the ledger later credits, even if the rate changes meanwhile. */
  coins_refunded: number;
  /** Duncit Coins the booking EARNED on this release's share of the ticket
   * money, before the deduction — what the purchase reward paid for these seats. */
  coins_earned_share: number;
  /** Coins to take back on refund: the earned share less the same Backouts
   * deduction, because the deducted part of the payment is kept and the coins
   * earned on it stay earned. Frozen with the rest of the snapshot. */
  coins_to_revoke: number;
  /** Coins actually taken back — less than `coins_to_revoke` only when the
   * member had already spent them and the balance could not cover it. */
  coins_revoked: number;
  /**
   * Each way the booking was paid is refunded on its own: Finance actions the
   * gateway money, the coins and the earned-coin revocation separately, so each
   * part carries its own stamp. Null on requests refunded before the split —
   * `refund_processed_at` alone settled every part of those.
   */
  cash_refund_processed_at: Date | null;
  coins_refund_processed_at: Date | null;
  earn_revoke_processed_at: Date | null;
  /** Set once EVERY part of the refund is processed — one refund per request. */
  refund_processed_at: Date | null;
  /** When the refund must be paid by, set as the spot is refilled. Null while nothing is owed. */
  refund_due_at: Date | null;
  /** When Finance was reminded that it falls due: once per request. */
  refund_due_alerted_at: Date | null;
  events: IBackoutEvent[];
  created_at: Date;
  updated_at: Date;
}

const backoutEventSchema = new Schema<IBackoutEvent>(
  {
    status: { type: String, enum: BACKOUT_STATUSES, required: true },
    backout_count: { type: Number, required: true },
    at: { type: Date, required: true },
  },
  { _id: false }
);

const backoutRequestSchema = new Schema<IBackoutRequest>(
  {
    backout_no: { type: String, required: true, unique: true },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', required: true, index: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    member_id: { type: Schema.Types.ObjectId, ref: 'PodMember', required: true, index: true },
    payment_id: { type: Schema.Types.ObjectId, ref: 'Payment', default: null },
    attempt_no: { type: Number, required: true, min: 1 },
    // Every request written before partial backout existed released the whole
    // booking, and every one of those bookings was a single seat.
    seats: { type: Number, default: 1, min: 1 },
    seats_before: { type: Number, default: 1, min: 1 },
    status: { type: String, enum: BACKOUT_STATUSES, default: 'IN_PROCESS', index: true },
    replacement_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    payment_amount: { type: Number, default: null },
    deduction_pct: { type: Number, default: 0 },
    refund_amount: { type: Number, default: null },
    coins_paid: { type: Number, default: 0, min: 0 },
    coins_refunded: { type: Number, default: 0, min: 0 },
    coins_earned_share: { type: Number, default: 0, min: 0 },
    coins_to_revoke: { type: Number, default: 0, min: 0 },
    coins_revoked: { type: Number, default: 0, min: 0 },
    cash_refund_processed_at: { type: Date, default: null },
    coins_refund_processed_at: { type: Date, default: null },
    earn_revoke_processed_at: { type: Date, default: null },
    refund_processed_at: { type: Date, default: null },
    refund_due_at: { type: Date, default: null },
    refund_due_alerted_at: { type: Date, default: null },
    events: { type: [backoutEventSchema], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);
backoutRequestSchema.plugin(copiedInTransaction);

// Attempt counting + "oldest in-process request for a pod" lookups.
backoutRequestSchema.index({ pod_id: 1, user_id: 1, created_at: -1 });
backoutRequestSchema.index({ pod_id: 1, status: 1, created_at: 1 });

export const BackoutRequestModel = model<IBackoutRequest>('BackoutRequest', backoutRequestSchema);

// Atomic sequential counter for backout ids (pattern: MeetingRequestCounter).
interface IBackoutCounter extends Document {
  singleton_key: string;
  seq: number;
}

const backoutCounterSchema = new Schema<IBackoutCounter>({
  singleton_key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

export const BackoutCounterModel = model<IBackoutCounter>('BackoutRequestCounter', backoutCounterSchema);

/** Next globally unique backout id, e.g. `DUN-BKO-000001` — never reused. */
export async function nextBackoutNo(): Promise<string> {
  const doc = await BackoutCounterModel.findOneAndUpdate(
    { singleton_key: 'backout_request' },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return `DUN-BKO-${String(doc.seq).padStart(6, '0')}`;
}
