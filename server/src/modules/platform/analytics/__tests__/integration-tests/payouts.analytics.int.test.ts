/**
 * Money > Payouts (Analytics `PAYOUTS`) against a real database: withdrawals
 * asked for and transferred by period, how long they took, what the bank
 * refused, Send Money without salaries, and release requests with the review
 * time of the ones a person reviewed.
 */
import { Types } from 'mongoose';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { PayoutEventModel, SendMoneyTransferModel } from '@modules/finance/payout/payout.model';
import { WalletWithdrawalModel } from '@modules/finance/wallet/wallet.model';
import { payoutsAnalytics } from '../../entity/payouts.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const ahead = (days: number) => new Date(NOW.getTime() + days * DAY);
const window = resolveWindow(30, NOW);

let seq = 0;
const nextId = (prefix: string) => {
  seq += 1;
  return `${prefix}_${seq}`;
};

interface Withdrawal {
  status: 'PENDING' | 'PAID' | 'REJECTED';
  amount: number;
  asked: Date;
  role?: string;
  requested?: number;
  approval?: string;
  payout?: string;
  paid?: Date;
  reviewed?: Date;
  due?: Date;
}

const withdrawal = (row: Withdrawal) => ({
  withdrawal_id: nextId('wd'),
  user_id: new Types.ObjectId(),
  amount: row.amount,
  withdrawer_role: row.role ?? 'HOST',
  status: row.status,
  scheduled_for: row.due ?? row.asked,
  requested_at: row.asked,
  created_at: row.asked,
  paid_at: row.paid ?? null,
  reviewed_at: row.reviewed ?? null,
  ...(row.requested ? { requested_amount: row.requested } : {}),
  ...(row.approval ? { approval_status: row.approval } : {}),
  ...(row.payout ? { payout: { status: row.payout } } : {}),
});

const event = (subject_kind: string, action: string, at: Date) => ({
  subject_kind,
  subject_id: 's',
  action,
  user_id: new Types.ObjectId(),
  requested_amount: 1,
  dedupe_key: nextId('evt'),
  created_at: at,
});

const transfer = (category: string, amount: number, status: string, at: Date | null) => ({
  transfer_id: nextId('sm'),
  request_id: nextId('req'),
  recipient_user_id: new Types.ObjectId(),
  amount,
  category,
  payout: { status, completed_at: at },
  created_at: at ?? ago(2),
});

const POD_A = new Types.ObjectId();
const POD_B = new Types.ObjectId();
const POD_C = new Types.ObjectId();

interface Release {
  kind: string;
  status: string;
  pod: Types.ObjectId;
  title: string;
  asked: number;
  raised: Date;
  approved?: number | null;
  reviewed?: Date;
  reason?: string;
}

const release = (row: Release) => ({
  release_id: nextId('rel'),
  kind: row.kind,
  status: row.status,
  pod_id: row.pod,
  pod_title: row.title,
  amount_requested: row.asked,
  approved_amount: row.approved ?? null,
  approval_reason: row.reason ?? '',
  requested_at: row.raised,
  created_at: row.raised,
  reviewed_at: row.reviewed ?? null,
});

