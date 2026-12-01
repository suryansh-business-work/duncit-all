/**
 * Money > Payment Health (Analytics `PAYMENT_HEALTH`) against a real database:
 * how checkouts end (cash on delivery left out, paid-but-unbooked told apart
 * from unfinished), the failed payment cases and their reasons, webhooks that
 * failed, gateway refunds in rupees with the time they took, and backouts.
 */
import { Types } from 'mongoose';
import { PaymentModel } from '@modules/finance/payment/payment.model';
import { PaymentGatewayRefundModel } from '@modules/finance/payment/payment.gatewayRefund.model';
import { FailedPaymentCaseModel } from '@modules/finance/failedPayment/failedPaymentCase.model';
import { RazorpayWebhookEventModel } from '@modules/finance/failedPayment/razorpayWebhookEvent.model';
import { BackoutRequestModel } from '@modules/pods/podMember/backoutRequest.model';
import { paymentHealthAnalytics } from '../../entity/paymentHealth.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - HOUR);
const window = resolveWindow(30, NOW);

let seq = 0;
const nextId = (prefix: string) => {
  seq += 1;
  return `${prefix}_${seq}`;
};

const payment = (status: string, at: Date, extra: Record<string, unknown> = {}) => ({
  payment_id: nextId('DPAY'),
  user_name: 'Buyer',
  user_email: 'buyer@private.example',
  status,
  gateway: 'RAZORPAY',
  total: 500,
  finalize_state: 'NOT_STARTED',
  created_at: at,
  ...extra,
});

interface Case {
  at: Date;
  state?: string;
  closed?: Date;
  reason?: string;
  code?: string;
  pod?: { id: Types.ObjectId; title: string };
  amount?: number;
  attempts?: number;
  noError?: boolean;
}

const failedCase = (row: Case) => ({
  payment_doc_id: new Types.ObjectId(),
  user_phone: '+919800000001',
  created_at: row.at,
  amount: row.amount ?? 500,
  attempts: row.attempts ?? 1,
  pod_id: row.pod?.id ?? null,
  pod_title: row.pod?.title ?? '',
  latest_error: row.noError ? null : { reason: row.reason ?? '', code: row.code ?? '' },
  resolution: { state: row.state ?? 'OPEN', at: row.closed ?? null },
});

const webhook = (at: Date, error = '') => ({ event_id: nextId('evt'), event: 'payment.failed', received_at: at, error });

const refund = (status: string, paise: number, at: Date, processed: Date | null = null, source = 'POD_CANCELLATION') => ({
  idempotency_key: nextId('key'),
  payment_doc_id: new Types.ObjectId(),
  source,
  amount_paise: paise,
  status,
  created_at: at,
  // Every answer from Razorpay moves this one, so it must not be what the wait is measured from.
  requested_at: processed,
  processed_at: processed,
});

const backout = (status: string, at: Date, extra: Record<string, unknown> = {}) => ({
  backout_no: nextId('BKO'),
  pod_id: new Types.ObjectId(),
  user_id: new Types.ObjectId(),
  member_id: new Types.ObjectId(),
  payment_id: new Types.ObjectId(),
  status,
  refund_processed_at: null,
  created_at: at,
  ...extra,
});

const RUN = { id: new Types.ObjectId(), title: 'Sunday Run' };
const CHESS = { id: new Types.ObjectId(), title: 'Chess Night' };

