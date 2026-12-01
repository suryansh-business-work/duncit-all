import { MEETING_APPROVAL_STATUSES } from '@modules/survey/meeting.model';
import { SURVEY_KINDS } from '@modules/survey/survey.model';
import { LEAD_SURVEY_SOURCES } from '@modules/survey/leadSurveyEntry.model';
import { HOST_REQUEST_STATUSES } from '@modules/crm/hostRequest/hostRequest.model';
import { APPROVAL_TYPES } from '@modules/approval/approval.model';
import { consoleLink } from './links';
import { categoryNames } from './lookups';
import type { AnalyticsWindow } from './window';
import { countOf, splitPeriod, sumBy, type PeriodTotals } from './aggregates';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  total,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import { loadApprovals, loadHostRequests, loadMeetings, loadSurveys, type MeetingCombo } from './onboarding.data';

/**
 * Analytics > Onboarding: how people become partners. The surveys they fill,
 * the onboarding meetings they ask for and how long they wait, how interviews
 * are decided, hosts asking for another category, and the Approvals inbox.
 */

const HOME = consoleLink('onboarding', '/');
const SURVEYS = consoleLink('onboarding', '/surveys');
const MEETINGS = consoleLink('onboarding', '/meetings/calendar');
const HOST_REQUESTS = consoleLink('onboarding', '/host-requests');
const APPROVALS = consoleLink('admin', '/approvals');

const DAY_MS = 24 * 60 * 60 * 1000;
/** The Onboarding status toggles: a cancellation by staff is shown as Rejected. */
const MEETING_STANDINGS = ['REQUESTED', 'SCHEDULED', 'DONE', 'REJECTED', 'CANCELLED'];
const CATEGORY_COLUMNS = [
  'onb_category_meetings',
  'onb_category_held',
  'onb_category_approved',
  'onb_category_host_requests',
];

async function loadOnboarding(window: AnalyticsWindow) {
  const [meetings, surveys, hostRequests, approvals] = await Promise.all([
    loadMeetings(window),
    loadSurveys(window),
    loadHostRequests(window),
    loadApprovals(window),
  ]);
  return { meetings, surveys, hostRequests, approvals };
}

type Onboarding = Awaited<ReturnType<typeof loadOnboarding>>;

function onboardingFigures({ meetings, surveys, hostRequests, approvals }: Onboarding, window: AnalyticsWindow) {
  return {
    requests: splitPeriod(meetings.requests, window, (row) => row.requests),
    moved: splitPeriod(meetings.requests, window, (row) => row.moved),
    held: splitPeriod(meetings.held, window, (row) => row.held),
    waitMs: splitPeriod(meetings.held, window, (row) => row.wait_ms),
    approved: splitPeriod(meetings.decisions, window, (row) => row.approved),
    denied: splitPeriod(meetings.decisions, window, (row) => row.denied),
    surveys: splitPeriod(surveys.days, window, countOf),
    hostRequests: splitPeriod(hostRequests.days, window, countOf),
    raised: splitPeriod(approvals.days, window, countOf),
  };
}

type Figures = ReturnType<typeof onboardingFigures>;

const waitDays = (waitMs: number, held: number) => mean(waitMs / DAY_MS, held);

const approvalRate = (approved: PeriodTotals, denied: PeriodTotals) =>
  [pct(approved.now, approved.now + denied.now), pct(approved.before, approved.before + denied.before)] as const;

function onboardingKpis(figures: Figures, data: Onboarding): AnalyticsKpi[] {
  const { requests, held, waitMs, approved, denied, surveys, hostRequests } = figures;
  const { meetings } = data;
  const backlog = { higherIsBetter: false, link: MEETINGS };
  return [
    kpi('onb_surveys_filled', surveys.now, surveys.before, { link: SURVEYS }),
    kpi('onb_meeting_requests', requests.now, requests.before, { link: MEETINGS }),
    kpi('onb_waiting', meetings.waiting, null, backlog),
    kpi('onb_upcoming', meetings.upcoming, null, { link: MEETINGS }),
    kpi('onb_meetings_held', held.now, held.before, { link: MEETINGS }),
    kpi('onb_wait_days', waitDays(waitMs.now, held.now), waitDays(waitMs.before, held.before), {
      ...backlog,
      format: 'DAYS',
    }),
    kpi('onb_undecided', meetings.undecided, null, backlog),
    kpi('onb_approved', approved.now, approved.before, { link: MEETINGS }),
    kpi('onb_approval_rate', ...approvalRate(approved, denied), { format: 'PERCENT', link: MEETINGS }),
    kpi('onb_host_requests', hostRequests.now, hostRequests.before, { link: HOST_REQUESTS }),
    kpi('onb_host_requests_open', data.hostRequests.open, null, { ...backlog, link: HOST_REQUESTS }),
    kpi('onb_approvals_pending', total(data.approvals.pending.map((row) => row.count)), null, {
      ...backlog,
      link: APPROVALS,
    }),
  ];
}

function onboardingTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  const meetings = trend(
    'onb_meetings',
    window,
    [
      { key: 'onb_meeting_requests', values: figures.requests.series },
      { key: 'onb_meetings_held', values: figures.held.series },
      { key: 'onb_moved', values: figures.moved.series },
    ],
    'COUNT',
    MEETINGS
  );
  const decisions = trend(
    'onb_decisions',
    window,
    [
      { key: 'onb_approved', values: figures.approved.series },
      { key: 'onb_denied', values: figures.denied.series },
    ],
    'COUNT',
    MEETINGS
  );
  const inflow = trend('onb_inflow', window, [
    { key: 'onb_surveys_filled', values: figures.surveys.series },
    { key: 'onb_host_requests', values: figures.hostRequests.series },
    { key: 'onb_approvals_raised', values: figures.raised.series },
  ]);
  return [meetings, decisions, inflow];
}

function standingOf({ _id }: MeetingCombo): string {
  return _id.status === 'CANCELLED' && _id.by_staff ? 'REJECTED' : _id.status;
}

function onboardingBreakdowns({ meetings, surveys, hostRequests, approvals }: Onboarding): AnalyticsBreakdown[] {
  const counted = (keyOf: (combo: MeetingCombo) => string) => sumBy(meetings.combos, keyOf, (combo) => combo.count);
  const inOrder = { ordered: true, link: MEETINGS };
  return [
    breakdown('onb_meeting_status', fixedSlices(MEETING_STANDINGS, counted(standingOf)), inOrder),
    breakdown('onb_meeting_kind', fixedSlices(SURVEY_KINDS, counted(({ _id }) => _id.kind)), { link: MEETINGS }),
    breakdown('onb_approval_status', fixedSlices(MEETING_APPROVAL_STATUSES, countMap(meetings.heldDecisions)), inOrder),
    breakdown('onb_survey_source', fixedSlices(LEAD_SURVEY_SOURCES, countMap(surveys.sources)), { link: SURVEYS }),
    breakdown('onb_host_request_status', fixedSlices(HOST_REQUEST_STATUSES, countMap(hostRequests.statuses)), {
      ordered: true,
      link: HOST_REQUESTS,
    }),
    breakdown('onb_approvals_by_type', fixedSlices(APPROVAL_TYPES, countMap(approvals.pending)), {
      scope: 'ALL_TIME',
      link: APPROVALS,
    }),
  ];
}

/** The categories people apply in, by meetings asked for and extra-category requests together. */
async function categoryLeaderboard({ meetings, hostRequests }: Onboarding): Promise<AnalyticsLeaderboard> {
  const rows = new Map<string, number[]>();
  for (const row of meetings.categories) {
    rows.set(row._id.toHexString(), [row.requests, row.held, row.approved, 0]);
  }
  for (const row of hostRequests.categories) {
    const id = row._id.toHexString();
    const [asked, held, approved] = rows.get(id) ?? [0, 0, 0];
    rows.set(id, [asked, held, approved, row.count]);
  }
  const applied = (values: readonly number[]) => values[0] + values[3];
  const ranked = [...rows.entries()]
    .sort(([idA, a], [idB, b]) => applied(b) - applied(a) || b[0] - a[0] || idA.localeCompare(idB))
    .slice(0, 10);
  const names = await categoryNames(ranked.map(([id]) => id));
  return {
    key: 'onb_categories',
    columns: CATEGORY_COLUMNS.map((key) => ({ key, format: 'COUNT' as const })),
    rows: ranked.map(([id, values]) => ({ id, name: names.get(id) ?? '', caption: null, values })),
    link: HOME,
  };
}

export async function onboardingAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const data = await loadOnboarding(window);
  const figures = onboardingFigures(data, window);
  return linkEverything(
    {
      kpis: onboardingKpis(figures, data),
      trends: onboardingTrends(figures, window),
      breakdowns: onboardingBreakdowns(data),
      leaderboard: await categoryLeaderboard(data),
    },
    HOME
  );
}
