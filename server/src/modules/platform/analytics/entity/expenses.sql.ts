import { between, perDaySql, rupees, waited } from './reportSql';

/** What `expenses.data` asks PostgreSQL. `$1` and `$2` are the period; the per-day ones read both periods. */
const COUNT = 'count(*) AS value';
const AMOUNT = `${rupees('amount_paise')} AS amount`;
/** What came back on each expense, whenever it did. */
const LEDGER = `finance.expense e LEFT JOIN LATERAL (SELECT sum(r.amount_paise) AS back_paise FROM finance.expense_refund r WHERE r.expense_id = e.id) r ON true`;
const DECIDED = "finance.employee_expense WHERE status IN ('APPROVED', 'REJECTED')";

export const LEDGER_DAYS = perDaySql(
  `${LEDGER} WHERE true`,
  'date',
  `${COUNT}, ${AMOUNT}, ${rupees('back_paise')} AS refunds, ${rupees('compensated_amount_paise')} AS compensated`
);
export const POD_DAYS = perDaySql('finance.pod_expense WHERE true', 'date', `${COUNT}, ${AMOUNT}, count(*) FILTER (WHERE bill_url IS NULL) AS no_bill`);
export const CLAIM_DAYS = perDaySql('finance.employee_expense WHERE true', 'created_at', `${COUNT}, ${AMOUNT}`);
export const DECISION_DAYS = perDaySql(
  DECIDED,
  'reviewed_at',
  `${COUNT}, count(*) FILTER (WHERE status = 'APPROVED') AS approved, count(*) FILTER (WHERE status = 'REJECTED') AS rejected,
   ${rupees('amount_paise', "status = 'APPROVED'")} AS approved_amount, ${waited('created_at', 'reviewed_at')} AS wait_ms`
);

export const OWED = `SELECT ${AMOUNT}, ${rupees('compensated_amount_paise')} AS compensated FROM finance.expense WHERE compensation_status IN ('PENDING', 'PARTIAL')`;
export const OPEN_CLAIMS = "SELECT count(*) AS n FROM finance.employee_expense WHERE status = 'PENDING'";

export const LEDGER_COMBOS = `
  SELECT json_build_object('relation', coalesce(related_from_type, ''), 'method', payment_method, 'status', compensation_status) AS _id, ${AMOUNT}
  FROM finance.expense WHERE ${between('date')} GROUP BY related_from_type, payment_method, compensation_status`;
export const LEDGER_CATEGORIES = `
  SELECT category AS _id, ${AMOUNT}, count(*) AS count, ${rupees('back_paise')} AS refunds
  FROM ${LEDGER} WHERE ${between('date')} GROUP BY category ORDER BY amount DESC, category COLLATE "C" LIMIT 10`;
export const POD_CATEGORIES = `SELECT category AS _id, ${AMOUNT} FROM finance.pod_expense WHERE ${between('date')} GROUP BY category`;
export const CLAIM_CATEGORIES = `SELECT category AS _id, ${AMOUNT} FROM finance.employee_expense WHERE ${between('created_at')} GROUP BY category`;
export const POD_SPEND = `SELECT pod_id AS _id, ${AMOUNT}, count(*) AS count FROM finance.pod_expense WHERE ${between('date')} GROUP BY pod_id`;
