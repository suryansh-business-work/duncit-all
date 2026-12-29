import type { Types } from 'mongoose';
import { ExpenseModel, type ExpenseCompensationStatus } from '@modules/finance/expense/expense.model';
import { PodExpenseModel } from '@modules/finance/podExpense/podExpense.model';
import { EMPLOYEE_EXPENSE_STATUSES, EmployeeExpenseModel } from '@modules/finance/employeeExpense/employeeExpense.model';
import { expenseOptionService } from '@modules/finance/expenseOption/expenseOption.service';
import { podPlaces } from './revenue.data';
import { perDay, type CountRow, type Keyed } from './aggregates';
import { inRange, type AnalyticsWindow } from './window';
import * as sql from './expenses.sql';
import { periodValues } from './reportSql';
import { podRows } from './podRows';
import { reportRows } from '@services/financeDb/financeDb.reports';

/**
 * What the Expenses page reads, in rupees, from PostgreSQL while its reports are
 * switched on (`expenses.sql`) and from MongoDB otherwise: the company ledger, what
 * Duncit spent on pods, and the claims employees filed. Three collections and
 * three different facts: a claim is paid out through the company ledger, and a
 * pod's costs are recorded apart from it, so the three are never added up.
 */

const DECIDED = ['APPROVED', 'REJECTED'];
/** What the dashboard counts as still to be paid back: rejected is no debt, and full is settled. */
const OWED_STATUSES: ExpenseCompensationStatus[] = ['PENDING', 'PARTIAL'];

const PAID_BACK = { $sum: { $ifNull: ['$compensated_amount', 0] } };
const REFUNDED = { $sum: { $sum: '$refunds.amount' } };
const amountIf = (status: string) => ({ $sum: { $cond: [{ $eq: ['$status', status] }, '$amount', 0] } });
const countIf = (status: string) => ({ $sum: { $cond: [{ $eq: ['$status', status] }, 1, 0] } });

export interface LedgerDay extends CountRow {
  amount: number;
  refunds: number;
  compensated: number;
}

export interface PodSpendDay extends CountRow {
  amount: number;
  no_bill: number;
}

export interface ClaimDay extends CountRow {
  amount: number;
}

export interface DecisionDay extends CountRow {
  approved: number;
  rejected: number;
  approved_amount: number;
  wait_ms: number;
}

/** Both periods, one row per day per stream. Spending counts on its own date, not when it was typed in. */
export async function loadExpenseDays(window: AnalyticsWindow) {
  const amount = { $sum: '$amount' };
  const [ledger, pods, claims, decisions] = await Promise.all([
    reportRows(['expenses'], sql.LEDGER_DAYS, periodValues(window), () =>
      ExpenseModel.aggregate<LedgerDay>(
        perDay('date', window, { value: { $sum: 1 }, amount, refunds: REFUNDED, compensated: PAID_BACK })
      )
    ),
    reportRows(['podexpenses'], sql.POD_DAYS, periodValues(window), () =>
      PodExpenseModel.aggregate<PodSpendDay>(
        perDay('date', window, {
          value: { $sum: 1 },
          amount,
          no_bill: { $sum: { $cond: [{ $eq: ['$bill_url', ''] }, 1, 0] } },
        })
      )
    ),
    reportRows(['employeeexpenses'], sql.CLAIM_DAYS, periodValues(window), () =>
      EmployeeExpenseModel.aggregate<ClaimDay>([
        // Every status, named so the date range is served by the `{ status, created_at }` index.
        { $match: { status: { $in: EMPLOYEE_EXPENSE_STATUSES } } },
        ...perDay('created_at', window, { value: { $sum: 1 }, amount }),
      ])
    ),
    reportRows(['employeeexpenses'], sql.DECISION_DAYS, periodValues(window), () =>
      EmployeeExpenseModel.aggregate<DecisionDay>([
        { $match: { status: { $in: DECIDED } } },
        ...perDay('reviewed_at', window, {
          value: { $sum: 1 },
          approved: countIf('APPROVED'),
          rejected: countIf('REJECTED'),
          approved_amount: amountIf('APPROVED'),
          wait_ms: { $sum: { $subtract: ['$reviewed_at', '$created_at'] } },
        }),
      ])
    ),
  ]);
  return { ledger, pods, claims, decisions };
}

