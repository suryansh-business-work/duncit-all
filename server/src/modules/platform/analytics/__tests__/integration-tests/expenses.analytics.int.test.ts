/**
 * Money > Expenses (Analytics `EXPENSES`) against a real database: the company
 * ledger, pod spending and employee claims by period, kept apart; the ledger's
 * lists named by Finance's own options; pod spending by city, cancelled pods
 * included; and nothing that names an employee.
 */
import { Types } from 'mongoose';
import { ExpenseModel } from '@modules/finance/expense/expense.model';
import { ExpenseOptionModel } from '@modules/finance/expenseOption/expenseOption.model';
import { PodExpenseModel } from '@modules/finance/podExpense/podExpense.model';
import { EmployeeExpenseModel } from '@modules/finance/employeeExpense/employeeExpense.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { expensesAnalytics } from '../../entity/expenses.analytics';
import { resolvePeriod, resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

let seq = 0;
const nextId = (prefix: string) => {
  seq += 1;
  return `${prefix}_${seq}`;
};

const LUCKNOW = new Types.ObjectId();
const KANPUR = new Types.ObjectId();
const CLUB = new Types.ObjectId();
const PODS = { placed: new Types.ObjectId(), online: new Types.ObjectId(), cancelled: new Types.ObjectId() };
const ASHA = new Types.ObjectId();

interface Expense {
  date: Date;
  category: string;
  amount: number;
  method: string;
  status: string;
  relation?: string;
  paidBack?: number;
  refunds?: number[];
}

const expense = (row: Expense) => ({
  expense_id: nextId('exp'),
  date: row.date,
  category: row.category,
  amount: row.amount,
  payment_method: row.method,
  compensation_status: row.status,
  ...(row.relation === undefined ? {} : { related_from_type: row.relation }),
  ...(row.paidBack === undefined ? {} : { compensated_amount: row.paidBack }),
  refunds: (row.refunds ?? []).map((amount) => ({ refund_id: nextId('ref'), date: row.date, amount })),
});

const podExpense = (pod: Types.ObjectId, category: string, amount: number, date: Date, bill = '') => ({
  expense_id: nextId('pex'),
  pod_id: pod,
  category,
  amount,
  date,
  bill_url: bill,
});

const claim = (category: string, amount: number, status: string, filed: Date, reviewed: Date | null = null) => ({
  claim_id: nextId('clm'),
  employee_id: ASHA,
  category,
  amount,
  status,
  date: filed,
  created_at: filed,
  reviewed_at: reviewed,
});

const option = (kind: string, key: string, label: string, is_active = true) => ({ kind, key, label, is_active });

async function seedPlaces() {
  await LocationModel.collection.insertMany([
    { _id: LUCKNOW, location_id: 'lko', location_name: 'Lucknow' },
    { _id: KANPUR, location_id: 'knp', location_name: 'Kanpur' },
  ]);
  await ClubModel.collection.insertOne({ _id: CLUB, club_id: 'c1', club_name: 'Runners', location_id: KANPUR });
  await PodModel.collection.insertMany([
    { _id: PODS.placed, pod_id: 'p1', pod_title: 'Run', club_id: CLUB, location_id: LUCKNOW },
    { _id: PODS.online, pod_id: 'p2', pod_title: 'Quiz', club_id: CLUB, location_id: null },
    { _id: PODS.cancelled, pod_id: 'p3', pod_title: 'Off', club_id: CLUB, location_id: LUCKNOW, deleted_at: ago(3) },
  ]);
}

async function seedMoney() {
  await Promise.all([
    ExpenseOptionModel.collection.insertMany([
      option('CATEGORY', 'MARKETING', 'Marketing'),
      option('CATEGORY', 'RENT', 'Rent', false),
      option('RELATED_FROM_TYPE', 'POD', 'Pod'),
      option('RELATED_FROM_TYPE', 'VENUE', 'Venue'),
      option('PAYMENT_METHOD', 'UPI', 'UPI transfer'),
      option('PAYMENT_METHOD', 'CASH', 'Cash'),
    ]),
    ExpenseModel.collection.insertMany([
      expense({ date: ago(2), category: 'MARKETING', amount: 1000, method: 'UPI', status: 'FULL', relation: 'POD', paidBack: 1000, refunds: [100, 50.5] }),
      expense({ date: ago(5), category: 'MARKETING', amount: 500, method: 'CASH', status: 'PARTIAL', relation: '', paidBack: 200 }),
      // Filed under a category and a method Finance no longer lists, with nothing it was for.
      expense({ date: ago(6), category: 'OLD_THING', amount: 300.6, method: 'BARTER', status: 'PENDING' }),
      expense({ date: ago(8), category: 'RENT', amount: 200, method: 'UPI', status: 'REJECTED', relation: 'VENUE', paidBack: 0 }),
      expense({ date: ago(40), category: 'RENT', amount: 700, method: 'UPI', status: 'PENDING', relation: 'VENUE', refunds: [70] }),
      // Before both periods, still partly owed; and one dated after today.
      expense({ date: ago(70), category: 'RENT', amount: 9000, method: 'UPI', status: 'PARTIAL', relation: 'VENUE', paidBack: 8000 }),
      expense({ date: new Date(NOW.getTime() + 2 * DAY), category: 'RENT', amount: 50_000, method: 'UPI', status: 'FULL', paidBack: 50_000 }),
    ]),
    PodExpenseModel.collection.insertMany([
      podExpense(PODS.placed, 'EQUIPMENT', 100, ago(1)),
      podExpense(PODS.placed, 'STAFF', 300, ago(2), 'bill.pdf'),
      podExpense(PODS.online, 'VENUE_RENT', 250.4, ago(3)),
      podExpense(PODS.cancelled, 'OTHER', 50, ago(4), 'bill.pdf'),
      podExpense(PODS.placed, 'STAFF', 90, ago(40)),
      podExpense(PODS.placed, 'STAFF', 8000, ago(70)),
    ]),
    EmployeeExpenseModel.collection.insertMany([
      claim('TRAVEL', 400, 'PENDING', ago(2)),
      claim('MEALS', 150.5, 'APPROVED', ago(6), ago(4)),
      claim('FUEL', 80, 'REJECTED', ago(9), ago(5)),
      // Filed in the previous period, approved in this one.
      claim('PHONE', 60, 'APPROVED', ago(35), ago(3)),
      claim('PHONE', 30, 'APPROVED', ago(44), ago(40)),
      claim('TRAVEL', 999, 'PENDING', ago(80)),
    ]),
  ]);
}

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slicesOf = (page: EntityAnalyticsSections, key: string) => page.breakdowns.find((item) => item.key === key)?.slices ?? [];
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(slicesOf(page, key).map((slice) => [slice.key, slice.value]));
const filled = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(slicesOf(page, key).filter((slice) => slice.value > 0).map((slice) => [slice.key, slice.value]));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, key: string) =>
  total(page.trends.find((item) => item.key === trendKey)?.series.find((line) => line.key === key)?.values ?? []);

