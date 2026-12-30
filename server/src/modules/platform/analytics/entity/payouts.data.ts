import type { Types } from 'mongoose';
import { PaymentReleaseModel, type PaymentReleaseStatus } from '@modules/finance/finance/paymentRelease.model';
import {
  PayoutEventModel,
  SendMoneyTransferModel,
  type ApprovalState,
  type PayoutState,
  type PayoutSubjectKind,
} from '@modules/finance/payout/payout.model';
import { WalletWithdrawalModel, type WithdrawalStatus } from '@modules/finance/wallet/wallet.model';
import { perDay, type CountRow, type Keyed, type Tally } from './aggregates';
import { inRange, type AnalyticsWindow } from './window';
import * as sql from './payouts.sql';
import { periodValues } from './reportSql';
import { podRows } from './podRows';
import { reportRows } from '@services/financeDb/financeDb.reports';

/**
 * What the Payouts page reads, from PostgreSQL while its reports are switched
 * on (`payouts.sql`) and from MongoDB otherwise: withdrawals, Send Money transfers, the payout
 * audit trail and payment release requests, in stored rupees. Payroll is not
 * read here, and nor are the salaries Finance sends by hand: a transfer pays
 * one named person, so a single one of those is that person's pay.
 */

/** Every status, named so a date range is served by the `{ status, created_at }` index. */
export const WITHDRAWAL_STATUSES: WithdrawalStatus[] = ['PENDING', 'PAID', 'REJECTED'];
export const RELEASE_STATUSES: PaymentReleaseStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

/** The two kinds of money-out this page covers. The third, PAYROLL, stays with HR and Finance. */
const PAYOUT_KINDS: PayoutSubjectKind[] = ['WITHDRAWAL', 'SEND_MONEY'];
const NOT_SALARY = { category: { $ne: 'SALARY' } } as const;

/** What a release the server approved on its own says. Nobody reviewed it, so it has no review time. */
const AUTO_APPROVED = 'Auto-approved on pod completion';

/** What the partner asked for: `amount` drops to what was approved once Finance decides. */
const REQUESTED = { $ifNull: ['$requested_amount', '$amount'] };
const msBetween = (from: string, to: string) => ({ $subtract: [`$${to}`, `$${from}`] });
const oneIf = (field: string, value: string) => ({ $sum: { $cond: [{ $eq: [field, value] }, 1, 0] } });

export interface MoneyDay extends CountRow {
  amount: number;
}

export interface PaidDay extends MoneyDay {
  wait_ms: number;
}

export interface ReviewDay extends CountRow {
  approved: number;
  rejected: number;
  reviewed: number;
  wait_ms: number;
}

export interface OutcomeDay extends CountRow {
  failed: number;
}

const withdrawalDays = (window: AnalyticsWindow) =>
  Promise.all([
    reportRows(['walletwithdrawals'], sql.REQUESTED_DAYS, periodValues(window), () =>
      WalletWithdrawalModel.aggregate<MoneyDay>([
        { $match: { status: { $in: WITHDRAWAL_STATUSES } } },
        ...perDay('created_at', window, { value: { $sum: 1 }, amount: { $sum: REQUESTED } }),
      ])
    ),
    reportRows(['walletwithdrawals'], sql.PAID_DAYS, periodValues(window), () =>
      WalletWithdrawalModel.aggregate<PaidDay>([
        { $match: { status: 'PAID' } },
        ...perDay('paid_at', window, {
          value: { $sum: 1 },
          amount: { $sum: '$amount' },
          wait_ms: { $sum: msBetween('created_at', 'paid_at') },
        }),
      ])
    ),
    reportRows(['walletwithdrawals'], sql.REJECTED_DAYS, periodValues(window), () =>
      WalletWithdrawalModel.aggregate<CountRow>([{ $match: { status: 'REJECTED' } }, ...perDay('reviewed_at', window)])
    ),
  ]);

const transferDays = (window: AnalyticsWindow) =>
  reportRows(['sendmoneytransfers'], sql.TRANSFER_DAYS, periodValues(window), () =>
    SendMoneyTransferModel.aggregate<MoneyDay>([
      { $match: { 'payout.status': 'PAID', ...NOT_SALARY } },
      ...perDay('payout.completed_at', window, { value: { $sum: 1 }, amount: { $sum: '$amount' } }),
    ])
  );

/** Payouts Razorpay finished, one way or the other: each attempt is one row of the append-only trail. */
const outcomeDays = (window: AnalyticsWindow) =>
  reportRows(['payoutevents'], sql.OUTCOME_DAYS, periodValues(window), () =>
    PayoutEventModel.aggregate<OutcomeDay>([
      { $match: { subject_kind: { $in: PAYOUT_KINDS }, action: { $in: ['PAYOUT_PAID', 'PAYOUT_FAILED'] } } },
      ...perDay('created_at', window, { value: { $sum: 1 }, failed: oneIf('$action', 'PAYOUT_FAILED') }),
    ])
  );

/** Only a release somebody looked at has a review time. */
const REVIEWED = { $ne: [{ $ifNull: ['$approval_reason', ''] }, AUTO_APPROVED] };

