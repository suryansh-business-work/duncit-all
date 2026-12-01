import { subDays } from 'date-fns';
import { LOGIN_ACTIVITY_RETENTION_DAYS } from '@modules/access/auth/login-activity/loginActivity.model';
import { PORTAL_SECURITY_RETENTION_DAYS } from '@modules/portals/portalSecurity/portalSecurity.constants';
import { countOf, splitPeriod } from './aggregates';
import type { AnalyticsWindow } from './window';
import {
  kpi,
  linkEverything,
  mean,
  pct,
  trend,
  type AnalyticsKpi,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  countAccounts,
  countRequestsWaiting,
  loadCheckPortals,
  loadChecks,
  loadDecisions,
  loadLoginMix,
  loadLogins,
  loadProtection,
  loadRecentCodes,
  loadRequestMix,
  loadRequests,
} from './signInSecurity.data';
import { AUTHENTICATION, consoleLeaderboard, PAGE, REQUESTS, securityBreakdowns, USERS } from './signInSecurity.sections';

/**
 * Analytics > Sign-in Security: how people sign in and from where, how many
 * accounts are protected by an authenticator app, and whether the Security
 * Verification on the consoles is passed, refused or waiting for a decision.
 */

const PERCENT = { format: 'PERCENT' } as const;

/**
 * The comparison period's figure, or null when its rows have already been
 * removed. A drop to nothing would be the retention limit, not a change.
 */
const comparison = (window: AnalyticsWindow, keptDays: number) => {
  const kept = window.prevFrom >= subDays(new Date(), keptDays);
  return (value: number) => (kept ? value : null);
};

async function loadTotals(window: AnalyticsWindow) {
  const [logins, accounts, accountsBefore, checks, requests, decisions] = await Promise.all([
    loadLogins(window),
    countAccounts(window.from, window.to),
    countAccounts(window.prevFrom, window.prevTo),
    loadChecks(window),
    loadRequests(window),
    loadDecisions(window),
  ]);
  return {
    logins: splitPeriod(logins, window, (row) => row.value),
    portalLogins: splitPeriod(logins, window, (row) => row.portal),
    accounts: { now: accounts, before: accountsBefore },
    verified: splitPeriod(checks, window, (row) => row.verified),
    exceptions: splitPeriod(checks, window, (row) => row.exceptions),
    denied: splitPeriod(checks, window, (row) => row.denied),
    requests: splitPeriod(requests, window, countOf),
    decided: splitPeriod(decisions, window, (row) => row.value),
    waited: splitPeriod(decisions, window, (row) => row.waited),
  };
}

type Totals = Awaited<ReturnType<typeof loadTotals>>;

/** Checks of one period, and how many of them let the person in. */
function checkFigures(t: Totals, period: 'now' | 'before') {
  const passed = t.verified[period] + t.exceptions[period];
  const checks = passed + t.denied[period];
  return { checks, rate: pct(passed, checks), wait: mean(t.waited[period], t.decided[period]) };
}

async function loadLive() {
  const now = new Date();
  const [protection, waiting, codes] = await Promise.all([
    loadProtection(now),
    countRequestsWaiting(),
    loadRecentCodes(now),
  ]);
  return { protection, waiting, codes };
}

type Live = Awaited<ReturnType<typeof loadLive>>;

function securityKpis(t: Totals, live: Live, window: AnalyticsWindow): AnalyticsKpi[] {
  const loginsBefore = comparison(window, LOGIN_ACTIVITY_RETENTION_DAYS);
  const checksBefore = comparison(window, PORTAL_SECURITY_RETENTION_DAYS);
  const now = checkFigures(t, 'now');
  const before = checkFigures(t, 'before');
  const worse = { higherIsBetter: false } as const;
  return [
    kpi('sec_logins', t.logins.now, loginsBefore(t.logins.before), { link: USERS }),
    kpi('sec_accounts', t.accounts.now, loginsBefore(t.accounts.before), { link: USERS }),
    kpi('sec_portal_logins', t.portalLogins.now, loginsBefore(t.portalLogins.before), { link: PAGE }),
    kpi('sec_two_factor', live.protection.two_factor, null, { link: USERS }),
    kpi('sec_locked', live.protection.locked, null, { ...worse, link: USERS }),
    kpi('sec_checks', now.checks, checksBefore(before.checks), { link: PAGE }),
    kpi('sec_check_rate', now.rate, checksBefore(before.rate), { ...PERCENT, link: PAGE }),
    kpi('sec_requests', t.requests.now, checksBefore(t.requests.before), { ...worse, link: REQUESTS }),
    kpi('sec_requests_waiting', live.waiting, null, { ...worse, link: REQUESTS }),
    kpi('sec_request_wait', now.wait, checksBefore(before.wait), { ...worse, format: 'DURATION', link: REQUESTS }),
    kpi('sec_codes_sent', live.codes.sent, null, { link: AUTHENTICATION }),
    kpi('sec_code_rate', pct(live.codes.verified, live.codes.sent), null, { ...PERCENT, link: AUTHENTICATION }),
  ];
}

function securityTrends(t: Totals, window: AnalyticsWindow): AnalyticsTrend[] {
  return [
    trend(
      'sec_signins',
      window,
      [
        { key: 'sec_logins', values: t.logins.series },
        { key: 'sec_portal_logins', values: t.portalLogins.series },
      ],
      'COUNT',
      USERS
    ),
    trend(
      'sec_check_results',
      window,
      [
        { key: 'sec_verified', values: t.verified.series },
        { key: 'sec_exceptions', values: t.exceptions.series },
        { key: 'sec_denied', values: t.denied.series },
      ],
      'COUNT',
      PAGE
    ),
    trend(
      'sec_request_flow',
      window,
      [
        { key: 'sec_requests', values: t.requests.series },
        { key: 'sec_requests_decided', values: t.decided.series },
      ],
      'COUNT',
      REQUESTS
    ),
  ];
}

async function loadMixes(window: AnalyticsWindow) {
  const [logins, requests] = await Promise.all([
    loadLoginMix(window.from, window.to),
    loadRequestMix(window.from, window.to),
  ]);
  return { logins, requests };
}

/** The period's checks by how they ended. */
const checkResults = (t: Totals) =>
  new Map([
    ['VERIFIED', t.verified.now],
    ['EXCEPTION_APPROVED', t.exceptions.now],
    ['LOCATION_DENIED', t.denied.now],
  ]);

export async function signInSecurityAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [totals, mixes, live, portals] = await Promise.all([
    loadTotals(window),
    loadMixes(window),
    loadLive(),
    loadCheckPortals(window.from, window.to),
  ]);
  return linkEverything(
    {
      kpis: securityKpis(totals, live, window),
      trends: securityTrends(totals, window),
      breakdowns: securityBreakdowns({ ...mixes, results: checkResults(totals), channels: live.codes.channels }),
      leaderboard: consoleLeaderboard(portals),
    },
    PAGE
  );
}
