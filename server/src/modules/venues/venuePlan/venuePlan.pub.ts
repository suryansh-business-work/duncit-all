import { planFeatures, planRank, type VenuePlanKey } from './venuePlan.constants';
import { runningTerm } from './venuePlan.math';
import type { IVenuePlanHolding, IVenuePlanPurchase } from './venuePlan.model';

/** What a plan and its payments look like outside the server. */

const DAY_MS = 24 * 60 * 60 * 1000;

const iso = (date: Date | null | undefined) => date?.toISOString() ?? null;

export const purchasePub = (row: IVenuePlanPurchase) => ({
  id: row._id.toHexString(),
  venue_id: row.venue_id.toHexString(),
  plan: row.plan,
  price_paise: row.price_paise,
  credit_paise: row.credit_paise,
  gst_pct: row.gst_pct,
  gst_paise: row.gst_paise,
  total_paise: row.total_paise,
  method: row.method,
  status: row.status,
  reference: row.reference || row.razorpay_payment_id,
  note: row.note,
  recorded_by_id: row.recorded_by_id || null,
  paid_at: iso(row.paid_at),
  starts_at: iso(row.starts_at),
  ends_at: iso(row.ends_at),
  created_at: row.created_at.toISOString(),
});

/** The plan a venue is on, as the venue and the console both read it. */
export function statusPub(venueId: string, held: IVenuePlanHolding | null, now: Date) {
  const running = runningTerm(held, now);
  const plan: VenuePlanKey = running?.plan ?? 'FREE';
  const requested = held?.requested_plan ?? null;
  /** The term to show dates for: the running one, or the one that ended. */
  const last = held?.ends_at ? held : null;
  const stopped = last ? 'EXPIRED' : 'FREE';
  return {
    venue_id: venueId,
    plan,
    status: running ? 'ACTIVE' : stopped,
    features: planFeatures(plan),
    starts_at: iso(last?.starts_at),
    ends_at: iso(last?.ends_at),
    days_left: running ? Math.ceil((running.ends_at.getTime() - now.getTime()) / DAY_MS) : null,
    last_plan: last?.plan ?? null,
    requested_plan: requested,
    payment_pending: requested !== null && planRank(requested) > planRank(plan),
  };
}
