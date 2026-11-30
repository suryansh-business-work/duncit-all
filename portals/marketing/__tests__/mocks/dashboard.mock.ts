import type { MockedResponse } from '@apollo/client/testing';
import {
  MARKETING_DASHBOARD,
  type DashboardTrend,
  type MarketingDashboard,
} from '../../src/pages/dashboard-page/queries';

export const makeMarketingDashboard = (
  over: Partial<MarketingDashboard> = {},
): MarketingDashboard => ({
  days: 30,
  links: {
    total_clicks: 1280,
    unique_visitors: 940,
    conversions: 42,
    revenue: 63000,
    conversion_rate: 3.3,
    active: 12,
    total: 15,
    daily: [
      { date: '2026-07-31', count: 400 },
      { date: '2026-08-01', count: 880 },
    ],
    platforms: [
      { label: 'Instagram', count: 900 },
      { label: 'Direct', count: 380 },
    ],
    countries: [{ label: 'IN', count: 1100 }],
    top: [
      { id: 'sl1', label: 'Diwali pod push', code: 'aB3xY9Zq', clicks: 700, revenue: 45000 },
      { id: 'sl2', label: 'Poster run', code: 'Zq7mKp2a', clicks: 300, revenue: 0 },
    ],
  },
  campaigns: {
    sent: 6,
    scheduled: 2,
    failed: 1,
    recipients: 8400,
    opens: 2100,
    clicks: 310,
    open_rate: 25,
    click_rate: 3.7,
    recent: [
      {
        campaign_id: 'camp-1',
        name: 'Badminton Launch',
        sent_at: '2026-08-01T09:00:00.000Z',
        recipient_count: 4000,
        open_count: 1200,
        click_count: 180,
        open_rate: 30,
      },
    ],
  },
  audience: { lists: 4 },
  ads: { live: 3, pending: 2 },
  social: {
    connected: 3,
    attention: 1,
    posts: 24,
    engagement: 5600,
    views: 41000,
    by_platform: [
      { label: 'INSTAGRAM', count: 4200 },
      { label: 'THREADS', count: 1400 },
    ],
    published: 9,
    upcoming: 4,
    failed: 1,
  },
  leads: {
    found: 37,
    qualified: 12,
    qualified_score: 70,
    by_status: [
      { label: 'NEW', count: 30 },
      { label: 'CONTACTED', count: 5 },
      { label: 'CONVERTED', count: 2 },
    ],
  },
  runs: { awaiting_approval: 2, running: 0, completed: 18, failed: 3, spend: 412 },
  inbox: { open: 14, flagged: 3, unassigned: 5, mine: 2, open_dms: 6 },
  ...over,
});

/**
 * The trend read's series: 15 days, the last one today. Engagement doubles
 * from the first whole week to the second (70 → 140), so the dashboard has a
 * week-on-week move to report.
 */
export const makeDashboardTrend = (over: Partial<DashboardTrend['daily']> = {}): DashboardTrend => {
  // 17 – 31 July: real calendar days, as the server sends them.
  const days = Array.from({ length: 15 }, (_unused, index) => `2026-07-${index + 17}`);
  return {
    window: { days },
    daily: {
      engagement: [...Array<number>(7).fill(10), ...Array<number>(7).fill(20), 5],
      new_leads: Array<number>(15).fill(1),
      clicks: Array<number>(15).fill(4),
      ...over,
    },
  };
};

const typedTrend = (trend: DashboardTrend) => ({
  __typename: 'MarketingAnalyticsOverview',
  window: { __typename: 'MarketingAnalyticsWindow', ...trend.window },
  daily: { __typename: 'MarketingAnalyticsOverviewDaily', ...trend.daily },
});

const typed = (board: MarketingDashboard) => ({
  __typename: 'MarketingDashboard',
  days: board.days,
  links: {
    __typename: 'MarketingDashboardLinks',
    ...board.links,
    daily: board.links.daily.map((d) => ({ __typename: 'MarketingDashboardDaily', ...d })),
    platforms: board.links.platforms.map((p) => ({ __typename: 'MarketingDashboardPoint', ...p })),
    countries: board.links.countries.map((c) => ({ __typename: 'MarketingDashboardPoint', ...c })),
    top: board.links.top.map((t) => ({ __typename: 'MarketingDashboardTopLink', ...t })),
  },
  campaigns: {
    __typename: 'MarketingDashboardCampaigns',
    ...board.campaigns,
    recent: board.campaigns.recent.map((r) => ({
      __typename: 'MarketingDashboardRecentCampaign',
      ...r,
    })),
  },
  audience: { __typename: 'MarketingDashboardAudience', ...board.audience },
  ads: { __typename: 'MarketingDashboardAds', ...board.ads },
  social: {
    __typename: 'MarketingDashboardSocial',
    ...board.social,
    by_platform: board.social.by_platform.map((p) => ({ __typename: 'MarketingDashboardPoint', ...p })),
  },
  leads: {
    __typename: 'MarketingDashboardLeads',
    ...board.leads,
    by_status: board.leads.by_status.map((p) => ({ __typename: 'MarketingDashboardPoint', ...p })),
  },
  runs: { __typename: 'MarketingDashboardRuns', ...board.runs },
  inbox: { __typename: 'MarketingDashboardInbox', ...board.inbox },
});

interface DashboardMockOptions {
  pending?: boolean;
  failWith?: string;
  /** The trend read's series; the default is makeDashboardTrend(). */
  trend?: DashboardTrend;
  /** Asserts on the variables the page sent; any variables match by default. */
  variables?: (vars: Record<string, unknown>) => boolean;
}

export const marketingDashboardMock = (
  over: Partial<MarketingDashboard> = {},
  opts: DashboardMockOptions = {},
): MockedResponse => ({
  request: { query: MARKETING_DASHBOARD, variables: opts.variables ?? (() => true) },
  ...(opts.failWith
    ? { result: { errors: [{ message: opts.failWith }] } }
    : {
        result: {
          data: {
            marketingAnalyticsOverview: typedTrend(opts.trend ?? makeDashboardTrend()),
            marketingDashboard: typed(makeMarketingDashboard(over)),
          },
        },
      }),
  ...(opts.pending ? { delay: Infinity } : {}),
  maxUsageCount: 20,
});
