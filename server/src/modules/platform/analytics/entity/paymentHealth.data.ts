import type { Types } from 'mongoose';
import { PaymentModel, type PaymentStatus } from '@modules/finance/payment/payment.model';
import {
  GATEWAY_REFUND_STATUSES,
  PaymentGatewayRefundModel,
  type GatewayRefundStatus,
} from '@modules/finance/payment/payment.gatewayRefund.model';
import { FailedPaymentCaseModel } from '@modules/finance/failedPayment/failedPaymentCase.model';
import { RESOLUTION_STATES, type ResolutionState } from '@modules/finance/failedPayment/failedPayment.types';
import { RazorpayWebhookEventModel } from '@modules/finance/failedPayment/razorpayWebhookEvent.model';
import { BACKOUT_STATUSES, BackoutRequestModel } from '@modules/pods/podMember/backoutRequest.model';
import { CAPTURED } from './revenue.data';
import { perDay, tallyOf, whenTrue, type CountRow, type Tally } from './aggregates';
import { inRange, type AnalyticsWindow } from './window';
import * as sql from './paymentHealth.sql';
import { periodValues } from './reportSql';
import { podRows } from './podRows';
import { reportRows } from '@services/financeDb/financeDb.reports';

/**
 * What the Payment Health page reads, from PostgreSQL while its reports are
 * switched on (`paymentHealth.sql`) and from MongoDB otherwise: how checkouts end, the cases Finance
 * works when they end badly, what Razorpay told us, and the refunds sent back.
 * Payments store rupees; a gateway refund stores paise, so it is the only
 * amount here that is converted.
 */

/** The collection of the refunds sent through Razorpay. */
const REFUNDS = [PaymentGatewayRefundModel.collection.name];

/** A cash-on-delivery order stays PENDING until the courier is paid: no online payment happened. */
const ONLINE = { gateway: { $ne: 'COD' } } as const;

/** Every stored status, the settled ones first. */
const PAYMENT_STATUSES: PaymentStatus[] = ['SUCCESS', 'REFUNDED', 'FAILED', 'PENDING'];
/** The page's outcomes: a status, with the paid-but-unbooked told apart from the unfinished. */
export const OUTCOMES = [...PAYMENT_STATUSES, 'UNBOOKED'] as const;

/** Razorpay took the money and the booking could not be written. */
const NO_BOOKING = { $and: [{ $eq: ['$finalize_state', 'FAILED'] }, { $gt: ['$total', 0] }] };
const OUTCOME = { $cond: [{ $and: [NO_BOOKING, { $ne: ['$status', 'REFUNDED'] }] }, 'UNBOOKED', '$status'] };

const HAS_ERROR = { $ne: [{ $ifNull: ['$error', ''] }, ''] };

/** A refund with Razorpay money behind it. NOT_APPLICABLE never had any to send. */
export const SENT_REFUNDS = GATEWAY_REFUND_STATUSES.filter((status) => status !== 'NOT_APPLICABLE');
const UNSETTLED_REFUNDS: GatewayRefundStatus[] = SENT_REFUNDS.filter((status) => status !== 'SUCCEEDED');
const CLOSED: ResolutionState[] = RESOLUTION_STATES.filter((state) => state !== 'OPEN');

export interface CheckoutDay extends CountRow {
  captured: number;
  unfinished: number;
  unbooked: number;
}

export interface ResolvedDay extends CountRow {
  wait_ms: number;
}

export interface WebhookDay extends CountRow {
  errors: number;
}

export interface RefundDay extends CountRow {
  amount_paise: number;
}

/** Both periods, one row per day per stream. */
export async function loadHealthDays(window: AnalyticsWindow) {
  const [checkouts, cases, resolved, webhooks, refunds] = await Promise.all([
    reportRows(['payments'], sql.CHECKOUT_DAYS, periodValues(window), () =>
      PaymentModel.aggregate<CheckoutDay>([
        // Every status, named so the date range is served by the `{ status, created_at }` index.
        { $match: { status: { $in: PAYMENT_STATUSES }, ...ONLINE } },
        ...perDay('created_at', window, {
          value: { $sum: 1 },
          captured: whenTrue({ $in: ['$status', CAPTURED] }),
          unfinished: whenTrue({ $eq: [OUTCOME, 'PENDING'] }),
          unbooked: whenTrue(NO_BOOKING),
        }),
      ])
    ),
    reportRows(['failedpaymentcases'], sql.CASE_DAYS, periodValues(window), () =>
      FailedPaymentCaseModel.aggregate<CountRow>(perDay('created_at', window))
    ),
    reportRows(['failedpaymentcases'], sql.RESOLVED_DAYS, periodValues(window), () =>
      FailedPaymentCaseModel.aggregate<ResolvedDay>([
        { $match: { 'resolution.state': { $in: CLOSED } } },
        ...perDay('resolution.at', window, {
          value: { $sum: 1 },
          wait_ms: { $sum: { $subtract: ['$resolution.at', '$created_at'] } },
        }),
      ])
    ),
    reportRows(['razorpaywebhookevents'], sql.WEBHOOK_DAYS, periodValues(window), () =>
      RazorpayWebhookEventModel.aggregate<WebhookDay>(
        perDay('received_at', window, { value: { $sum: 1 }, errors: whenTrue(HAS_ERROR) })
      )
    ),
    reportRows(REFUNDS, sql.REFUND_DAYS, periodValues(window), () =>
      PaymentGatewayRefundModel.aggregate<RefundDay>([
        { $match: { status: { $in: SENT_REFUNDS } } },
        ...perDay('created_at', window, { value: { $sum: 1 }, amount_paise: { $sum: '$amount_paise' } }),
      ])
    ),
  ]);
  return { checkouts, cases, resolved, webhooks, refunds };
}

