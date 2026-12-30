import { Types } from 'mongoose';
import { coinService } from '@modules/finance/coin/coin.service';
import { paymentReleaseService } from '@modules/finance/finance/paymentRelease.service';
import { giftcardService } from '@modules/finance/giftcard/giftcard.service';
import { paymentService } from '@modules/finance/payment/payment.service';
import { PAYMENT_FIGURES, paymentFiguresInMongo, type PaymentAgg } from '@modules/finance/payment/payment.userSummary.service';
import { walletService } from '@modules/finance/wallet/wallet.service';
import type { Fact, ShadowRead } from '@services/financeDb/financeDb.shadow';
import { toPaise } from '@utils/money';

/**
 * The money questions of the apps and the Finance console, each with the same
 * question to PostgreSQL. When one of them is answered from PostgreSQL one day,
 * this is the proof that nobody will see a different number.
 */
type AnswerOf<Ask extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<Ask>>;

/** The wallet and coin movements share one table. */
const movements = (account: string) => `
  SELECT e.id, e.direction AS type, e.event_type AS source, coalesce(e.reason, '') AS reason, e.amount_minor AS amount, e.balance_after_minor AS balance_after,
         e.pod_id, e.payment_id, coalesce(e.earn_pct, 0)::float8 AS earn_pct, coalesce(e.spend_paise, 0) AS spent, l.expires_at, e.occurred_at AS created_at
  FROM finance.journal_entry e LEFT JOIN finance.coin_lot l ON l.id = e.id
  WHERE e.account_id = 'USER:' || $1 || ':${account}' ORDER BY e.occurred_at DESC LIMIT 200`;

type Withdrawals = AnswerOf<typeof walletService.listAllWithdrawals>;
const withdrawalFacts = (rows: Withdrawals): Fact[] =>
  rows.map((row) => ({
    id: row.id,
    withdrawal_id: row.withdrawal_id,
    user_id: row.user_id,
    amount: toPaise(row.amount),
    status: row.status,
    withdrawer_role: row.withdrawer_role,
    payout_method: row.payout_method,
    reject_reason: row.reject_reason,
    scheduled_for: row.scheduled_for || null,
    paid_at: row.paid_at,
    allocated: row.allocations.reduce((sum, { amount }) => sum + toPaise(amount), 0),
  }));
const withdrawals = (which: string) => `
  SELECT w.id, w.withdrawal_no AS withdrawal_id, w.user_id, w.amount_paise AS amount, w.status, coalesce(w.withdrawer_role, 'HOST') AS withdrawer_role, coalesce(w.payout_method, 'UPI') AS payout_method,
         coalesce(w.reject_reason, '') AS reject_reason, w.scheduled_for, w.paid_at,
         (SELECT coalesce(sum(a.amount_paise), 0)::bigint FROM finance.withdrawal_allocation a WHERE a.withdrawal_id = w.id) AS allocated
  FROM finance.withdrawal w ${which}`;

type Payments = AnswerOf<typeof paymentService.listForUser>;
const paymentFacts = (rows: Payments): Fact[] =>
  rows.map((row) => ({
    id: row.id,
    payment_id: row.payment_id,
    invoice_no: row.invoice_no || null,
    status: row.status,
    target_type: row.target_type,
    pod_id: row.pod_id,
    subtotal: toPaise(row.subtotal),
    platform_fee: toPaise(row.platform_fee_amount),
    gst: toPaise(row.gst_amount),
    round_off: toPaise(row.round_off),
    total: toPaise(row.total),
    coupon_code: row.coupon_code || null,
    coupon_discount: toPaise(row.coupon_discount),
    smart_incentive: toPaise(row.smart_incentive_amount),
    coins_redeemed: row.coins_redeemed,
    coins_earned: row.coins_earned,
    gateway: row.gateway,
    needs_refund: row.needs_refund,
    paid_at: row.paid_at,
    created_at: row.created_at,
  }));
const payments = (which: string) => `
  SELECT p.id, p.payment_no AS payment_id, p.invoice_no, p.status, p.target_type, p.pod_id, p.subtotal_paise AS subtotal, coalesce(p.platform_fee_paise, 0) AS platform_fee,
         coalesce(p.gst_paise, 0) AS gst, greatest(coalesce(p.round_off_paise, 0), 0) AS round_off, p.total_paise AS total, c.code AS coupon_code,
         coalesce(p.coupon_discount_paise, 0) AS coupon_discount, coalesce(p.smart_incentive_paise, 0) AS smart_incentive,
         coalesce(p.coins_redeemed, 0)::float8 AS coins_redeemed, coalesce(p.coins_earned, 0)::float8 AS coins_earned, p.gateway,
         coalesce(p.needs_refund, false) AS needs_refund, p.paid_at, p.created_at
  FROM finance.payment p LEFT JOIN finance.coupon_redemption c ON c.payment_id = p.id ${which}`;

