import { describe, expect, it } from 'vitest';
import type { Figures } from '../../src/pages/analytics-shared/format';
import type { MarketingDashboard } from '../../src/pages/dashboard-page/queries';
import {
  MAX_INSIGHTS,
  MIN_LEADS,
  MIN_SAMPLE,
  buildInsights,
  weekOnWeek,
  type Insight,
  type InsightInput,
} from '../../src/pages/dashboard-page/insights';
import { makeDashboardTrend, makeMarketingDashboard } from '../mocks';

/** Plain, deterministic formats, so an assertion reads the exact var handed to the copy. */
const figures: Figures = {
  count: (value) => value.toLocaleString('en-IN'),
  percent: (value) => `${value}%`,
  usd: (value) => `$${value.toFixed(2)}`,
  inr: (value) => `₹${value}`,
};

/** A console with nothing to say: nothing failed or waiting, a post queued, and every sample too small to read. */
const quietBoard = (): MarketingDashboard => {
  const base = makeMarketingDashboard();
  return {
    ...base,
    links: { ...base.links, total_clicks: MIN_SAMPLE - 1, conversions: 0 },
    campaigns: { ...base.campaigns, failed: 0, recipients: MIN_SAMPLE - 1 },
    social: { ...base.social, failed: 0, attention: 0, connected: 2, upcoming: 3, by_platform: [{ label: 'INSTAGRAM', count: 40 }] },
    leads: { ...base.leads, found: MIN_LEADS - 1 },
    runs: { awaiting_approval: 0, running: 1, completed: 4, failed: 0, spend: 0 },
    inbox: { open: 0, flagged: 0, unassigned: 0, mine: 0, open_dms: 0 },
  };
};

type Changes = { [K in keyof MarketingDashboard]?: Partial<MarketingDashboard[K]> };

/** The quiet board with only the named figures changed. */
const boardWith = (changes: Changes): MarketingDashboard => {
  const board = quietBoard();
  return {
    ...board,
    links: { ...board.links, ...changes.links },
    campaigns: { ...board.campaigns, ...changes.campaigns },
    social: { ...board.social, ...changes.social },
    leads: { ...board.leads, ...changes.leads },
    runs: { ...board.runs, ...changes.runs },
    inbox: { ...board.inbox, ...changes.inbox },
  };
};

const input = (board: MarketingDashboard, over: Partial<InsightInput> = {}): InsightInput => ({
  board,
  trend: null,
  canApprove: true,
  figures,
  networkLabel: (code) => `net:${code}`,
  ...over,
});

const only = (board: MarketingDashboard, over: Partial<InsightInput> = {}): Insight => {
  const insights = buildInsights(input(board, over));
  expect(insights).toHaveLength(1);
  return insights[0];
};

