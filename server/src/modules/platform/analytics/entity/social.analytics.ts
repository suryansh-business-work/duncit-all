import type { AnalyticsWindow } from './window';
import { countOf, median, splitPeriod, type CountRow, type PeriodTotals } from './aggregates';
import { kpi, linkEverything, total, trend, type AnalyticsKpi, type AnalyticsTrend, type EntityAnalyticsSections } from './shapes';
import {
  accountFigures,
  deletedPostDays,
  followerLevels,
  loadFollowerEdges,
  loadPostInsights,
  loadQualityScores,
  loadSocialAccounts,
  postsByStatus,
  publishedDays,
  reactionDays,
  type SocialAccountRow,
} from './social.data';
import {
  autoReplyDays,
  commentDays,
  commentMix,
  countUnreadChats,
  loadReplyWaits,
  messageDays,
  type ReplyWaits,
} from './social.inbox';
import { SOCIAL_LINKS, accountLeaderboard, growthOf, socialBreakdowns, type Growth } from './social.sections';

/**
 * Analytics > Social Media: the accounts Duncit posts from, what went out on
 * them and how it did, and how the people who wrote back were answered.
 */

const waitOf = (rows: readonly ReplyWaits[], current: boolean) =>
  median(rows.filter((row) => row._id === current).flatMap((row) => row.waits));

const isConnected = (account: SocialAccountRow) => account.status === 'CONNECTED';
const needsAttention = (account: SocialAccountRow) => !isConnected(account) || account.unhealthy;

interface Totals {
  published: PeriodTotals;
  engagement: PeriodTotals;
  views: PeriodTotals;
  deleted: PeriodTotals;
  messages: PeriodTotals;
  replies: PeriodTotals;
  comments: PeriodTotals;
  autoReplies: PeriodTotals;
}

interface KpiInput extends Totals {
  accounts: readonly SocialAccountRow[];
  growth: readonly Growth[];
  waits: readonly ReplyWaits[];
  unread: number;
}

function socialKpis({ accounts, growth, waits, unread, ...totals }: KpiInput): AnalyticsKpi[] {
  const { published, engagement, deleted, messages, comments, autoReplies } = totals;
  const worse = { higherIsBetter: false } as const;
  const accountsLink = { link: SOCIAL_LINKS.accounts };
  const chats = { link: SOCIAL_LINKS.messages };
  return [
    kpi('soc_connected', accounts.filter(isConnected).length, null, accountsLink),
    kpi('soc_attention', accounts.filter(needsAttention).length, null, { ...worse, ...accountsLink }),
    kpi('soc_followers', total(accounts.map((account) => account.followers)), null),
    kpi('soc_follower_growth', total(growth.map((row) => row.now)), total(growth.map((row) => row.before))),
    kpi('soc_published', published.now, published.before, { link: SOCIAL_LINKS.calendar }),
    kpi('soc_engagement', engagement.now, engagement.before),
    kpi('soc_deleted_posts', deleted.now, deleted.before, { ...worse, link: SOCIAL_LINKS.campaigns }),
    kpi('soc_messages', messages.now, messages.before, chats),
    kpi('soc_reply_time', waitOf(waits, true), waitOf(waits, false), { ...worse, ...chats, format: 'DURATION' }),
    kpi('soc_unread_chats', unread, null, { ...worse, ...chats }),
    kpi('soc_comments', comments.now, comments.before, { link: SOCIAL_LINKS.comments }),
    kpi('soc_auto_replies', autoReplies.now, autoReplies.before, { link: SOCIAL_LINKS.automation }),
  ];
}

function socialTrends(levels: number[], totals: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  const reactions = [
    { key: 'soc_engagement', values: totals.engagement.series },
    { key: 'soc_views', values: totals.views.series },
  ];
  const inbox = [
    { key: 'soc_messages', values: totals.messages.series },
    { key: 'soc_replies', values: totals.replies.series },
    { key: 'soc_comments', values: totals.comments.series },
  ];
  return [
    trend('soc_audience', window, [{ key: 'soc_followers', values: levels }]),
    trend('soc_reactions', window, reactions),
    trend('soc_inbox', window, inbox, 'COUNT', SOCIAL_LINKS.messages),
  ];
}

async function loadTotals(window: AnalyticsWindow, ids: readonly string[]): Promise<Totals> {
  const [published, deleted, reactions, messages, comments, autoReplies] = await Promise.all([
    publishedDays(window),
    deletedPostDays(window),
    reactionDays(window, ids),
    messageDays(window),
    commentDays(window, ids),
    autoReplyDays(window, ids),
  ]);
  const counted = (rows: readonly CountRow[]) => splitPeriod(rows, window, countOf);
  return {
    published: counted(published),
    engagement: splitPeriod(reactions, window, (row) => row.engagement),
    views: splitPeriod(reactions, window, (row) => row.views),
    deleted: counted(deleted),
    messages: splitPeriod(messages, window, (row) => row.received),
    replies: splitPeriod(messages, window, (row) => row.replies),
    comments: counted(comments),
    autoReplies: counted(autoReplies),
  };
}

export async function socialAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to } = window;
  const accounts = await loadSocialAccounts();
  const ids = accounts.map((account) => account.id);
  const [totals, posts, insights, scores, comments] = await Promise.all([
    loadTotals(window, ids),
    postsByStatus(),
    loadPostInsights(window, ids),
    loadQualityScores(from, to),
    commentMix(from, to, ids),
  ]);
  const [levels, edges, figures, waits, unread] = await Promise.all([
    followerLevels(window, ids),
    loadFollowerEdges(window, ids),
    accountFigures(from, to, ids),
    loadReplyWaits(window),
    countUnreadChats(),
  ]);
  const growth = new Map(edges.map((edge) => [edge._id, growthOf(edge)]));
  return linkEverything(
    {
      kpis: socialKpis({ ...totals, accounts, growth: [...growth.values()], waits, unread }),
      trends: socialTrends(levels, totals, window),
      breakdowns: socialBreakdowns({ accounts, posts, insights, comments, scores }),
      leaderboard: accountLeaderboard(accounts, figures, growth),
    },
    SOCIAL_LINKS.page
  );
}
