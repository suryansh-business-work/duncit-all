import { RENEW_WINDOW_MS, planRank, type PaidVenuePlanKey, type VenuePlanKey } from './venuePlan.constants';
import type { IVenuePlanHolding } from './venuePlan.model';

/** The dates and the money of a plan. Pure: every caller passes the time in. */

export type HeldTerm = Pick<IVenuePlanHolding, 'plan' | 'starts_at' | 'ends_at' | 'value_paise'>;

interface RunningTerm {
  plan: VenuePlanKey;
  starts_at: Date;
  ends_at: Date;
  value_paise: number;
}

/** The paid term running at `now`, or null for a venue on Free or whose plan ended. */
export function runningTerm(held: HeldTerm | null | undefined, now: Date): RunningTerm | null {
  if (!held?.starts_at || !held.ends_at || held.plan === 'FREE' || held.ends_at <= now) return null;
  return { plan: held.plan, starts_at: held.starts_at, ends_at: held.ends_at, value_paise: held.value_paise };
}

/** BUY starts a plan, UPGRADE replaces a lower one, RENEW adds a year. The other two cannot be bought now. */
export type PlanMove = 'BUY' | 'UPGRADE' | 'RENEW' | 'RENEW_LATER' | 'COVERED';

export function planMove(held: HeldTerm | null | undefined, plan: PaidVenuePlanKey, now: Date): PlanMove {
  const running = runningTerm(held, now);
  if (!running) return 'BUY';
  if (planRank(plan) > planRank(running.plan)) return 'UPGRADE';
  if (plan !== running.plan) return 'COVERED';
  return running.ends_at.getTime() - now.getTime() <= RENEW_WINDOW_MS ? 'RENEW' : 'RENEW_LATER';
}

/** What the unused part of the running term is worth, never more than the new price. */
function unusedValue(running: RunningTerm, price: number, now: Date): number {
  const term = running.ends_at.getTime() - running.starts_at.getTime();
  const left = Math.min(term, running.ends_at.getTime() - now.getTime());
  return Math.min(price, Math.floor((running.value_paise * left) / term));
}

export interface PlanQuote {
  price_paise: number;
  credit_paise: number;
  gst_pct: number;
  gst_paise: number;
  total_paise: number;
}

/** The bill for a year of a plan: the price, less what an upgrade leaves unused, plus GST. */
export function quotePlan(held: HeldTerm | null | undefined, plan: PaidVenuePlanKey, price: number, gstPct: number, now: Date): PlanQuote {
  const running = runningTerm(held, now);
  const credit = running && planMove(held, plan, now) === 'UPGRADE' ? unusedValue(running, price, now) : 0;
  const taxable = price - credit;
  const gst = Math.round((taxable * gstPct) / 100);
  return { price_paise: price, credit_paise: credit, gst_pct: gstPct, gst_paise: gst, total_paise: taxable + gst };
}

const yearAfter = (from: Date): Date => {
  const end = new Date(from);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  return end;
};

/**
 * The term a received payment leaves the venue with. The same plan gains a
 * year after its current end; a higher one starts now. Null when the venue
 * already holds a higher plan, so the money needs a person's decision.
 */
export function termAfter(held: HeldTerm | null | undefined, plan: PaidVenuePlanKey, price: number, now: Date): RunningTerm | null {
  const running = runningTerm(held, now);
  if (running?.plan === plan) {
    return { ...running, ends_at: yearAfter(running.ends_at), value_paise: running.value_paise + price };
  }
  if (running && planRank(running.plan) > planRank(plan)) return null;
  return { plan, starts_at: now, ends_at: yearAfter(now), value_paise: price };
}