/**
 * How long each refund that reached the bank in the period took. Measured from
 * when it was recorded: `requested_at` is stamped again by every answer from
 * Razorpay, so it ends up beside `processed_at`.
 */
export async function refundWaits(from: Date, to: Date): Promise<number[]> {
  const rows = await reportRows(REFUNDS, sql.REFUND_WAITS, [from, to], () =>
    PaymentGatewayRefundModel.aggregate<{ ms: number }>([
      { $match: { status: 'SUCCEEDED', processed_at: inRange(from, to) } },
      { $project: { _id: 0, ms: { $subtract: ['$processed_at', '$created_at'] } } },
    ])
  );
  return rows.map((row) => row.ms);
}

/** What is open right now, whatever the period. */
export async function loadHealthOpen() {
  const [[cases], [refunds], backouts] = await Promise.all([
    reportRows(['failedpaymentcases'], sql.OPEN_CASES, [], async () => [{ n: await FailedPaymentCaseModel.countDocuments({ 'resolution.state': 'OPEN' }) }]),
    reportRows(REFUNDS, sql.OPEN_REFUNDS, [], async () => [{ n: await PaymentGatewayRefundModel.countDocuments({ status: { $in: UNSETTLED_REFUNDS } }) }]),
    // A seat somebody else took: its refund is Finance's to make, when the booking cost something.
    BackoutRequestModel.countDocuments({ status: 'SPOT_FILLED', refund_processed_at: null, payment_id: { $ne: null } }),
  ]);
  return { cases: cases.n, refunds: refunds.n, backouts };
}

export interface RefundSource {
  _id: string;
  amount_paise: number;
}

/** Razorpay's own reason for a failed attempt, else the error's code; blank when it said neither. */
const FAILURE_REASON = {
  $let: {
    vars: { reason: { $ifNull: ['$latest_error.reason', ''] } },
    in: { $cond: [{ $eq: ['$$reason', ''] }, { $ifNull: ['$latest_error.code', ''] }, '$$reason'] },
  },
};

/** The period's checkouts, cases, refunds and backouts, split. */
export async function loadHealthMix(from: Date, to: Date) {
  const range = inRange(from, to);
  const [outcomes, reasons, resolutions, refundStates, refundSources, backouts] = await Promise.all([
    reportRows(['payments'], sql.OUTCOMES_MIX, [from, to], () =>
      PaymentModel.aggregate<Tally>([
        { $match: { status: { $in: PAYMENT_STATUSES }, created_at: range, ...ONLINE } },
        tallyOf(OUTCOME),
      ])
    ),
    reportRows(['failedpaymentcases'], sql.REASONS_MIX, [from, to], () =>
      FailedPaymentCaseModel.aggregate<Tally>([{ $match: { created_at: range } }, tallyOf(FAILURE_REASON)])
    ),
    reportRows(['failedpaymentcases'], sql.RESOLUTIONS_MIX, [from, to], () =>
      FailedPaymentCaseModel.aggregate<Tally>([{ $match: { created_at: range } }, tallyOf('$resolution.state')])
    ),
    reportRows(REFUNDS, sql.REFUND_STATES_MIX, [from, to], () =>
      PaymentGatewayRefundModel.aggregate<Tally>([
        { $match: { status: { $in: SENT_REFUNDS }, created_at: range } },
        tallyOf('$status'),
      ])
    ),
    reportRows(REFUNDS, sql.REFUND_SOURCES_MIX, [from, to], () =>
      PaymentGatewayRefundModel.aggregate<RefundSource>([
        { $match: { status: { $in: SENT_REFUNDS }, created_at: range } },
        { $group: { _id: '$source', amount_paise: { $sum: '$amount_paise' } } },
      ])
    ),
    BackoutRequestModel.aggregate<Tally>([
      { $match: { status: { $in: BACKOUT_STATUSES }, created_at: range } },
      tallyOf('$status'),
    ]),
  ]);
  return { outcomes, reasons, resolutions, refundStates, refundSources, backouts };
}

export interface PodCases {
  _id: Types.ObjectId;
  title: string;
  cases: number;
  open: number;
  attempts: number;
  amount: number;
}

/** The ten pods whose checkouts failed most. Shop and gift card cases have no pod, so they are not ranked. */
export const podsWithMostCases = (from: Date, to: Date) =>
  podRows('failedpaymentcases', sql.PODS_WITH_CASES, [from, to], () =>
    FailedPaymentCaseModel.aggregate<PodCases>([
      { $match: { created_at: inRange(from, to), pod_id: { $ne: null } } },
      {
        $group: {
          _id: '$pod_id',
          title: { $first: '$pod_title' },
          cases: { $sum: 1 },
          open: whenTrue({ $eq: ['$resolution.state', 'OPEN'] }),
          attempts: { $sum: '$attempts' },
          amount: { $sum: '$amount' },
        },
      },
      { $sort: { cases: -1, amount: -1, _id: 1 } },
      { $limit: 10 },
    ])
  );
