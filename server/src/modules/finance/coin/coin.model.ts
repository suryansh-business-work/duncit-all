import { Schema, model, Types, type Document } from 'mongoose';
import { copiedInTransaction } from '@utils/copiedInTransaction';

export type CoinTxnType = 'CREDIT' | 'DEBIT';
/**
 * PAYMENT_REFUND returns the coins a cancelled booking was paid with, less the
 * Backouts deduction — the coin half of the cash refund.
 * REFERRAL_EARN pays the referrer, REFERRAL_SIGNUP pays the person they brought.
 * POD_FEEDBACK pays a guest for rating a pod they were marked present at — the
 * one reward earned by saying something rather than by spending anything.
 * ADMIN_GRANT / ADMIN_DEDUCT are the manual, user-specific adjustments made from
 * Loyalty > Duncit Coin > Coin Settings — the only rows a human types the amount for,
 * which is why they are the only ones that record who did it.
 * COIN_EXPIRY takes back the unspent part of a grant once its expiry date has
 * passed. Only the expiry sweep writes it (coin.expiry.ts).
 * EARN_REVOKE takes back the PAYMENT_EARN coins of a booking whose money was
 * refunded on a backout — the refunded share only, never below a zero balance.
 */
export type CoinTxnSource =
  | 'PAYMENT_EARN'
  | 'PAYMENT_REDEEM'
  | 'PAYMENT_REFUND'
  | 'REFERRAL_EARN'
  | 'REFERRAL_SIGNUP'
  | 'GIFT_CARD_REDEEM'
  | 'POD_FEEDBACK'
  | 'ADMIN_GRANT'
  | 'ADMIN_DEDUCT'
  | 'COIN_EXPIRY'
  | 'EARN_REVOKE';

/**
 * Duncit Coins are a loyalty balance, NOT withdrawable money — which is exactly
 * why they live in their own collections instead of riding the Wallet. A wallet
 * balance is paid out to a bank account (`walletService.requestWithdrawal`), so
 * a coin source added to `WalletTxnSource` would turn every reward into cash.
 */
export interface ICoinBalance extends Document {
  user_id: Types.ObjectId;
  balance: number;
  lifetime_earned: number;
  created_at: Date;
  updated_at: Date;
}

export interface ICoinTransaction extends Document {
  /** Narrowed from Document's `unknown` so serialising the id is type-safe. */
  _id: Types.ObjectId;
  user_id: Types.ObjectId;
  type: CoinTxnType;
  amount: number;
  balance_after: number;
  source: CoinTxnSource;
  reason: string;
  /** Business key of the payment that earned this row — the idempotency key. */
  payment_id: string | null;
  /** The referral that earned this row. The same job as payment_id, for the
   * other way coins are earned — one referral pays its referrer once. */
  referral_id: string | null;
  /** The backout request this refund paid back. ONE payment can be backed out
   * several times — a partial release leaves the booking alive and refundable —
   * so the payment alone cannot key a refund row the way it keys an earn. */
  backout_id: string | null;
  /** The gift card whose value became these coins. The same job as payment_id,
   * for the third way coins arrive — one card converts exactly once. */
  gift_card_id: string | null;
  /** The rating this reward paid for. A guest holds ONE opinion of a pod —
   * re-rating rewrites that same document — so its id is what keeps an edited
   * rating from being paid for all over again. */
  feedback_id: string | null;
  /** The admin who typed this adjustment, on ADMIN_GRANT / ADMIN_DEDUCT rows
   * only. A manual grant has no payment and no referral to explain it, so
   * without this the ledger cannot answer who created the coins. */
  admin_id: Types.ObjectId | null;
  /** Rate in effect when the coins were granted, so changing the setting later
   * never rewrites what a past row says the user was promised. */
  earn_pct: number;
  /** Order total the grant was computed from, so a row is auditable on its own. */
  spend_amount: number;
  /** When the unspent part of this grant lapses — the end of that day in the
   * app time zone. Fixed at grant time, like `earn_pct`, so changing the setting
   * later never shortens or stretches coins already given. Null on every debit,
   * on gift-card coins (bought, not granted) and on grants made while expiry
   * was switched off. */
  expires_at: Date | null;
  /** How much of this grant is still unspent. Carried only by rows that expire:
   * spending draws it down soonest-expiring first, and the expiry sweep takes
   * whatever is left. Rows written before expiry existed never carry it, which
   * is exactly what keeps those coins from ever lapsing. */
  remaining: number;
  created_at: Date;
}

