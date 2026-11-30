import type { Figures } from '../analytics-shared/format';
import { DASHBOARD_LINKS, approvalsPath, inboxPath } from './links';
import type { DashboardTrend, MarketingDashboard } from './queries';

/** How much an insight asks of the reader; also the order the list is read in. */
export type InsightSeverity = 'error' | 'warning' | 'success' | 'info';

const SEVERITY_RANK: Readonly<Record<InsightSeverity, number>> = { error: 0, warning: 1, success: 2, info: 3 };

/**
 * Every insight's catalogue key, written out in full so the translation gate
 * sees each one used. The count-driven ones have `.one` / `.other` rows.
 */
export const INSIGHT_COPY = {
  failedPosts: 'marketing.dashboard.insights.failedPosts',
  accountsAttention: 'marketing.dashboard.insights.accountsAttention',
  campaignsFailed: 'marketing.dashboard.insights.campaignsFailed',
  approvalsWaiting: 'marketing.dashboard.insights.approvalsWaiting',
  inboxFlagged: 'marketing.dashboard.insights.inboxFlagged',
  inboxUnassigned: 'marketing.dashboard.insights.inboxUnassigned',
  inboxMine: 'marketing.dashboard.insights.inboxMine',
  connectAccount: 'marketing.dashboard.insights.connectAccount',
  nothingScheduled: 'marketing.dashboard.insights.nothingScheduled',
  engagementUp: 'marketing.dashboard.insights.engagementUp',
  engagementDown: 'marketing.dashboard.insights.engagementDown',
  linkNoConversion: 'marketing.dashboard.insights.linkNoConversion',
  linkConversion: 'marketing.dashboard.insights.linkConversion',
  emailRates: 'marketing.dashboard.insights.emailRates',
  bestNetwork: 'marketing.dashboard.insights.bestNetwork',
  qualifiedLeads: 'marketing.dashboard.insights.qualifiedLeads',
  aiSpend: 'marketing.dashboard.insights.aiSpend',
} as const;

export type InsightId = keyof typeof INSIGHT_COPY;

export interface Insight {
  /** Stable: the list key, and which copy it reads. */
  id: InsightId;
  severity: InsightSeverity;
  /** Picks the `.one` / `.other` row; the shown number is `vars.n`, formatted. */
  count?: number;
  /** Already formatted for the reader. */
  vars: Record<string, string>;
  /** Where acting on it starts. */
  to: string;
}

export interface InsightInput {
  board: MarketingDashboard;
  /** The daily series; absent until (or unless) it arrived. */
  trend?: DashboardTrend | null;
  /** Whether this person decides runs (Approvals) or only reads them (Activity). */
  canApprove: boolean;
  figures: Figures;
  /** A network code as the console names it. */
  networkLabel: (code: string) => string;
}

/** The most the card lists: past this it is a report, not a nudge. */
export const MAX_INSIGHTS = 6;
/** Clicks or recipients below this make a rate noise, not a finding. */
export const MIN_SAMPLE = 50;
/** Leads found below this make a share noise. */
export const MIN_LEADS = 10;
/** A week-on-week move smaller than this, in percent, is ordinary wobble. */
export const MIN_WEEKLY_CHANGE = 10;
const WEEK = 7;

type Rule = (input: InsightInput) => Insight | null;

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const share = (part: number, whole: number) => Math.round((part / whole) * 100);

/** A count-driven insight that shows only while there is something to count. */
const counted = (id: InsightId, severity: InsightSeverity, count: number, to: string, figures: Figures): Insight | null =>
  count > 0 ? { id, severity, count, vars: { n: figures.count(count) }, to } : null;

/**
 * Engagement of the last 7 whole days against the 7 before, in percent. The
 * window ends today, which is still filling up, so it is left out. Null when
 * there are not two whole weeks, or the earlier week had nothing to compare to.
 */
export function weekOnWeek(values: readonly number[] | undefined): number | null {
  const whole = (values ?? []).slice(0, -1);
  if (whole.length < WEEK * 2) return null;
  const before = sum(whole.slice(-WEEK * 2, -WEEK));
  if (before === 0) return null;
  return ((sum(whole.slice(-WEEK)) - before) / before) * 100;
}

const failedPosts: Rule = ({ board, figures }) => counted('failedPosts', 'error', board.social.failed, DASHBOARD_LINKS.calendar, figures);
const accountsAttention: Rule = ({ board, figures }) =>
  counted('accountsAttention', 'error', board.social.attention, DASHBOARD_LINKS.accounts, figures);
const campaignsFailed: Rule = ({ board, figures }) =>
  counted('campaignsFailed', 'error', board.campaigns.failed, DASHBOARD_LINKS.emailCampaigns, figures);
const approvalsWaiting: Rule = ({ board, figures, canApprove }) =>
  counted('approvalsWaiting', 'warning', board.runs.awaiting_approval, approvalsPath(canApprove), figures);