describe('expensesAnalytics', () => {
  describe('with money spent', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await seedPlaces();
      await seedMoney();
      page = await expensesAnalytics(window);
    });

    it('adds up the ledger on the date of each expense, with what came back on it', () => {
      expect(kpi(page, 'exp_company')).toMatchObject({ value: 2001, previous: 700, format: 'CURRENCY', higher_is_better: false });
      expect(kpi(page, 'exp_refunds')).toMatchObject({ value: 151, previous: 70, format: 'CURRENCY' });
      expect(kpi(page, 'exp_compensated')).toMatchObject({ value: 1200, previous: 0 });
      // Every expense still to be paid back, whenever it was: 300 + 300.6 + 700 + 1000.
      expect(kpi(page, 'exp_owed')).toMatchObject({ value: 2301, previous: null });
    });

    it('keeps pod spending apart, per pod that cost something, and flags missing bills', () => {
      expect(kpi(page, 'exp_pods')).toMatchObject({ value: 700, previous: 90, format: 'CURRENCY' });
      expect(kpi(page, 'exp_pod_average')).toMatchObject({ value: 233.5, previous: 90 });
      expect(kpi(page, 'exp_missing_bills')).toMatchObject({ value: 2, previous: 1, higher_is_better: false });
      expect(filled(page, 'exp_pod_categories')).toEqual({ EQUIPMENT: 100, STAFF: 300, VENUE_RENT: 250, OTHER: 50 });
      expect(slicesOf(page, 'exp_pod_categories')).toHaveLength(11);
    });

    it('counts claims on the day they were filed and decisions on the day they were made', () => {
      expect(kpi(page, 'exp_claims')).toMatchObject({ value: 3, previous: 2 });
      expect(kpi(page, 'exp_claim_amount')).toMatchObject({ value: 631, previous: 90 });
      expect(kpi(page, 'exp_claim_approved')).toMatchObject({ value: 211, previous: 30 });
      expect(kpi(page, 'exp_claims_waiting')).toMatchObject({ value: 2, previous: null });
      expect(kpi(page, 'exp_claim_days')).toMatchObject({ value: 12.7, previous: 4, format: 'DAYS' });
      expect(filled(page, 'exp_claim_categories')).toEqual({ TRAVEL: 400, MEALS: 151, FUEL: 80 });
    });

    it('names the ledger’s lists by Finance’s options, an unlisted key reading as itself', () => {
      expect(slicesOf(page, 'exp_by_relation')).toEqual([
        { key: 'POD', label: 'Pod', value: 1000 },
        { key: 'none', label: null, value: 801 },
        { key: 'VENUE', label: 'Venue', value: 200 },
      ]);
      expect(slicesOf(page, 'exp_by_method')).toEqual([
        { key: 'UPI', label: 'UPI transfer', value: 1200 },
        { key: 'CASH', label: 'Cash', value: 500 },
        { key: 'BARTER', label: 'BARTER', value: 301 },
      ]);
      expect(slices(page, 'exp_compensation')).toEqual({ PENDING: 301, PARTIAL: 500, FULL: 1000, REJECTED: 200 });
    });

    it('files pod spending under the pod’s city, its club’s when it has none, cancelled pods included', () => {
      expect(slicesOf(page, 'exp_pod_cities')).toEqual([
        { key: LUCKNOW.toHexString(), label: 'Lucknow', value: 450 },
        { key: KANPUR.toHexString(), label: 'Kanpur', value: 250 },
      ]);
    });

    it('draws each stream on the days it happened', () => {
      expect(seriesTotal(page, 'exp_spend', 'exp_company')).toBeCloseTo(2000.6);
      expect(seriesTotal(page, 'exp_spend', 'exp_pods')).toBeCloseTo(700.4);
      expect(seriesTotal(page, 'exp_claim_money', 'exp_claim_amount')).toBeCloseTo(630.5);
      expect(seriesTotal(page, 'exp_claim_money', 'exp_claim_approved')).toBeCloseTo(210.5);
      expect(seriesTotal(page, 'exp_claim_flow', 'exp_claims')).toBe(3);
      expect(seriesTotal(page, 'exp_claim_flow', 'exp_claims_approved')).toBe(2);
      expect(seriesTotal(page, 'exp_claim_flow', 'exp_claims_rejected')).toBe(1);
    });

    it('ranks ledger categories with their share, average and refunds', () => {
      const rows = page.leaderboard?.rows ?? [];
      expect(rows.map((row) => [row.name, row.values])).toEqual([
        ['Marketing', [1500, 75, 2, 750, 151]],
        ['OLD_THING', [301, 15, 1, 300.6, 0]],
        ['Rent', [200, 10, 1, 200, 0]],
      ]);
    });

    it('never carries who filed a claim', () => {
      expect(JSON.stringify(page)).not.toContain(ASHA.toHexString());
    });

    it('links every widget to the Finance console', () => {
      const widgets = [...page.kpis, ...page.trends, ...page.breakdowns];
      expect(page.link).toEqual({ surface: 'finance', path: '/expenses/dashboard' });
      expect(widgets.filter((item) => item.link && 'surface' in item.link && item.link.surface === 'finance')).toHaveLength(
        widgets.length
      );
      expect(kpi(page, 'exp_claims')?.link).toEqual({ surface: 'finance', path: '/employee-expenses' });
    });
  });

  it('compares with the same dates a year earlier, never with the months between', async () => {
    await seedPlaces();
    await seedMoney();
    await PodExpenseModel.collection.insertOne(podExpense(PODS.online, 'STAFF', 80, ago(370)));
    const page = await expensesAnalytics(resolvePeriod({ days: 30, compare: 'YEAR' }, NOW));
    expect(kpi(page, 'exp_pods')).toMatchObject({ value: 700, previous: 80 });
    expect(kpi(page, 'exp_pod_average')).toMatchObject({ value: 233.5, previous: 80 });
    expect(kpi(page, 'exp_company')).toMatchObject({ value: 2001, previous: 0 });
  });

  it('reads an empty database as zeroes', async () => {
    const page = await expensesAnalytics(window);
    expect(page.kpis).toHaveLength(12);
    expect(page.kpis.every((item) => item.value === 0 && (item.previous ?? 0) === 0)).toBe(true);
    expect(page.breakdowns.flatMap((item) => item.slices).every((slice) => slice.value === 0)).toBe(true);
    expect(page.trends.flatMap((item) => item.series).every((line) => total(line.values) === 0)).toBe(true);
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