export const FINANCE_SHADOW_READS: readonly ShadowRead[] = [
  {
    query: 'myWallet',
    askedBy: ['wallets', 'user_id'],
    ask: walletService.getMyWallet,
    facts: ({ balance }: AnswerOf<typeof walletService.getMyWallet>) => [{ id: 'wallet', balance: toPaise(balance) }],
    sql: `SELECT 'wallet' AS id, balance_minor AS balance FROM finance.account_balance WHERE account_id = 'USER:' || $1 || ':WALLET:INR'`,
  },
  {
    query: 'myWalletTransactions',
    askedBy: ['wallettransactions', 'user_id'],
    ask: walletService.listTransactions,
    facts: (rows: AnswerOf<typeof walletService.listTransactions>) =>
      rows.map(({ id, type, source, reason, amount, balance_after, pod_id, created_at }) => ({
        id, type, source, reason, amount: toPaise(amount), balance_after: toPaise(balance_after), pod_id, created_at,
      })),
    sql: movements('WALLET:INR'),
  },
  { query: 'myWithdrawals', askedBy: ['walletwithdrawals', 'user_id'], ask: walletService.listMyWithdrawals, facts: withdrawalFacts, sql: withdrawals('WHERE w.user_id = $1 ORDER BY w.created_at DESC LIMIT 100') },
  { query: 'withdrawalRequests', ask: () => walletService.listAllWithdrawals(), facts: withdrawalFacts, sql: withdrawals('ORDER BY w.created_at DESC LIMIT 300') },
  {
    query: 'myCoinBalance',
    askedBy: ['coinbalances', 'user_id'],
    ask: coinService.getMyBalance,
    facts: ({ balance, lifetime_earned, expiring_coins, next_expiry_at }: AnswerOf<typeof coinService.getMyBalance>) => [
      { id: 'coins', balance, lifetime_earned, expiring_coins, next_expiry_at },
    ],
    sql: `
      SELECT 'coins' AS id, b.balance_minor AS balance, coalesce(b.lifetime_earned, 0) AS lifetime_earned,
             least(coalesce(s.coins, 0), b.balance_minor) AS expiring_coins, CASE WHEN b.balance_minor > 0 THEN s.at END AS next_expiry_at
      FROM (SELECT coalesce(max(balance_minor), 0) AS balance_minor, max(lifetime_earned) AS lifetime_earned FROM finance.account_balance
            WHERE account_id = 'USER:' || $1 || ':COINS:COIN') b
      LEFT JOIN (SELECT expires_at AS at, sum(remaining)::bigint AS coins FROM finance.coin_lot
                 WHERE user_id = $1 AND remaining > 0 AND expires_at > now() GROUP BY expires_at ORDER BY expires_at LIMIT 1) s ON true`,
  },
  {
    query: 'myCoinTransactions',
    askedBy: ['cointransactions', 'user_id'],
    ask: coinService.listMyTransactions,
    facts: (rows: AnswerOf<typeof coinService.listMyTransactions>) =>
      rows.map(({ id, type, source, reason, amount, balance_after, payment_id, earn_pct, spend_amount, expires_at, created_at }) => ({
        id, type, source, reason, amount, balance_after, payment_id, earn_pct, spent: toPaise(spend_amount), expires_at, created_at,
      })),
    sql: movements('COINS:COIN'),
  },
  {
    query: 'myGiftCards',
    askedBy: ['giftcards', 'purchaser_user_id'],
    ask: giftcardService.myGiftCards,
    facts: ({ owned, gifted }: AnswerOf<typeof giftcardService.myGiftCards>) =>
      [...owned, ...gifted].map(({ id, status, initial_amount, balance, redeemed, redeemed_at, expires_at, created_at }) => ({
        id, status, initial_amount: toPaise(initial_amount), balance: toPaise(balance), redeemed, redeemed_at, expires_at: expires_at || null, created_at,
      })),
    sql: `
      SELECT id, CASE WHEN status = 'REDEEMED' THEN 'REDEEMED' WHEN expires_at <= now() THEN 'EXPIRED' ELSE 'ACTIVE' END AS status,
             initial_amount_paise AS initial_amount, balance_paise AS balance, redeemed_by_user_id IS NOT NULL AS redeemed, redeemed_at, expires_at, created_at
      FROM finance.gift_card WHERE purchaser_user_id = $1 OR redeemed_by_user_id = $1`,
  },
  { query: 'myPayments', askedBy: ['payments', 'user_id'], ask: paymentService.listForUser, facts: paymentFacts, sql: payments('WHERE p.user_id = $1') },
  {
    // The totals behind paymentUserSummary, always asked of MongoDB here, also while PostgreSQL answers the page.
    query: 'payment totals of a member',
    askedBy: ['payments', 'user_id'],
    ask: (userId) => paymentFiguresInMongo(new Types.ObjectId(userId), null),
    facts: (row: PaymentAgg) => [
      { id: 'totals', ...row, paid_total: toPaise(row.paid_total), refunded_total: toPaise(row.refunded_total), last_paid_at: row.last_paid_at?.toISOString() ?? null },
    ],
    sql: `SELECT 'totals' AS id, payment_count, failed_count, round(paid_total * 100)::bigint AS paid_total, refund_count,
                 round(refunded_total * 100)::bigint AS refunded_total, coins_redeemed, last_paid_at FROM (${PAYMENT_FIGURES}) f`,
  },
  { query: 'payments', ask: () => paymentService.list(), facts: paymentFacts, sql: payments('ORDER BY p.created_at DESC LIMIT 200') },
  {
    query: 'paymentReleaseRequests',
    ask: () => paymentReleaseService.list(),
    facts: (rows: AnswerOf<typeof paymentReleaseService.list>) =>
      rows.map((row) => ({
        id: row.id,
        release_id: row.release_id,
        kind: row.kind,
        status: row.status,
        pod_id: row.pod_id,
        venue_id: row.venue_id,
        host_user_id: row.host_user_id,
        amount_requested: toPaise(row.amount_requested),
        approved_amount: row.approved_amount === null ? null : toPaise(row.approved_amount),
        requested_at: row.requested_at,
        reviewed_at: row.reviewed_at,
      })),
    sql: `
      SELECT id, release_no AS release_id, kind, status, pod_id, venue_id, host_user_id, amount_requested_paise AS amount_requested,
             approved_amount_paise AS approved_amount, requested_at, reviewed_at
      FROM finance.payment_release ORDER BY created_at DESC LIMIT 300`,
  },
];