const coinBalanceSchema = new Schema<ICoinBalance>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    balance: { type: Number, default: 0, min: 0 },
    lifetime_earned: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

const coinTxnSchema = new Schema<ICoinTransaction>(
  {
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
    amount: { type: Number, required: true, min: 0 },
    balance_after: { type: Number, required: true, min: 0 },
    source: {
      type: String,
      enum: [
        'PAYMENT_EARN',
        'PAYMENT_REDEEM',
        'PAYMENT_REFUND',
        'REFERRAL_EARN',
        'REFERRAL_SIGNUP',
        'GIFT_CARD_REDEEM',
        'POD_FEEDBACK',
        'ADMIN_GRANT',
        'ADMIN_DEDUCT',
        'COIN_EXPIRY',
        'EARN_REVOKE',
      ],
      required: true,
    },
    reason: { type: String, default: '', trim: true, maxlength: 300 },
    payment_id: { type: String, default: null },
    referral_id: { type: String, default: null },
    backout_id: { type: String, default: null },
    gift_card_id: { type: String, default: null },
    feedback_id: { type: String, default: null },
    admin_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    earn_pct: { type: Number, default: 0 },
    spend_amount: { type: Number, default: 0 },
    expires_at: { type: Date, default: null },
    remaining: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);
coinTxnSchema.index({ user_id: 1, created_at: -1 });

// The expiry sweep reads every lapsed grant that still has coins on it; a spend
// and the "next to expire" line read one member's live grants in expiry order.
// Partial on a positive remainder, so spent, expired and never-expiring rows —
// most of the ledger — sit in neither index. New indexes land via the same
// syncIndexes() boot seed (`coinIndexes` in index.ts).
coinTxnSchema.index({ expires_at: 1 }, { partialFilterExpression: { remaining: { $gt: 0 } } });
coinTxnSchema.index(
  { user_id: 1, expires_at: 1 },
  { partialFilterExpression: { remaining: { $gt: 0 } } }
);

// The admin ledger table and the month-distribution aggregate both read the
// whole collection ordered by time. The compound index above is prefixed on
// user_id, so it cannot serve a query that has no user to pin.
coinTxnSchema.index({ created_at: -1 });

// A retried checkout must neither pay the reward twice nor spend the coins
// twice. The sibling wallet ledger guards its payout with a read-then-write
// `exists()` check (wallet.service.ts), which two concurrent calls both pass —
// so this one is enforced by the database instead: a duplicate insert raises
// E11000 and the service swallows it. Keyed on source as well as payment, since
// one payment legitimately writes both a REDEEM and an EARN row. Partial,
// because rows without a payment_id are exempt.
// `backout_id` joined the key when refunds arrived. EARN and REDEEM rows leave
// it null, so (payment, EARN, null) is still one row per payment — the original
// guarantee, unchanged. A PAYMENT_REFUND row carries the backout that caused it,
// because ONE payment can be refunded SEVERAL times: a partial release leaves
// the booking alive and refundable, so keying refunds on the payment alone would
// have let the first release through and silently swallowed every one after it
// as a duplicate. This replaces the older two-field index, which only lands via
// syncIndexes() at boot (`coinIndexes` in index.ts).
coinTxnSchema.index(
  { payment_id: 1, source: 1, backout_id: 1 },
  { unique: true, partialFilterExpression: { payment_id: { $type: 'string' } } }
);

// The same guard for the other way coins are earned. Two requests racing to
// apply the same code both reach the insert — so the database decides, not a
// read-then-write check.
//
// Keyed on source as well as referral, exactly like the payment index above,
// because ONE referral now pays TWO people: the referrer (REFERRAL_EARN) and
// the person who signed up with their code (REFERRAL_SIGNUP). Keyed on the
// referral alone — as it was while only the referrer earned — the second
// credit collided with the first and the new member silently got nothing.
//
// Replacing a unique index needs the old one DROPPED, which mongoose only does
// through syncIndexes(); it runs at boot (`coinIndexes` in index.ts).
coinTxnSchema.index(
  { referral_id: 1, source: 1 },
  { unique: true, partialFilterExpression: { referral_id: { $type: 'string' } } }
);

// The same guard for the third way coins arrive: a gift card converting into
// coins. One card pays out exactly once, however many times the redeem
// mutation is retried or two holders of a shared code race — the database
// decides, not a read-then-write check. New index: lands via the same
// syncIndexes() boot seed (`coinIndexes` in index.ts).
coinTxnSchema.index(
  { gift_card_id: 1, source: 1 },
  { unique: true, partialFilterExpression: { gift_card_id: { $type: 'string' } } }
);

// The same guard for the fourth way coins arrive: rating a pod you attended.
// Submitting again EDITS the one rating a guest holds — that is what lets the
// shared feedback link reopen filled in — so without this index every re-save
// would pay the reward again, and two taps racing each other would pay it
// twice. New index: lands via the same syncIndexes() boot seed (`coinIndexes`
// in index.ts).
coinTxnSchema.index(
  { feedback_id: 1, source: 1 },
  { unique: true, partialFilterExpression: { feedback_id: { $type: 'string' } } }
);

/**
 * Every rule that decides how many coins a person is given, in one document.
 *
 * The rates used to be scattered — the earn rate sat on AppSettings (Admin > Pod
 * Settings) and the referral amount on ReferralSettings — which meant no single
 * screen could answer "what does Duncit pay out, and when". They live together
 * here because they are one policy, edited by one team, on one page.
 */
export interface ICoinSettings extends Document {
  singleton_key: string;
  /** Percent of a pod-ticket payment granted back to the buyer as coins. */
  pod_join_earn_pct: number;
  /** The same, for shop/product orders. Split from the pod rate because a
   * physical product carries a cost of goods a pod seat does not. */
  shop_earn_pct: number;
  /** Flat coins paid to BOTH sides of a referral — the referrer and the member
   * they brought. One rate, deliberately: two would let the promise drift. */
  coins_per_referral: number;
  /** Flat coins paid for rating a pod the member actually attended. Flat rather
   * than a percentage because nothing was spent — what is rewarded is the
   * answer, and every answer is worth the same. 0 turns the reward off. */
  pod_feedback_coins: number;
  /** Days a granted coin stays spendable, counted to the end of the last day
   * in the app time zone. 0 means granted coins never expire. */
  coin_expiry_days: number;
  /** Days before a member's coins expire that they are reminded, once per
   * expiry date. 0 switches the reminder off. */
  coin_expiry_reminder_days: number;
  created_at: Date;
  updated_at: Date;
}

const coinSettingsSchema = new Schema<ICoinSettings>(
  {
    singleton_key: { type: String, default: 'coin', unique: true },
    pod_join_earn_pct: { type: Number, default: 10, min: 0, max: 100 },
    shop_earn_pct: { type: Number, default: 10, min: 0, max: 100 },
    coins_per_referral: { type: Number, default: 50, min: 0 },
    pod_feedback_coins: { type: Number, default: 10, min: 0 },
    coin_expiry_days: { type: Number, default: 30, min: 0 },
    coin_expiry_reminder_days: { type: Number, default: 3, min: 0, max: 60 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

coinBalanceSchema.plugin(copiedInTransaction);
coinTxnSchema.plugin(copiedInTransaction);

export const CoinBalanceModel = model<ICoinBalance>('CoinBalance', coinBalanceSchema);
export const CoinTransactionModel = model<ICoinTransaction>('CoinTransaction', coinTxnSchema);
export const CoinSettingsModel = model<ICoinSettings>('CoinSettings', coinSettingsSchema);