describe('buildInsights', () => {
  it('says nothing when nothing stands out', () => {
    expect(buildInsights(input(quietBoard()))).toEqual([]);
  });

  it.each([
    ['failedPosts', { social: { failed: 2 } }, '/publish/calendar'],
    ['accountsAttention', { social: { attention: 1 } }, '/social/accounts'],
    ['campaignsFailed', { campaigns: { failed: 3 } }, '/campaigns/email'],
  ] as const)('flags %s as urgent, with its count and where to fix it', (id, changes, to) => {
    const count = Object.values(Object.values(changes)[0])[0];
    expect(only(boardWith(changes))).toEqual({ id, severity: 'error', count, vars: { n: String(count) }, to });
  });

  it('sends a manager to Approvals and an editor to the same runs on Activity', () => {
    const board = boardWith({ runs: { awaiting_approval: 1200 } });
    expect(only(board)).toEqual({ id: 'approvalsWaiting', severity: 'warning', count: 1200, vars: { n: '1,200' }, to: '/approvals' });
    expect(only(board, { canApprove: false }).to).toBe('/activity?status=AWAITING_APPROVAL');
  });

  it.each([
    ['inboxFlagged', { flagged: 4 }, '/social/inbox?channel=all&view=FLAGGED'],
    ['inboxUnassigned', { unassigned: 2 }, '/social/inbox?channel=all&view=UNASSIGNED'],
    ['inboxMine', { mine: 1 }, '/social/inbox?channel=all&view=MINE'],
  ] as const)('opens the Inbox on the slice behind %s', (id, inbox, to) => {
    const insight = only(boardWith({ inbox: { open: 9, ...inbox } }));
    expect(insight).toMatchObject({ id, severity: 'warning', to });
  });

  it('asks for an account before it asks for posts, and says nothing while posts are queued', () => {
    expect(only(boardWith({ social: { connected: 0, upcoming: 0 } }))).toEqual({
      id: 'connectAccount',
      severity: 'info',
      vars: {},
      to: '/social/accounts',
    });
    expect(only(boardWith({ social: { upcoming: 0 } }))).toEqual({
      id: 'nothingScheduled',
      severity: 'warning',
      vars: {},
      to: '/publish/calendar',
    });
  });

  it('reports a real week-on-week move in engagement, up as good news and down as a prompt', () => {
    expect(only(quietBoard(), { trend: makeDashboardTrend() })).toEqual({
      id: 'engagementUp',
      severity: 'success',
      vars: { change: '100%' },
      to: '/analytics/social',
    });
    const falling = makeDashboardTrend({ engagement: [...Array<number>(7).fill(40), ...Array<number>(7).fill(30), 0] });
    expect(only(quietBoard(), { trend: falling })).toMatchObject({ id: 'engagementDown', severity: 'info', vars: { change: '25%' } });
  });

  it('keeps quiet about ordinary wobble, too few days, or an empty earlier week', () => {
    const wobble = makeDashboardTrend({ engagement: [...Array<number>(7).fill(100), ...Array<number>(7).fill(105), 0] });
    expect(buildInsights(input(quietBoard(), { trend: wobble }))).toEqual([]);
    const fromNothing = makeDashboardTrend({ engagement: [...Array<number>(7).fill(0), ...Array<number>(7).fill(50), 9] });
    expect(buildInsights(input(quietBoard(), { trend: fromNothing }))).toEqual([]);
    const short = makeDashboardTrend({ engagement: Array<number>(14).fill(10) });
    expect(buildInsights(input(quietBoard(), { trend: short }))).toEqual([]);
  });

  it('reads link conversion only off enough clicks, and warns when none paid', () => {
    expect(only(boardWith({ links: { total_clicks: 1280, conversions: 42, conversion_rate: 3.3 } }))).toEqual({
      id: 'linkConversion',
      severity: 'info',
      vars: { rate: '3.3%', conversions: '42', clicks: '1,280' },
      to: '/short-links',
    });
    expect(only(boardWith({ links: { total_clicks: MIN_SAMPLE, conversions: 0 } }))).toEqual({
      id: 'linkNoConversion',
      severity: 'warning',
      vars: { clicks: '50' },
      to: '/short-links',
    });
  });

  it('reads email open and click rates only off enough recipients', () => {
    expect(only(boardWith({ campaigns: { recipients: MIN_SAMPLE, open_rate: 25, click_rate: 3.7 } }))).toEqual({
      id: 'emailRates',
      severity: 'info',
      vars: { open: '25%', click: '3.7%' },
      to: '/campaigns/email',
    });
  });

  it('names the busiest network and its share, only when there are networks to compare', () => {
    const two = boardWith({ social: { by_platform: [{ label: 'INSTAGRAM', count: 4200 }, { label: 'THREADS', count: 1400 }] } });
    expect(only(two)).toEqual({
      id: 'bestNetwork',
      severity: 'info',
      vars: { network: 'net:INSTAGRAM', share: '75%', days: '30' },
      to: '/analytics/social',
    });
    const silent = boardWith({ social: { by_platform: [{ label: 'INSTAGRAM', count: 0 }, { label: 'THREADS', count: 0 }] } });
    expect(buildInsights(input(silent))).toEqual([]);
  });

  it('gives the qualified share of the leads found once there are enough of them', () => {
    expect(only(boardWith({ leads: { found: 40, qualified: 13, qualified_score: 70 } }))).toEqual({
      id: 'qualifiedLeads',
      severity: 'info',
      vars: { share: '33%', found: '40', score: '70' },
      to: '/leads/instagram',
    });
  });

  it('prices the AI steps of the window once they cost something', () => {
    expect(only(boardWith({ runs: { spend: 412 } }))).toEqual({
      id: 'aiSpend',
      severity: 'info',
      vars: { spend: '$412.00', days: '30' },
      to: '/analytics/automation',
    });
  });

  it('ranks urgent first, then what needs a look, good news, and the rest, keeping rule order inside each', () => {
    const busy = boardWith({
      runs: { spend: 5, awaiting_approval: 1 },
      social: { failed: 1, upcoming: 0 },
      campaigns: { failed: 1 },
      inbox: { open: 2, unassigned: 2 },
    });
    const ids = buildInsights(input(busy, { trend: makeDashboardTrend() }), 20).map((insight) => insight.id);
    expect(ids).toEqual(['failedPosts', 'campaignsFailed', 'approvalsWaiting', 'inboxUnassigned', 'nothingScheduled', 'engagementUp', 'aiSpend']);
  });

  it('lists at most MAX_INSIGHTS, dropping the least urgent', () => {
    const everything = boardWith({
      social: { failed: 1, attention: 1, by_platform: [{ label: 'X', count: 2 }, { label: 'THREADS', count: 1 }] },
      campaigns: { failed: 1, recipients: 500, open_rate: 20, click_rate: 2 },
      runs: { awaiting_approval: 1, spend: 1 },
      inbox: { open: 3, flagged: 1, unassigned: 1, mine: 1 },
      leads: { found: 20, qualified: 5 },
    });
    const insights = buildInsights(input(everything));
    expect(insights).toHaveLength(MAX_INSIGHTS);
    expect(insights.map((insight) => insight.severity)).toEqual(['error', 'error', 'error', 'warning', 'warning', 'warning']);
    expect(insights.map((insight) => insight.id)).not.toContain('inboxMine');
  });
});

describe('weekOnWeek', () => {
  it('compares the last seven whole days with the seven before, leaving today out', () => {
    // Today (the last value) is huge, and must not count.
    expect(weekOnWeek([...Array<number>(7).fill(10), ...Array<number>(7).fill(15), 1000])).toBe(50);
  });

  it('has no answer without two whole weeks, or with nothing to compare against', () => {
    expect(weekOnWeek(undefined)).toBeNull();
    expect(weekOnWeek(Array<number>(14).fill(3))).toBeNull();
    expect(weekOnWeek([...Array<number>(7).fill(0), ...Array<number>(7).fill(4), 0])).toBeNull();
  });
});
