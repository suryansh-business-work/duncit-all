import {
  SOCIAL_INBOX_STATUSES,
  SOCIAL_PLATFORMS,
  SOCIAL_PUBLISH_STATUSES,
  SOCIAL_SENTIMENTS,
} from '@modules/crm/marketing/social/social.types';
import { NETWORK } from '@modules/crm/marketing/campaigns/social/social.figures';
import { consoleLink } from './links';
import {
  bandSlices,
  breakdown,
  fixedSlices,
  tally,
  topSlices,
  type AnalyticsBreakdown,
  type AnalyticsLeaderboard,
  type Band,
} from './shapes';
import type { AccountFigures, FollowerEdges, SocialAccountRow } from './social.data';
import { commentsByFeeling, commentsByStatus, type CommentMix } from './social.inbox';

/** The Social Media page's charts and its ranking of accounts. */

export const SOCIAL_LINKS = {
  page: consoleLink('marketing', '/analytics/social'),
  accounts: consoleLink('marketing', '/settings/social-accounts'),
  calendar: consoleLink('marketing', '/publish/calendar'),
  campaigns: consoleLink('marketing', '/campaigns'),
  messages: consoleLink('marketing', '/dms'),
  comments: consoleLink('marketing', '/dms/comments'),
  automation: consoleLink('marketing', '/dms/automation'),
} as const;

/** A post's quality score runs from 0 to 100. */
const QUALITY_BANDS: Band[] = [
  { key: 'quality_0', min: 0 },
  { key: 'quality_40', min: 40 },
  { key: 'quality_60', min: 60 },
  { key: 'quality_80', min: 80 },
];

/** Figures are named by the console's own copy. */
const NO_NAMES: ReadonlyMap<string, string> = new Map();

export interface Growth {
  now: number;
  before: number;
}

/** What each account gained over both periods. One first read inside a period grew from that first reading. */
export function growthOf({ first, prev_open, prev_close, open, close }: FollowerEdges): Growth {
  return {
    now: close.followers - (open ?? first).followers,
    before: prev_close ? prev_close.followers - (prev_open ?? first).followers : 0,
  };
}

interface BreakdownInput {
  accounts: readonly SocialAccountRow[];
  posts: ReadonlyMap<string, number>;
  insights: ReadonlyMap<string, number>;
  comments: readonly CommentMix[];
  scores: readonly number[];
}

export function socialBreakdowns({ accounts, posts, insights, comments, scores }: BreakdownInput): AnalyticsBreakdown[] {
  const networks = tally(accounts.map((account) => account.platform));
  const feelings = [...SOCIAL_SENTIMENTS, 'none'];
  const standing = { scope: 'ALL_TIME' } as const;
  const calendar = { ordered: true, link: SOCIAL_LINKS.calendar };
  const inbox = { ordered: true, link: SOCIAL_LINKS.comments };
  return [
    breakdown('soc_accounts_by_network', fixedSlices(SOCIAL_PLATFORMS, networks), { ...standing, link: SOCIAL_LINKS.accounts }),
    breakdown('soc_posts_by_status', fixedSlices(SOCIAL_PUBLISH_STATUSES, posts), { ...standing, ...calendar }),
    breakdown('soc_post_insights', topSlices(insights, NO_NAMES, insights.size)),
    breakdown('soc_comment_status', fixedSlices(SOCIAL_INBOX_STATUSES, commentsByStatus(comments)), inbox),
    breakdown('soc_comment_feeling', fixedSlices(feelings, commentsByFeeling(comments)), inbox),
    breakdown('soc_post_quality', bandSlices(scores, QUALITY_BANDS), calendar),
  ];
}

/** Accounts in the order of what their posts earned, then of who follows them. */
export function accountLeaderboard(
  accounts: readonly SocialAccountRow[],
  figures: ReadonlyMap<string, AccountFigures>,
  growth: ReadonlyMap<string, Growth>
): AnalyticsLeaderboard {
  const ranked = accounts.map((account) => {
    const own = figures.get(account.id);
    return {
      account,
      growth: growth.get(account.id)?.now ?? 0,
      posts: own?.posts ?? 0,
      engagement: own?.engagement ?? 0,
      views: own?.with_views ? own.views : null,
    };
  });
  ranked.sort((a, b) => b.engagement - a.engagement || b.account.followers - a.account.followers);
  return {
    key: 'soc_top_accounts',
    columns: [
      { key: 'soc_engagement', format: 'COUNT' },
      { key: 'soc_posts', format: 'COUNT' },
      { key: 'soc_views', format: 'COUNT' },
      { key: 'soc_followers', format: 'COUNT' },
      { key: 'soc_growth', format: 'COUNT' },
    ],
    link: SOCIAL_LINKS.accounts,
    rows: ranked.slice(0, 10).map((row) => ({
      id: row.account.id,
      name: row.account.name,
      caption: NETWORK[row.account.platform],
      link: SOCIAL_LINKS.accounts,
      values: [row.engagement, row.posts, row.views, row.account.followers, row.growth],
    })),
  };
}
