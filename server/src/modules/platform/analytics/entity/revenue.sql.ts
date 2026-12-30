import { between, dayOf, rupees } from './reportSql';

/**
 * What `revenue.data` asks PostgreSQL. `$1` and `$2` are the period and `$3` of
 * a per-day question is the time zone. The settlement version from which a
 * release carries pod-level totals comes last.
 */
const CAPTURED = "status IN ('SUCCESS', 'REFUNDED')";

const MONEY = `
  ${rupees('total_paise', CAPTURED)} AS collected, ${rupees('gst_paise', CAPTURED)} AS gst,
  count(*) FILTER (WHERE ${CAPTURED}) AS captured, count(*) FILTER (WHERE status = 'FAILED') AS failed
  FROM finance.payment WHERE status IN ('SUCCESS', 'REFUNDED', 'FAILED') AND ${between('created_at')}`;
const REFUNDS = `${rupees('amount_paise')} AS amount, count(*) AS count FROM finance.payment_refund WHERE ${between('refunded_at')}`;

/** An amount of the frozen breakdown, which is in rupees. */
const settled = (field: string) => `coalesce((breakdown->>'${field}')::numeric, 0)`;
const released = (version: string) => `
  ${rupees('coalesce(approved_amount_paise, amount_requested_paise)')} AS released,
  coalesce(sum(CASE WHEN (breakdown->>'version')::numeric >= ${version} THEN ${settled('duncit_revenue')} - ${settled('club_admin_amount')}
                    ELSE ${settled('duncit_amount')} END) FILTER (WHERE kind = 'HOST_PAYMENT'), 0)::float8 AS duncit,
  coalesce(sum(${settled('gst_amount')}) FILTER (WHERE kind = 'HOST_PAYMENT'), 0)::float8 AS settled_gst
  FROM finance.payment_release WHERE status = 'APPROVED' AND ${between('reviewed_at')}`;

export const MONEY_TOTALS = `SELECT ${MONEY}`;
export const MONEY_DAYS = `SELECT ${dayOf('created_at', '$3')} AS _id, ${MONEY} GROUP BY 1`;

/** A buyer without an account is known by their email. */
export const PAYERS = `
  SELECT count(*) AS n FROM (
    SELECT DISTINCT coalesce(p.user_id, b.user_email) FROM finance.payment p LEFT JOIN restricted.payment_billing b ON b.payment_id = p.id
    WHERE p.${CAPTURED} AND ${between('p.created_at')}) payer`;

export const REFUND_TOTALS = `SELECT ${REFUNDS}`;
export const REFUND_DAYS = `SELECT ${dayOf('refunded_at', '$3')} AS _id, ${REFUNDS} GROUP BY 1`;

export const RELEASED_BY_KIND = `SELECT kind AS _id, ${released('$3')} GROUP BY 1`;
export const RELEASED_DAYS = `SELECT ${dayOf('reviewed_at', '$3')} AS _id, ${released('$4')} GROUP BY 1`;

export const RELEASES_OWED = `SELECT ${rupees('amount_requested_paise')} AS amount, count(*) AS count FROM finance.payment_release WHERE status = 'PENDING'`;
export const WALLETS_OWED = `
  SELECT ${rupees('balance_minor')} AS amount, count(*) AS count FROM finance.account_balance
  WHERE account_id LIKE 'USER:%:WALLET:INR' AND balance_minor > 0`;
export const WITHDRAWALS_OWED = `SELECT ${rupees('amount_paise')} AS amount, count(*) AS count FROM finance.withdrawal WHERE status = 'PENDING'`;
export const WITHDRAWN_DAYS = `
  SELECT ${dayOf('paid_at', '$3')} AS _id, ${rupees('amount_paise')} AS amount FROM finance.withdrawal
  WHERE status = 'PAID' AND ${between('paid_at')} GROUP BY 1`;

export const PAYMENT_MIX = `
  SELECT json_build_object('gateway', gateway, 'target', target_type, 'shop', store_channel) AS _id, count(*) AS count, ${rupees('total_paise')} AS amount
  FROM finance.payment WHERE ${CAPTURED} AND ${between('created_at')} GROUP BY gateway, target_type, store_channel`;

export const POD_MONEY = `
  SELECT p.pod_id AS _id, ${rupees('p.total_paise')} AS collected, count(*) AS payments, ${rupees('r.amount_paise')} AS refunded
  FROM finance.payment p LEFT JOIN finance.payment_refund r ON r.payment_id = p.id
  WHERE p.${CAPTURED} AND ${between('p.created_at')} AND p.target_type = 'POD' AND p.pod_id IS NOT NULL GROUP BY p.pod_id`;
