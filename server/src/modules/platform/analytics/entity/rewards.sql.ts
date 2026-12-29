import { between, dayOf, rupees } from './reportSql';

/** What `rewards.data` asks PostgreSQL. `$1` and `$2` are the period, `$3` the time zone of the per-day ones. */
const COINS = "finance.journal_entry WHERE account_id LIKE 'USER:%:COINS:COIN'";
const CARDS = "finance.journal_entry WHERE account_id LIKE 'GIFT_CARD:%'";
const coins = (only: string) => `coalesce(sum(amount_minor) FILTER (WHERE ${only}), 0)::bigint`;

export const COINS_BY_SOURCE = `
  SELECT json_build_object('type', direction, 'source', event_type) AS _id, sum(amount_minor)::bigint AS value
  FROM ${COINS} AND ${between('occurred_at')} GROUP BY direction, event_type`;
export const CHECKOUT_COINS = `
  SELECT coalesce(sum(coins_redeemed), 0)::float8 AS coins FROM finance.payment
  WHERE status IN ('SUCCESS', 'REFUNDED') AND ${between('created_at')} AND coins_redeemed > 0`;
export const CARDS_BY_TYPE = `SELECT direction AS _id, ${rupees('amount_minor')} AS value, count(*) AS count FROM ${CARDS} AND ${between('occurred_at')} GROUP BY direction`;

export const COINS_EVER = `SELECT direction AS _id, sum(amount_minor)::bigint AS value FROM ${COINS} GROUP BY direction`;
/** `$1` is where the bands start, lowest first. */
export const COIN_HOLDERS = `
  SELECT band AS _id, count(*) AS count
  FROM finance.account_balance, LATERAL (SELECT max(start)::float8 AS band FROM unnest($1::bigint[]) start WHERE start <= balance_minor) b
  WHERE account_id LIKE 'USER:%:COINS:COIN' AND balance_minor > 0 GROUP BY band`;
/** `$1` is now. A card's EXPIRED status is never stored. */
export const CARDS_LIVE = `
  SELECT CASE WHEN status = 'REDEEMED' THEN 'REDEEMED' WHEN expires_at > $1 THEN 'ACTIVE' ELSE 'EXPIRED' END AS _id, ${rupees('balance_paise')} AS value, count(*) AS count
  FROM finance.gift_card GROUP BY 1`;

export const COIN_DAYS = `
  SELECT ${dayOf('occurred_at', '$3')} AS _id, ${coins("direction = 'CREDIT'")} AS credited, ${coins("event_type = 'PAYMENT_REDEEM'")} AS spent,
         ${coins("event_type = 'COIN_EXPIRY'")} AS expired
  FROM ${COINS} AND ${between('occurred_at')} GROUP BY 1`;
export const CARD_DAYS = `
  SELECT ${dayOf('occurred_at', '$3')} AS _id, ${rupees('amount_minor', "direction = 'ISSUE'")} AS sold, ${rupees('amount_minor', "direction = 'REDEEM'")} AS redeemed
  FROM ${CARDS} AND ${between('occurred_at')} GROUP BY 1`;
export const CARD_THEMES = `
  SELECT coalesce(scope_category_id, 'SHOP') AS _id, coalesce((array_agg(scope_name ORDER BY created_at, id))[1], '') AS name, count(*) AS count
  FROM finance.gift_card WHERE ${between('created_at')} GROUP BY 1`;
