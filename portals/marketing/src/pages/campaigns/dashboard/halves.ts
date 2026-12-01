import type { CampaignRow } from '../queries';
import type { CampaignDashboard, CampaignDashboardHalves } from './queries';

/** As many as each half answers of a kind. */
const MOST = 8;

/** Ranked as the server ranks each half: what it led to, then clicks, then opens. */
const better = (a: CampaignRow, b: CampaignRow): number =>
  b.stats.conversions - a.stats.conversions || b.stats.clicked - a.stats.clicked || b.stats.opened - a.stats.opened;

const due = ({ scheduled_at }: CampaignRow): string => scheduled_at ?? '';
const sooner = (a: CampaignRow, b: CampaignRow): number => due(a).localeCompare(due(b));

/** The campaigns of both halves: what is running, due, stopped or did best does not depend on what it is. */
export function joined({ messages, posts }: CampaignDashboardHalves) {
  const halves = [messages, posts].filter((half) => half !== undefined);
  const campaigns = (pick: (half: CampaignDashboard) => readonly CampaignRow[]): CampaignRow[] => halves.flatMap(pick);
  return {
    top: campaigns((half) => half.top).sort(better).slice(0, MOST),
    upcoming: campaigns((half) => half.upcoming).sort(sooner).slice(0, MOST),
    running: campaigns((half) => half.running),
    attention: campaigns((half) => half.attention),
    drafts: halves.reduce((sum, half) => sum + half.drafts, 0),
  };
}

/** Posts, once there are any to speak of. Somebody who works with nothing else sees them from the start. */
export function postsToShow({ messages, posts }: CampaignDashboardHalves): CampaignDashboard | undefined {
  if (!posts || !messages) return posts;
  return posts.totals.campaigns + posts.previous.campaigns > 0 ? posts : undefined;
}