const inboxFlagged: Rule = ({ board, figures }) => counted('inboxFlagged', 'warning', board.inbox.flagged, inboxPath('FLAGGED'), figures);
const inboxUnassigned: Rule = ({ board, figures }) =>
  counted('inboxUnassigned', 'warning', board.inbox.unassigned, inboxPath('UNASSIGNED'), figures);
const inboxMine: Rule = ({ board, figures }) => counted('inboxMine', 'warning', board.inbox.mine, inboxPath('MINE'), figures);

/** Nothing to post to comes before nothing queued: the first is why the second is empty. */
const scheduling: Rule = ({ board }) => {
  if (board.social.connected === 0) return { id: 'connectAccount', severity: 'info', vars: {}, to: DASHBOARD_LINKS.accounts };
  if (board.social.upcoming === 0) return { id: 'nothingScheduled', severity: 'warning', vars: {}, to: DASHBOARD_LINKS.calendar };
  return null;
};

const engagementTrend: Rule = ({ trend, figures }) => {
  const change = weekOnWeek(trend?.daily.engagement);
  if (change === null || Math.abs(change) < MIN_WEEKLY_CHANGE) return null;
  const vars = { change: figures.percent(Math.round(Math.abs(change))) };
  // A post keeps collecting likes for days, so the newer week starts behind: down is a prompt to look, not an alarm.
  return change > 0
    ? { id: 'engagementUp', severity: 'success', vars, to: DASHBOARD_LINKS.analyticsSocial }
    : { id: 'engagementDown', severity: 'info', vars, to: DASHBOARD_LINKS.analyticsSocial };
};

const linkConversion: Rule = ({ board, figures }): Insight | null => {
  const { total_clicks: clicks, conversions, conversion_rate: rate } = board.links;
  if (clicks < MIN_SAMPLE) return null;
  if (conversions === 0) return { id: 'linkNoConversion', severity: 'warning', vars: { clicks: figures.count(clicks) }, to: DASHBOARD_LINKS.shortLinks };
  return {
    id: 'linkConversion',
    severity: 'info',
    vars: { rate: figures.percent(rate), conversions: figures.count(conversions), clicks: figures.count(clicks) },
    to: DASHBOARD_LINKS.shortLinks,
  };
};

const emailRates: Rule = ({ board, figures }) =>
  board.campaigns.recipients < MIN_SAMPLE
    ? null
    : {
        id: 'emailRates',
        severity: 'info',
        vars: { open: figures.percent(board.campaigns.open_rate), click: figures.percent(board.campaigns.click_rate) },
        to: DASHBOARD_LINKS.emailCampaigns,
      };

/** Only worth saying when there are networks to compare; the server lists them busiest first. */
const bestNetwork: Rule = ({ board, figures, networkLabel }) => {
  const rows = board.social.by_platform;
  const total = sum(rows.map((row) => row.count));
  if (rows.length < 2 || total === 0) return null;
  return {
    id: 'bestNetwork',
    severity: 'info',
    vars: { network: networkLabel(rows[0].label), share: figures.percent(share(rows[0].count, total)), days: figures.count(board.days) },
    to: DASHBOARD_LINKS.analyticsSocial,
  };
};

const qualifiedLeads: Rule = ({ board, figures }) => {
  const { found, qualified, qualified_score: score } = board.leads;
  if (found < MIN_LEADS) return null;
  return {
    id: 'qualifiedLeads',
    severity: 'info',
    vars: { share: figures.percent(share(qualified, found)), found: figures.count(found), score: figures.count(score) },
    to: DASHBOARD_LINKS.igLeads,
  };
};

const aiSpend: Rule = ({ board, figures }) =>
  board.runs.spend > 0
    ? { id: 'aiSpend', severity: 'info', vars: { spend: figures.usd(board.runs.spend), days: figures.count(board.days) }, to: DASHBOARD_LINKS.analyticsAutomation }
    : null;

/** In priority order: within one severity, the earlier rule is read first. */
const RULES: readonly Rule[] = [
  failedPosts,
  accountsAttention,
  campaignsFailed,
  approvalsWaiting,
  inboxFlagged,
  inboxUnassigned,
  inboxMine,
  scheduling,
  engagementTrend,
  linkConversion,
  emailRates,
  bestNetwork,
  qualifiedLeads,
  aiSpend,
];

/**
 * The few observations worth acting on, most urgent first: only what the data
 * supports, so a quiet console gets an empty list rather than filler.
 */
export function buildInsights(input: InsightInput, limit = MAX_INSIGHTS): Insight[] {
  const found = RULES.map((rule) => rule(input)).filter((insight): insight is Insight => insight !== null);
  // A stable sort keeps rule order inside each severity.
  found.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  return found.slice(0, limit);
}