async function seed() {
  await Promise.all([
    WalletWithdrawalModel.collection.insertMany([
      // Marked paid by hand before payouts existed: no decision and no payout on the row.
      withdrawal({ status: 'PAID', amount: 1000, asked: ago(6), paid: ago(4) }),
      withdrawal({
        status: 'PAID',
        amount: 600,
        requested: 1000,
        approval: 'PARTIALLY_APPROVED',
        payout: 'PAID',
        role: 'VENUE_OWNER',
        asked: ago(5),
        paid: ago(1),
      }),
      withdrawal({ status: 'PENDING', amount: 500.4, asked: ago(3), due: ago(1) }),
      withdrawal({ status: 'PENDING', amount: 700, approval: 'APPROVED', payout: 'FAILED', asked: ago(2), due: ahead(3) }),
      withdrawal({ status: 'PENDING', amount: 50, approval: 'APPROVED', payout: 'PROCESSING', asked: ago(1), due: ahead(3) }),
      withdrawal({ status: 'REJECTED', amount: 300, requested: 300, approval: 'REJECTED', asked: ago(8), reviewed: ago(7) }),
      // Asked for in the previous period, paid in this one.
      withdrawal({ status: 'PAID', amount: 100.5, role: 'ECOMM_MANAGER', asked: ago(35), paid: ago(2) }),
      withdrawal({ status: 'PAID', amount: 200, asked: ago(42), paid: ago(40) }),
      // Before both periods.
      withdrawal({ status: 'PAID', amount: 9999, asked: ago(72), paid: ago(70) }),
    ]),
    PayoutEventModel.collection.insertMany([
      event('WITHDRAWAL', 'PAYOUT_PAID', ago(1)),
      event('WITHDRAWAL', 'PAYOUT_PAID', ago(2)),
      event('SEND_MONEY', 'PAYOUT_PAID', ago(2)),
      event('WITHDRAWAL', 'PAYOUT_FAILED', ago(2)),
      event('WITHDRAWAL', 'APPROVED', ago(2)),
      event('PAYROLL', 'PAYOUT_FAILED', ago(2)),
      event('WITHDRAWAL', 'PAYOUT_PAID', ago(40)),
      event('WITHDRAWAL', 'PAYOUT_FAILED', ago(40)),
      event('WITHDRAWAL', 'PAYOUT_FAILED', ago(70)),
    ]),
    SendMoneyTransferModel.collection.insertMany([
      transfer('REFUND', 400, 'PAID', ago(2)),
      transfer('REIMBURSEMENT', 120.6, 'PAID', ago(3)),
      transfer('SALARY', 50_000, 'PAID', ago(2)),
      transfer('OTHER', 90, 'PROCESSING', null),
      transfer('ADJUSTMENT', 250, 'PAID', ago(40)),
      transfer('ADJUSTMENT', 7000, 'PAID', ago(70)),
    ]),
    PaymentReleaseModel.collection.insertMany([
      release({ kind: 'HOST_PAYMENT', status: 'APPROVED', pod: POD_A, title: 'Sunday Run', asked: 2000, approved: 1500, raised: ago(9), reviewed: ago(7) }),
      release({ kind: 'VENUE_BILLING', status: 'APPROVED', pod: POD_A, title: 'Sunday Run', asked: 800, raised: ago(9), reviewed: ago(8) }),
      release({ kind: 'CLUB_ADMIN', status: 'REJECTED', pod: POD_B, title: 'Chess Night', asked: 60, approved: 0, raised: ago(5), reviewed: ago(2) }),
      release({ kind: 'ECOMM_PAYMENT', status: 'PENDING', pod: POD_B, title: 'Chess Night', asked: 120, raised: ago(4) }),
      release({ kind: 'VENUE_RENTAL', status: 'PENDING', pod: POD_B, title: 'Chess Night', asked: 80.6, raised: ago(4) }),
      release({
        kind: 'HOST_PAYMENT',
        status: 'APPROVED',
        pod: POD_C,
        title: 'Salsa',
        asked: 100,
        approved: 100,
        raised: ago(3),
        reviewed: ago(3),
        reason: 'Auto-approved on pod completion',
      }),
      release({ kind: 'HOST_PAYMENT', status: 'APPROVED', pod: new Types.ObjectId(), title: 'Salsa', asked: 900, approved: 900, raised: ago(45), reviewed: ago(41) }),
      release({ kind: 'HOST_PAYMENT', status: 'REJECTED', pod: POD_C, title: 'Salsa', asked: 5, raised: ago(75), reviewed: ago(70) }),
    ]),
  ]);
}

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries((page.breakdowns.find((item) => item.key === key)?.slices ?? []).map((s) => [s.key, s.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  total(page.trends.find((item) => item.key === trendKey)?.series.find((line) => line.key === key)?.values ?? []);

describe('payoutsAnalytics', () => {
  describe('with money going out', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await seed();
      page = await payoutsAnalytics(window);
    });

    it('counts withdrawals on the day they were asked for and paid on the day they were transferred', () => {
      expect(kpi(page, 'pay_requested')).toMatchObject({ value: 6, previous: 2 });
      // The part-approved one still counts what the partner asked for.
      expect(kpi(page, 'pay_requested_amount')).toMatchObject({ value: 3550, previous: 301, format: 'CURRENCY' });
      expect(kpi(page, 'pay_paid')).toMatchObject({ value: 3, previous: 1 });
      // And what was paid is what was approved.
      expect(kpi(page, 'pay_paid_amount')).toMatchObject({ value: 1701, previous: 200, format: 'CURRENCY' });
      expect(kpi(page, 'pay_days_to_pay')).toMatchObject({ value: 13, previous: 2, format: 'DAYS', higher_is_better: false });
    });

    it('counts what is waiting right now, and how much of it is past its payout date', () => {
      expect(kpi(page, 'pay_waiting')).toMatchObject({ value: 3, previous: null, higher_is_better: false });
      expect(kpi(page, 'pay_due')).toMatchObject({ value: 1, previous: null });
      expect(kpi(page, 'pay_releases_waiting')).toMatchObject({ value: 2, previous: null });
    });

    it('reads the bank outcome from the audit trail, payroll left out', () => {
      expect(kpi(page, 'pay_failures')).toMatchObject({ value: 1, previous: 1, higher_is_better: false });
      expect(kpi(page, 'pay_success_rate')).toMatchObject({ value: 75, previous: 50, format: 'PERCENT' });
    });

    it('adds up Send Money that reached the bank, never a salary', () => {
      expect(kpi(page, 'pay_sent_amount')).toMatchObject({ value: 521, previous: 250, format: 'CURRENCY' });
      expect(slices(page, 'pay_send_categories')).toEqual({ REFUND: 400, REIMBURSEMENT: 121, ADJUSTMENT: 0, OTHER: 0 });
    });

    it('times only the releases a person reviewed', () => {
      expect(kpi(page, 'pay_release_days')).toMatchObject({ value: 2, previous: 4, format: 'DAYS', higher_is_better: false });
      expect(slices(page, 'pay_release_status')).toEqual({ PENDING: 2, APPROVED: 3, REJECTED: 1 });
      expect(slices(page, 'pay_release_kinds')).toEqual({
        HOST_PAYMENT: 0,
        VENUE_BILLING: 0,
        CLUB_ADMIN: 0,
        ECOMM_PAYMENT: 120,
        VENUE_RENTAL: 81,
      });
    });

    it('keeps the decision and the payment apart, a hand-paid row reading as approved and paid', () => {
      expect(slices(page, 'pay_by_decision')).toEqual({ PENDING: 1, APPROVED: 3, PARTIALLY_APPROVED: 1, REJECTED: 1 });
      expect(slices(page, 'pay_by_payment')).toEqual({ PROCESSING: 1, PAID: 2, FAILED: 1 });
      expect(slices(page, 'pay_by_role')).toEqual({ HOST: 1000, VENUE_OWNER: 600, ECOMM_MANAGER: 101, CLUB_ADMIN: 0 });
    });

    it('draws each stream on the days it happened', () => {
      expect(seriesTotal(page, 'pay_withdrawals', 'pay_requested')).toBe(6);
      expect(seriesTotal(page, 'pay_withdrawals', 'pay_paid')).toBe(3);
      expect(seriesTotal(page, 'pay_withdrawals', 'pay_rejected')).toBe(1);
      expect(seriesTotal(page, 'pay_money_out', 'pay_paid_amount')).toBeCloseTo(1700.5);
      expect(seriesTotal(page, 'pay_money_out', 'pay_sent_amount')).toBeCloseTo(520.6);
      expect(seriesTotal(page, 'pay_releases', 'pay_releases_raised')).toBe(6);
      expect(seriesTotal(page, 'pay_releases', 'pay_releases_approved')).toBe(3);
      expect(seriesTotal(page, 'pay_releases', 'pay_releases_rejected')).toBe(1);
    });

    it('ranks pods by what was approved for them, with what Finance took off', () => {
      const rows = page.leaderboard?.rows ?? [];
      expect(rows.map((row) => [row.name, row.values])).toEqual([
        ['Sunday Run', [2300, 2, 2800, 500]],
        ['Salsa', [100, 1, 100, 0]],
      ]);
      expect(rows[0].link).toEqual({ surface: 'finance', path: `/pod-finance/${POD_A.toHexString()}` });
    });

    it('links every widget to the Finance console', () => {
      const widgets = [...page.kpis, ...page.trends, ...page.breakdowns];
      expect(page.link).toEqual({ surface: 'finance', path: '/withdrawals' });
      expect(widgets.filter((item) => item.link && 'surface' in item.link && item.link.surface === 'finance')).toHaveLength(
        widgets.length
      );
      expect(kpi(page, 'pay_sent_amount')?.link).toEqual({ surface: 'finance', path: '/send-money/logs' });
    });
  });

  it('compares with the same dates a year earlier, never with the months between', async () => {
    await seed();
    await WalletWithdrawalModel.collection.insertOne(withdrawal({ status: 'PAID', amount: 75, asked: ago(371), paid: ago(370) }));
    const page = await payoutsAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));
    expect(kpi(page, 'pay_paid_amount')).toMatchObject({ value: 1701, previous: 75 });
    expect(kpi(page, 'pay_days_to_pay')).toMatchObject({ value: 13, previous: 1 });
    expect(kpi(page, 'pay_failures')).toMatchObject({ value: 1, previous: 0 });
  });

  it('reads an empty database as zeroes', async () => {
    const page = await payoutsAnalytics(window);
    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.every((item) => item.value === 0 && (item.previous ?? 0) === 0)).toBe(true);
    expect(page.breakdowns.flatMap((item) => item.slices).every((slice) => slice.value === 0)).toBe(true);
    expect(page.trends.flatMap((item) => item.series).every((line) => total(line.values) === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