/** What is open right now, whatever the period: the compensation still owed and the claims to decide. */
export async function loadExpensesOpen() {
  const [owed, [claims]] = await Promise.all([
    reportRows(['expenses'], sql.OWED, [], () =>
      ExpenseModel.aggregate<{ amount: number; compensated: number }>([
        { $match: { compensation_status: { $in: OWED_STATUSES } } },
        { $group: { _id: null, amount: { $sum: '$amount' }, compensated: PAID_BACK } },
      ])
    ),
    reportRows(['employeeexpenses'], sql.OPEN_CLAIMS, [], async () => [{ n: await EmployeeExpenseModel.countDocuments({ status: 'PENDING' }) }]),
  ]);
  const totals = owed[0] ?? { amount: 0, compensated: 0 };
  return { owed: Math.round(Math.max(0, totals.amount - totals.compensated)), claims: claims.n };
}

/** The period's ledger per way it was filed: a handful of rows, whatever its size. */
export interface LedgerCombo {
  _id: { relation: string; method: string; status: string };
  amount: number;
}

export const ledgerCombos = (from: Date, to: Date) =>
  reportRows(['expenses'], sql.LEDGER_COMBOS, [from, to], () =>
    ExpenseModel.aggregate<LedgerCombo>([
      { $match: { date: inRange(from, to) } },
      {
        $group: {
          _id: {
            relation: { $ifNull: ['$related_from_type', ''] },
            method: '$payment_method',
            status: '$compensation_status',
          },
          amount: { $sum: '$amount' },
        },
      },
    ])
  );

export interface CategoryRow extends Keyed {
  amount: number;
  count: number;
  refunds: number;
}

/** The ten ledger categories the period's money went on most. */
export const ledgerCategories = (from: Date, to: Date) =>
  reportRows(['expenses'], sql.LEDGER_CATEGORIES, [from, to], () =>
    ExpenseModel.aggregate<CategoryRow>([
      { $match: { date: inRange(from, to) } },
      { $group: { _id: '$category', amount: { $sum: '$amount' }, count: { $sum: 1 }, refunds: REFUNDED } },
      { $sort: { amount: -1, _id: 1 } },
      { $limit: 10 },
    ])
  );

export interface AmountRow extends Keyed {
  amount: number;
}

/** Pod spending and employee claims of the period, per category. */
export const spendCategories = (from: Date, to: Date) =>
  Promise.all([
    reportRows(['podexpenses'], sql.POD_CATEGORIES, [from, to], () =>
      PodExpenseModel.aggregate<AmountRow>([
        { $match: { date: inRange(from, to) } },
        { $group: { _id: '$category', amount: { $sum: '$amount' } } },
      ])
    ),
    reportRows(['employeeexpenses'], sql.CLAIM_CATEGORIES, [from, to], () =>
      EmployeeExpenseModel.aggregate<AmountRow>([
        { $match: { status: { $in: EMPLOYEE_EXPENSE_STATUSES }, created_at: inRange(from, to) } },
        { $group: { _id: '$category', amount: { $sum: '$amount' } } },
      ])
    ),
  ]);

export interface PodSpend {
  _id: Types.ObjectId;
  amount: number;
  count: number;
}

/** The period's spending per pod, cancelled pods included: what was spent on one is still spent. */
export const podSpend = (from: Date, to: Date) =>
  podRows('podexpenses', sql.POD_SPEND, [from, to], () =>
    PodExpenseModel.aggregate<PodSpend>([
      { $match: { date: inRange(from, to) } },
      { $group: { _id: '$pod_id', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
    ])
  );

/** The city each pod is filed under, by the rule Revenue & Finance uses. Only the ids are read. */
export async function citiesOfPods(rows: readonly PodSpend[]) {
  const places = await podPlaces(rows.map((row) => ({ _id: row._id, collected: row.amount, payments: row.count, refunded: 0 })));
  return places.cityOf;
}

/** Finance's own words for the ledger's lists, switched-off options included. */
export async function ledgerLabels() {
  const [categories, relations, methods] = await Promise.all([
    expenseOptionService.labelMap('CATEGORY'),
    expenseOptionService.labelMap('RELATED_FROM_TYPE'),
    expenseOptionService.labelMap('PAYMENT_METHOD'),
  ]);
  return { categories, relations, methods };
}
