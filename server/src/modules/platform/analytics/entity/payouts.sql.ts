import { between, perDaySql, rupees, waited } from './reportSql';

/** What `payouts.data` asks PostgreSQL. `$1` and `$2` are the period; the per-day ones read both periods. */
const COUNT = 'count(*) AS value';

/** The payout as it stands: every earlier try of the same one is REPLACED. */
const PAID_TRANSFER = `finance.money_transfer t JOIN finance.payout_attempt a ON a.subject_id = t.id AND a.subject_kind = 'SEND_MONEY' AND a.status = 'PAID'
  WHERE t.payout_status = 'PAID' AND t.category IS DISTINCT FROM 'SALARY'`;
/** Only a release somebody looked at has a review time. */
const REVIEWED = "approval_reason IS DISTINCT FROM 'Auto-approved on pod completion'";

export const REQUESTED_DAYS = perDaySql('finance.withdrawal WHERE true', 'created_at', `${COUNT}, ${rupees('coalesce(requested_amount_paise, amount_paise)')} AS amount`);
export const PAID_DAYS = perDaySql("finance.withdrawal WHERE status = 'PAID'", 'paid_at', `${COUNT}, ${rupees('amount_paise')} AS amount, ${waited('created_at', 'paid_at')} AS wait_ms`);
export const REJECTED_DAYS = perDaySql("finance.withdrawal WHERE status = 'REJECTED'", 'reviewed_at');
export const TRANSFER_DAYS = perDaySql(PAID_TRANSFER, 'a.completed_at', `${COUNT}, ${rupees('t.amount_paise')} AS amount`);
export const OUTCOME_DAYS = perDaySql(
  "finance.payout_event WHERE subject_kind IN ('WITHDRAWAL', 'SEND_MONEY') AND action IN ('PAYOUT_PAID', 'PAYOUT_FAILED')",
  'created_at',
  `${COUNT}, count(*) FILTER (WHERE action = 'PAYOUT_FAILED') AS failed`
);
export const RAISED_DAYS = perDaySql('finance.payment_release WHERE true', 'created_at');
export const REVIEW_DAYS = perDaySql(
  "finance.payment_release WHERE status IN ('APPROVED', 'REJECTED')",
  'reviewed_at',
  `${COUNT}, count(*) FILTER (WHERE status = 'APPROVED') AS approved, count(*) FILTER (WHERE status = 'REJECTED') AS rejected,
   count(*) FILTER (WHERE ${REVIEWED}) AS reviewed, ${waited('created_at', 'reviewed_at', REVIEWED)} AS wait_ms`
);

/** `$1` is now. */
export const WITHDRAWALS_WAITING = "SELECT count(*) AS waiting, count(*) FILTER (WHERE scheduled_for <= $1) AS due FROM finance.withdrawal WHERE status = 'PENDING'";
export const RELEASES_WAITING = `
  SELECT kind AS _id, count(*) AS count, ${rupees('amount_requested_paise')} AS amount FROM finance.payment_release WHERE status = 'PENDING' GROUP BY kind`;

export const WITHDRAWAL_STATES = `
  SELECT json_build_object('status', w.status, 'approval', w.approval_status, 'payout', a.status) AS _id, count(*) AS count
  FROM finance.withdrawal w LEFT JOIN finance.payout_attempt a ON a.subject_id = w.id AND a.subject_kind = 'WITHDRAWAL' AND a.status <> 'REPLACED'
  WHERE ${between('w.created_at')} GROUP BY w.status, w.approval_status, a.status`;
export const PAID_BY_ROLE = `
  SELECT withdrawer_role AS _id, ${rupees('amount_paise')} AS amount FROM finance.withdrawal WHERE status = 'PAID' AND ${between('paid_at')} GROUP BY 1`;
export const RELEASE_STATES = `SELECT status AS _id, count(*) AS count FROM finance.payment_release WHERE ${between('created_at')} GROUP BY 1`;
export const SENT_BY_CATEGORY = `SELECT t.category AS _id, ${rupees('t.amount_paise')} AS amount FROM ${PAID_TRANSFER} AND ${between('a.completed_at')} GROUP BY 1`;

export const TOP_PODS = `
  SELECT pod_id AS _id, coalesce((array_agg(pod_title ORDER BY created_at, id))[1], '') AS title, count(*) AS payouts,
         ${rupees('amount_requested_paise')} AS requested, ${rupees('coalesce(approved_amount_paise, amount_requested_paise)')} AS released
  FROM finance.payment_release WHERE status = 'APPROVED' AND ${between('reviewed_at')} GROUP BY pod_id ORDER BY released DESC, pod_id LIMIT 10`;
