import { between, dayOf, rupees } from './reportSql';

/** What the pages about pods and marketing ask PostgreSQL about payments. `$1` and `$2` are the period, `$3` the time zone of the per-day ones. */
const TICKETS = "finance.payment WHERE target_type = 'POD' AND status = 'SUCCESS'";

export const TICKET_MONEY = `SELECT ${rupees('total_paise')} AS total, count(*) AS count FROM ${TICKETS} AND ${between('created_at')}`;
export const TICKET_DAYS = `SELECT ${dayOf('created_at', '$3')} AS _id, ${rupees('total_paise')} AS value FROM ${TICKETS} AND ${between('created_at')} GROUP BY 1`;
/** `$1` is the pods. */
export const TICKETS_OF_PODS = `SELECT pod_id AS _id, ${rupees('total_paise')} AS revenue FROM ${TICKETS} AND pod_id = ANY ($1) GROUP BY pod_id`;

/** A refund gives the money back, but the code was still spent. */
export const COUPONS = `
  SELECT json_build_object('day', ${dayOf('p.created_at', '$3')}, 'code', c.code) AS _id, count(*) AS count, ${rupees('c.discount_paise')} AS discount
  FROM finance.payment p JOIN finance.coupon_redemption c ON c.payment_id = p.id
  WHERE c.paid AND ${between('p.created_at')} GROUP BY ${dayOf('p.created_at', '$3')}, c.code`;
