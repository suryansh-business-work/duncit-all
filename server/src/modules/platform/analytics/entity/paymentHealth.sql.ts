import { between, perDaySql, rupees, waited } from './reportSql';

/** What `paymentHealth.data` asks PostgreSQL. `$1` and `$2` are the period; the per-day ones read both periods. */
const COUNT = 'count(*) AS value';
const CHECKOUTS = "finance.payment WHERE gateway <> 'COD'";
const SENT = "finance.gateway_refund WHERE status <> 'NOT_APPLICABLE'";
/** Razorpay took the money and the booking could not be written. */
const NO_BOOKING = "finalize_state IS NOT DISTINCT FROM 'FAILED' AND total_paise > 0";
const OUTCOME = `CASE WHEN ${NO_BOOKING} AND status <> 'REFUNDED' THEN 'UNBOOKED' ELSE status END`;

export const CHECKOUT_DAYS = perDaySql(
  CHECKOUTS,
  'created_at',
  `${COUNT}, count(*) FILTER (WHERE status IN ('SUCCESS', 'REFUNDED')) AS captured,
   count(*) FILTER (WHERE ${OUTCOME} = 'PENDING') AS unfinished, count(*) FILTER (WHERE ${NO_BOOKING}) AS unbooked`
);
export const CASE_DAYS = perDaySql('finance.failed_payment_case WHERE true', 'created_at');
export const RESOLVED_DAYS = perDaySql(
  "finance.failed_payment_case WHERE resolution_state <> 'OPEN'",
  'resolved_at',
  `${COUNT}, ${waited('created_at', 'resolved_at')} AS wait_ms`
);
export const WEBHOOK_DAYS = perDaySql('finance.gateway_event WHERE true', 'received_at', `${COUNT}, count(error) AS errors`);
export const REFUND_DAYS = perDaySql(SENT, 'created_at', `${COUNT}, coalesce(sum(amount_paise), 0)::bigint AS amount_paise`);

export const REFUND_WAITS = `
  SELECT ${waited('created_at', 'processed_at')} AS ms FROM finance.gateway_refund WHERE status = 'SUCCEEDED' AND ${between('processed_at')} GROUP BY id`;

export const OPEN_CASES = "SELECT count(*) AS n FROM finance.failed_payment_case WHERE resolution_state = 'OPEN'";
export const OPEN_REFUNDS = `SELECT count(*) AS n FROM ${SENT} AND status <> 'SUCCEEDED'`;

const tally = (key: string, from: string) => `SELECT ${key} AS _id, count(*) AS count FROM ${from} AND ${between('created_at')} GROUP BY 1`;
export const OUTCOMES_MIX = tally(OUTCOME, CHECKOUTS);
export const REASONS_MIX = tally("coalesce(error_reason, error_code, '')", 'finance.failed_payment_case WHERE true');
export const RESOLUTIONS_MIX = tally('resolution_state', 'finance.failed_payment_case WHERE true');
export const REFUND_STATES_MIX = tally('status', SENT);
export const REFUND_SOURCES_MIX = `SELECT source AS _id, sum(amount_paise)::bigint AS amount_paise FROM ${SENT} AND ${between('created_at')} GROUP BY 1`;

export const PODS_WITH_CASES = `
  SELECT pod_id AS _id, coalesce((array_agg(pod_title ORDER BY created_at, id))[1], '') AS title, count(*) AS cases,
         count(*) FILTER (WHERE resolution_state = 'OPEN') AS open, coalesce(sum(attempts), 0)::bigint AS attempts, ${rupees('amount_paise')} AS amount
  FROM finance.failed_payment_case WHERE ${between('created_at')} AND pod_id IS NOT NULL GROUP BY pod_id ORDER BY cases DESC, amount DESC, pod_id LIMIT 10`;
