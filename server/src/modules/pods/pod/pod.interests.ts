/**
 * Which pods lead a member's feed: the ones still to come (or running) whose
 * club is on something they picked in the sign-up survey.
 */
import type { GraphQLContext } from '@context';
import { loadClub } from '@modules/clubs/club/club.loaders';
import { matchedFirst, viewerInterests } from '@modules/pods/category/category.interests';
import { POD_LIVE_TAIL_MS } from './pod.lifecycle';

export interface InterestPod {
  club_id?: string | null;
  pod_date_time?: string | null;
  pod_end_date_time?: string | null;
}

/** A pod that is over is never promoted, so history keeps its date order. */
function isOver(pod: InterestPod): boolean {
  const end = pod.pod_end_date_time
    ? Date.parse(pod.pod_end_date_time)
    : Date.parse(pod.pod_date_time ?? '') + POD_LIVE_TAIL_MS;
  return end < Date.now();
}

export async function podMatchesViewer(ctx: GraphQLContext, pod: InterestPod): Promise<boolean> {
  const interests = await viewerInterests(ctx);
  if (!interests || isOver(pod)) return false;
  // Batched and primed with the page's other clubs, so this is not a read per pod.
  return interests.matchesClub(await loadClub(ctx, pod.club_id));
}

/** Lists that belong to one host, venue or club are not discovery. */
interface PodScope {
  host_user_id?: string | null;
  venue_id?: string | null;
  club_id?: string | null;
}

export async function rankPodsForViewer<T extends InterestPod | null>(
  ctx: GraphQLContext,
  filter: PodScope | null | undefined,
  rows: T[]
): Promise<T[]> {
  if (filter?.host_user_id || filter?.venue_id || filter?.club_id) return rows;
  if (!(await viewerInterests(ctx))) return rows;
  const matches = await Promise.all(rows.map(async (pod) => (pod ? podMatchesViewer(ctx, pod) : false)));
  return matchedFirst(rows, (_pod, index) => matches[index]);
}
