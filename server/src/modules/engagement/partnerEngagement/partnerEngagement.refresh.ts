import type { Types } from 'mongoose';
import { logs } from '@observability/log';
import { startClusterJob } from '@utils/clusterJob';
import { EngagementPartnerModel } from './partnerEngagement.model';
import { readPartners, type PartnerBase } from './partnerEngagement.sources';
import {
  EMPTY_PODS,
  EMPTY_SALES,
  EMPTY_USER,
  distinctIds,
  podsByClubAdmin,
  podsByHostUser,
  podsByVenue,
  salesByBrand,
  tallyByUser,
  type PodTally,
  type SalesTally,
  type UserTally,
} from './partnerEngagement.metrics';

/** How often the sweep rewrites every row. */
export const REFRESH_INTERVAL_MS = 30 * 60_000;
const FIRST_REFRESH_DELAY_MS = 2 * 60_000;
const WRITE_BATCH = 500;

interface Tallies {
  pods: PodTally;
  clubs: number;
  sales: SalesTally;
  user: UserTally;
}

/** The latest of the dates given, or null when there are none. */
export function latest(...dates: (Date | null | undefined)[]): Date | null {
  let best: Date | null = null;
  for (const date of dates) if (date && (!best || date > best)) best = date;
  return best;
}

/** One partner's row, as the table reads it. */
export function buildRow(base: PartnerBase, tallies: Tallies, now: Date) {
  const { pods, sales, user } = tallies;
  return {
    key: `${base.kind}:${String(base.ref_id)}`,
    ...base,
    pods_total: pods.total,
    pods_conducted: pods.conducted,
    pods_upcoming: pods.upcoming,
    pods_last_30d: pods.last_30d,
    last_pod_at: pods.last_pod_at,
    next_pod_at: pods.next_pod_at,
    clubs_count: tallies.clubs,
    units_sold: sales.units,
    orders_count: sales.orders,
    revenue: sales.revenue,
    last_sale_at: sales.last_sale_at,
    ...user,
    last_activity_at: latest(user.last_seen_at, user.last_event_at, pods.last_pod_at, sales.last_sale_at),
    refreshed_at: now,
  };
}

const idsOf = (partners: PartnerBase[], kind: PartnerBase['kind'], pick: (p: PartnerBase) => Types.ObjectId | null) =>
  distinctIds(partners.filter((p) => p.kind === kind).map(pick));

/** Read every partner and every number, then rewrite the whole table. Returns how many rows it wrote. */
export async function refreshEngagementPartners(now: Date = new Date()): Promise<number> {
  const partners = await readPartners();
  const userOf = (p: PartnerBase) => p.user_id;
  const refOf = (p: PartnerBase) => p.ref_id;
  const [hostPods, venuePods, clubAdmin, sales, users] = await Promise.all([
    podsByHostUser(idsOf(partners, 'HOST', userOf), now),
    podsByVenue(idsOf(partners, 'VENUE', refOf), now),
    podsByClubAdmin(idsOf(partners, 'CLUB_ADMIN', userOf), now),
    salesByBrand(idsOf(partners, 'BRAND', refOf)),
    tallyByUser(distinctIds(partners.map(userOf)), now),
  ]);
  const podsFor: Record<PartnerBase['kind'], (p: PartnerBase) => PodTally | undefined> = {
    HOST: (p) => hostPods.get(String(p.user_id)),
    VENUE: (p) => venuePods.get(String(p.ref_id)),
    CLUB_ADMIN: (p) => clubAdmin.pods.get(String(p.user_id)),
    BRAND: () => undefined,
  };
  const rows = partners.map((p) =>
    buildRow(
      p,
      {
        pods: podsFor[p.kind](p) ?? EMPTY_PODS,
        clubs: p.kind === 'CLUB_ADMIN' ? (clubAdmin.clubs.get(String(p.user_id)) ?? 0) : 0,
        sales: p.kind === 'BRAND' ? (sales.get(String(p.ref_id)) ?? EMPTY_SALES) : EMPTY_SALES,
        user: (p.user_id && users.get(String(p.user_id))) || EMPTY_USER,
      },
      now
    )
  );
  for (let start = 0; start < rows.length; start += WRITE_BATCH) {
    const batch = rows.slice(start, start + WRITE_BATCH).map((row) => ({
      updateOne: { filter: { key: row.key }, update: { $set: row }, upsert: true },
    }));
    // eslint-disable-next-line no-await-in-loop -- bounded batches, one after another, so a big refresh never floods Mongo
    await EngagementPartnerModel.bulkWrite(batch, { ordered: false });
  }
  // A partner no longer approved (or deleted) drops out: every live row was just stamped `now`.
  await EngagementPartnerModel.deleteMany({ refreshed_at: { $lt: now } });
  logs.server.info('partner-engagement', 'refresh', { rows: rows.length });
  return rows.length;
}

/** Start the sweep on the scheduler leader. A no-op under NODE_ENV=test. */
export function startEngagementRefreshScheduler(): () => void {
  return startClusterJob({
    component: 'partner-engagement',
    operation: 'refresh',
    firstDelayMs: FIRST_REFRESH_DELAY_MS,
    intervalMs: REFRESH_INTERVAL_MS,
    run: () => refreshEngagementPartners(),
  });
}