const releaseDays = (window: AnalyticsWindow) =>
  Promise.all([
    reportRows(['paymentreleases'], sql.RAISED_DAYS, periodValues(window), () =>
      PaymentReleaseModel.aggregate<CountRow>([
        { $match: { status: { $in: RELEASE_STATUSES } } },
        ...perDay('created_at', window),
      ])
    ),
    reportRows(['paymentreleases'], sql.REVIEW_DAYS, periodValues(window), () =>
      PaymentReleaseModel.aggregate<ReviewDay>([
        { $match: { status: { $in: ['APPROVED', 'REJECTED'] } } },
        ...perDay('reviewed_at', window, {
          value: { $sum: 1 },
          approved: oneIf('$status', 'APPROVED'),
          rejected: oneIf('$status', 'REJECTED'),
          reviewed: { $sum: { $cond: [REVIEWED, 1, 0] } },
          wait_ms: { $sum: { $cond: [REVIEWED, msBetween('created_at', 'reviewed_at'), 0] } },
        }),
      ])
    ),
  ]);

/** Both periods' money-out, one row per day per stream. */
export async function loadPayoutDays(window: AnalyticsWindow) {
  const [[requested, paid, rejected], sent, outcomes, [raised, reviews]] = await Promise.all([
    withdrawalDays(window),
    transferDays(window),
    outcomeDays(window),
    releaseDays(window),
  ]);
  return { requested, paid, rejected, sent, outcomes, raised, reviews };
}

export interface KindRow extends Keyed {
  amount: number;
}

/** What is waiting right now, whatever the period. */
export async function loadPayoutsWaiting(now: Date) {
  const [[{ waiting, due }], releases] = await Promise.all([
    reportRows(['walletwithdrawals'], sql.WITHDRAWALS_WAITING, [now], async () => {
      const [all, late] = await Promise.all([
        WalletWithdrawalModel.countDocuments({ status: 'PENDING' }),
        WalletWithdrawalModel.countDocuments({ status: 'PENDING', scheduled_for: { $lte: now } }),
      ]);
      return [{ waiting: all, due: late }];
    }),
    reportRows(['paymentreleases'], sql.RELEASES_WAITING, [], () =>
      PaymentReleaseModel.aggregate<KindRow & Tally>([
        { $match: { status: 'PENDING' } },
        { $group: { _id: '$kind', count: { $sum: 1 }, amount: { $sum: '$amount_requested' } } },
      ])
    ),
  ]);
  return { waiting, due, releases };
}

/** How the period's withdrawal requests stand: the stored fields the console derives its two statuses from. */
export interface StateCombo {
  _id: { status: WithdrawalStatus; approval?: ApprovalState | null; payout?: PayoutState | null };
  count: number;
}

/** The period's split of requests, payments, releases and transfers. */
export async function loadPayoutMix(from: Date, to: Date) {
  const range = inRange(from, to);
  const [states, roles, releases, categories] = await Promise.all([
    reportRows(['walletwithdrawals'], sql.WITHDRAWAL_STATES, [from, to], () =>
      WalletWithdrawalModel.aggregate<StateCombo>([
        { $match: { status: { $in: WITHDRAWAL_STATUSES }, created_at: range } },
        {
          $group: {
            _id: { status: '$status', approval: '$approval_status', payout: '$payout.status' },
            count: { $sum: 1 },
          },
        },
      ])
    ),
    reportRows(['walletwithdrawals'], sql.PAID_BY_ROLE, [from, to], () =>
      WalletWithdrawalModel.aggregate<KindRow>([
        { $match: { status: 'PAID', paid_at: range } },
        { $group: { _id: '$withdrawer_role', amount: { $sum: '$amount' } } },
      ])
    ),
    reportRows(['paymentreleases'], sql.RELEASE_STATES, [from, to], () =>
      PaymentReleaseModel.aggregate<Tally>([
        { $match: { status: { $in: RELEASE_STATUSES }, created_at: range } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ])
    ),
    reportRows(['sendmoneytransfers'], sql.SENT_BY_CATEGORY, [from, to], () =>
      SendMoneyTransferModel.aggregate<KindRow>([
        { $match: { 'payout.status': 'PAID', 'payout.completed_at': range, ...NOT_SALARY } },
        { $group: { _id: '$category', amount: { $sum: '$amount' } } },
      ])
    ),
  ]);
  return { states, roles, releases, categories };
}

export interface PodPayoutRow {
  _id: Types.ObjectId;
  title: string;
  payouts: number;
  requested: number;
  released: number;
}

/** The ten pods whose approved payouts came to the most. A part-approved release pays what was approved. */
export const topPaidOutPods = (from: Date, to: Date) =>
  podRows('paymentreleases', sql.TOP_PODS, [from, to], () =>
    PaymentReleaseModel.aggregate<PodPayoutRow>([
      { $match: { status: 'APPROVED', reviewed_at: inRange(from, to) } },
      {
        $group: {
          _id: '$pod_id',
          title: { $first: '$pod_title' },
          payouts: { $sum: 1 },
          requested: { $sum: '$amount_requested' },
          released: { $sum: { $ifNull: ['$approved_amount', '$amount_requested'] } },
        },
      },
      { $sort: { released: -1, _id: 1 } },
      { $limit: 10 },
    ])
  );