async function seed() {
  await Promise.all([
    PaymentModel.collection.insertMany([
      payment('SUCCESS', ago(1)),
      payment('SUCCESS', ago(2)),
      payment('REFUNDED', ago(3)),
      payment('FAILED', ago(4)),
      payment('PENDING', ago(5)),
      // Charged, nothing booked, money not back yet; and one whose money went back.
      payment('PENDING', ago(6), { finalize_state: 'FAILED' }),
      payment('REFUNDED', ago(6), { finalize_state: 'FAILED' }),
      // A booking that failed with nothing charged is only an unfinished checkout.
      payment('PENDING', ago(7), { finalize_state: 'FAILED', total: 0 }),
      // Cash on delivery is no online payment.
      payment('PENDING', ago(7), { gateway: 'COD' }),
      payment('SUCCESS', ago(40)),
      payment('PENDING', ago(41), { finalize_state: 'FAILED' }),
      payment('SUCCESS', ago(70)),
    ]),
    FailedPaymentCaseModel.collection.insertMany([
      failedCase({ at: ago(1), reason: 'payment_cancelled', code: 'BAD_REQUEST_ERROR', pod: RUN, amount: 300.4, attempts: 2 }),
      failedCase({ at: ago(2), reason: 'payment_cancelled', pod: RUN, state: 'BOOKED', closed: ago(1), amount: 300 }),
      failedCase({ at: ago(3), code: 'FINALIZE_FAILED', pod: CHESS, state: 'REFUNDED', closed: ago(0) }),
      // A shop checkout: a case, but of no pod, and nobody told us why.
      failedCase({ at: ago(4), noError: true }),
      // Opened in the previous period, rejected in this one.
      failedCase({ at: ago(36), reason: 'insufficient_funds', pod: CHESS, state: 'REJECTED', closed: ago(2) }),
      failedCase({ at: ago(42), reason: 'insufficient_funds', state: 'NOT_REFUNDABLE', closed: ago(40) }),
      failedCase({ at: ago(80), reason: 'insufficient_funds', pod: RUN }),
    ]),
    RazorpayWebhookEventModel.collection.insertMany([
      webhook(ago(1)),
      webhook(ago(2)),
      webhook(ago(2), 'payment not found'),
      webhook(ago(40), 'timeout'),
      webhook(ago(40), 'timeout'),
      webhook(ago(70), 'timeout'),
      // Stored before errors were recorded.
      { event_id: nextId('evt'), event: 'payment.captured', received_at: ago(3) },
    ]),
    PaymentGatewayRefundModel.collection.insertMany([
      refund('SUCCEEDED', 10_050, ago(5), new Date(ago(5).getTime() + 2 * HOUR)),
      refund('SUCCEEDED', 5000, ago(4), new Date(ago(4).getTime() + 4 * HOUR), 'BACKOUT'),
      refund('SUCCEEDED', 5000, ago(4), new Date(ago(4).getTime() + 30 * HOUR), 'BACKOUT'),
      refund('PROCESSING', 2000, ago(2), null, 'RENTAL'),
      refund('RECONCILIATION_REQUIRED', 1000, ago(1), null, 'FINANCE_REFUND'),
      // A test-gateway payment: nothing to send back.
      refund('NOT_APPLICABLE', 99_900, ago(1)),
      refund('SUCCEEDED', 7000, ago(41), new Date(ago(41).getTime() + 6 * HOUR)),
      refund('FAILED', 8000, ago(70)),
    ]),
    BackoutRequestModel.collection.insertMany([
      backout('IN_PROCESS', ago(1)),
      backout('CANCELLED', ago(2)),
      backout('SPOT_FILLED', ago(3)),
      backout('SPOT_FILLED', ago(4), { refund_processed_at: ago(1) }),
      // A free booking has no payment, so there is nothing to refund.
      backout('SPOT_FILLED', ago(5), { payment_id: null }),
      backout('SPOT_FILLED', ago(70)),
    ]),
  ]);
}

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slicesOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((item) => item.key === key)?.slices ?? [];
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(slicesOf(page, key).map((slice) => [slice.key, slice.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  total(page.trends.find((item) => item.key === trendKey)?.series.find((line) => line.key === key)?.values ?? []);

describe('paymentHealthAnalytics', () => {
  describe('with payments going well and badly', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await seed();
      page = await paymentHealthAnalytics(window);
    });

    it('counts checkouts that started online and the share that were paid', () => {
      expect(kpi(page, 'pmt_started')).toMatchObject({ value: 8, previous: 2 });
      // Paid: two successes and the two refunded since, out of eight.
      expect(kpi(page, 'pmt_completion_rate')).toMatchObject({ value: 50, previous: 50, format: 'PERCENT' });
      expect(kpi(page, 'pmt_unbooked')).toMatchObject({ value: 2, previous: 1, higher_is_better: false });
      expect(slices(page, 'pmt_by_outcome')).toEqual({ SUCCESS: 2, REFUNDED: 2, FAILED: 1, PENDING: 2, UNBOOKED: 1 });
    });

    it('counts cases when opened, and times them when closed', () => {
      expect(kpi(page, 'pmt_failed_cases')).toMatchObject({ value: 4, previous: 2, higher_is_better: false });
      expect(kpi(page, 'pmt_open_cases')).toMatchObject({ value: 3, previous: null });
      // 1 day, 3 days and 34 days.
      expect(kpi(page, 'pmt_resolve_days')).toMatchObject({ value: 12.7, previous: 2, format: 'DAYS' });
      expect(slices(page, 'pmt_case_results')).toEqual({ OPEN: 2, REFUNDED: 1, NOT_REFUNDABLE: 0, REJECTED: 0, BOOKED: 1 });
    });

    it('names why payments failed in words, the code when there is no reason', () => {
      expect(slicesOf(page, 'pmt_failure_reasons')).toEqual([
        { key: 'payment_cancelled', label: 'payment cancelled', value: 2 },
        { key: 'FINALIZE_FAILED', label: 'finalize failed', value: 1 },
        { key: 'none', label: null, value: 1 },
      ]);
    });

    it('counts webhooks that could not be handled', () => {
      expect(kpi(page, 'pmt_webhook_errors')).toMatchObject({ value: 1, previous: 2, higher_is_better: false });
    });

    it('adds up gateway refunds in rupees and takes the middle wait, from when each was recorded', () => {
      expect(kpi(page, 'pmt_refunds')).toMatchObject({ value: 5, previous: 1 });
      // 23,050 paise: the refund that had nothing to send is left out.
      expect(kpi(page, 'pmt_refund_amount')).toMatchObject({ value: 231, previous: 70, format: 'CURRENCY' });
      expect(kpi(page, 'pmt_refund_time')).toMatchObject({ value: 4 * HOUR, previous: 6 * HOUR, format: 'DURATION' });
      expect(kpi(page, 'pmt_refunds_pending')).toMatchObject({ value: 3, previous: null });
      expect(slices(page, 'pmt_refund_status')).toEqual({
        QUEUED: 0,
        SENDING: 0,
        PROCESSING: 1,
        SUCCEEDED: 3,
        FAILED: 0,
        RECONCILIATION_REQUIRED: 1,
      });
      expect(slices(page, 'pmt_refund_sources')).toEqual({ POD_CANCELLATION: 101, FINANCE_REFUND: 10, BACKOUT: 100, RENTAL: 20 });
    });

    it('counts backouts, and the filled seats whose refund is still to be made', () => {
      expect(slices(page, 'pmt_backout_status')).toEqual({ IN_PROCESS: 1, CANCELLED: 1, SPOT_FILLED: 3 });
      expect(kpi(page, 'pmt_backouts_due')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
    });

    it('draws each stream on the days it happened', () => {
      expect(seriesTotal(page, 'pmt_checkouts', 'pmt_started')).toBe(8);
      expect(seriesTotal(page, 'pmt_checkouts', 'pmt_captured')).toBe(4);
      expect(seriesTotal(page, 'pmt_checkouts', 'pmt_unfinished')).toBe(2);
      expect(seriesTotal(page, 'pmt_trouble', 'pmt_failed_cases')).toBe(4);
      expect(seriesTotal(page, 'pmt_trouble', 'pmt_unbooked')).toBe(2);
      expect(seriesTotal(page, 'pmt_trouble', 'pmt_refunds')).toBe(5);
      expect(seriesTotal(page, 'pmt_webhooks', 'pmt_webhooks_received')).toBe(4);
      expect(seriesTotal(page, 'pmt_webhooks', 'pmt_webhook_errors')).toBe(1);
    });

    it('ranks pods by the cases opened on them, shop checkouts left out', () => {
      const rows = page.leaderboard?.rows ?? [];
      expect(rows.map((row) => [row.name, row.values])).toEqual([
        ['Sunday Run', [2, 1, 3, 600]],
        ['Chess Night', [1, 0, 1, 500]],
      ]);
      expect(rows[0].link).toEqual({ surface: 'finance', path: `/pod-finance/${RUN.id.toHexString()}` });
    });

    it('carries nothing about a buyer', () => {
      const sent = JSON.stringify(page);
      expect(sent).not.toContain('private.example');
      expect(sent).not.toContain('9800000001');
    });

    it('links every widget to the Finance console', () => {
      const widgets = [...page.kpis, ...page.trends, ...page.breakdowns];
      expect(page.link).toEqual({ surface: 'finance', path: '/payment-logs' });
      expect(widgets.filter((item) => item.link && 'surface' in item.link && item.link.surface === 'finance')).toHaveLength(
        widgets.length
      );
      expect(kpi(page, 'pmt_backouts_due')?.link).toEqual({ surface: 'finance', path: '/backout-refunds' });
    });
  });

  it('compares with the same dates a year earlier, never with the months between', async () => {
    await seed();
    await PaymentGatewayRefundModel.collection.insertOne(refund('SUCCEEDED', 900, ago(370), new Date(ago(370).getTime() + 10 * HOUR)));
    const page = await paymentHealthAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));
    expect(kpi(page, 'pmt_refund_time')).toMatchObject({ value: 4 * HOUR, previous: 10 * HOUR });
    expect(kpi(page, 'pmt_refund_amount')).toMatchObject({ value: 231, previous: 9 });
    expect(kpi(page, 'pmt_started')).toMatchObject({ value: 8, previous: 0 });
  });

  it('reads an empty database as zeroes', async () => {
    const page = await paymentHealthAnalytics(window);
    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.every((item) => item.value === 0 && (item.previous ?? 0) === 0)).toBe(true);
    expect(page.breakdowns.flatMap((item) => item.slices).every((slice) => slice.value === 0)).toBe(true);
    expect(page.trends.flatMap((item) => item.series).every((line) => total(line.values) === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
