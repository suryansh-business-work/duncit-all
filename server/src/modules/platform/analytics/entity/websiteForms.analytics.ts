import { consoleLink } from './links';
import type { AnalyticsWindow } from './window';
import { countOf, splitPeriod, type CountRow, type PeriodTotals } from './aggregates';
import {
  breakdown,
  fixedSlices,
  kpi,
  linkEverything,
  pct,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import {
  APPLICATION_STATUSES,
  CONTACT_STATUSES,
  NEWSLETTER_SOURCES,
  applicationDays,
  applicationsByStatus,
  contactDays,
  countNewApplications,
  countOpenMessages,
  countSubscribers,
  messagesByStatus,
  signupDays,
  signupsBySource,
  topRoles,
  unsubscribeDays,
  type RoleRow,
} from './websiteForms.data';

/**
 * Analytics > Website Forms: what visitors send Duncit's websites. Newsletter
 * sign-ups, contact messages and job applications, and what became of them.
 */

const PAGE = consoleLink('website-app', '/');
const NEWSLETTER = consoleLink('website-app', '/newsletter');
const MESSAGES = consoleLink('website-app', '/contact-submissions');
const APPLICATIONS = consoleLink('website-app', '/job-applications');

const FORMS = ['SIGNUP', 'MESSAGE', 'APPLICATION'];
const TICKETS = ['TICKET', 'NO_TICKET'];

interface Received {
  signups: PeriodTotals;
  unsubscribes: PeriodTotals;
  messages: PeriodTotals;
  closed: PeriodTotals;
  ticketed: PeriodTotals;
  applications: PeriodTotals;
}

async function loadReceived(window: AnalyticsWindow): Promise<Received> {
  const [signups, unsubscribes, contacts, applications] = await Promise.all([
    signupDays(window),
    unsubscribeDays(window),
    contactDays(window),
    applicationDays(window),
  ]);
  const counted = (rows: readonly CountRow[]) => splitPeriod(rows, window, countOf);
  return {
    signups: counted(signups),
    unsubscribes: counted(unsubscribes),
    messages: splitPeriod(contacts, window, (row) => row.messages),
    closed: splitPeriod(contacts, window, (row) => row.closed),
    ticketed: splitPeriod(contacts, window, (row) => row.ticketed),
    applications: counted(applications),
  };
}

interface Standing {
  subscribers: number;
  openMessages: number;
  newApplications: number;
}

function formKpis(received: Received, standing: Standing): AnalyticsKpi[] {
  const { signups, unsubscribes, messages, closed, ticketed, applications } = received;
  const all = (period: 'now' | 'before') => signups[period] + messages[period] + applications[period];
  const newsletter = { link: NEWSLETTER };
  const contact = { link: MESSAGES };
  const jobs = { link: APPLICATIONS };
  const worse = { higherIsBetter: false } as const;
  const percent = { ...contact, format: 'PERCENT' } as const;
  return [
    kpi('web_forms', all('now'), all('before')),
    kpi('web_signups', signups.now, signups.before, newsletter),
    kpi('web_unsubscribes', unsubscribes.now, unsubscribes.before, { ...newsletter, ...worse }),
    kpi('web_subscribers', standing.subscribers, null, newsletter),
    kpi('web_messages', messages.now, messages.before, contact),
    kpi('web_messages_open', standing.openMessages, null, { ...contact, ...worse }),
    kpi('web_closed_rate', pct(closed.now, messages.now), pct(closed.before, messages.before), percent),
    kpi('web_ticket_rate', pct(ticketed.now, messages.now), pct(ticketed.before, messages.before), percent),
    kpi('web_applications', applications.now, applications.before, jobs),
    kpi('web_applications_new', standing.newApplications, null, { ...jobs, ...worse }),
  ];
}

function formTrends({ signups, unsubscribes, messages, applications }: Received, window: AnalyticsWindow): AnalyticsTrend[] {
  const signupLine = { key: 'web_signups', values: signups.series };
  return [
    trend('web_received', window, [
      signupLine,
      { key: 'web_messages', values: messages.series },
      { key: 'web_applications', values: applications.series },
    ]),
    trend('web_list', window, [signupLine, { key: 'web_unsubscribes', values: unsubscribes.series }], 'COUNT', NEWSLETTER),
  ];
}

interface Split {
  sources: ReadonlyMap<string, number>;
  messages: ReadonlyMap<string, number>;
  applications: ReadonlyMap<string, number>;
}

function formBreakdowns({ signups, messages, ticketed, applications }: Received, split: Split): AnalyticsBreakdown[] {
  const forms = new Map([
    ['SIGNUP', signups.now],
    ['MESSAGE', messages.now],
    ['APPLICATION', applications.now],
  ]);
  const tickets = new Map([
    ['TICKET', ticketed.now],
    ['NO_TICKET', messages.now - ticketed.now],
  ]);
  return [
    breakdown('web_by_form', fixedSlices(FORMS, forms)),
    breakdown('web_signups_by_source', fixedSlices(NEWSLETTER_SOURCES, split.sources), { link: NEWSLETTER }),
    breakdown('web_messages_by_status', fixedSlices(CONTACT_STATUSES, split.messages), { ordered: true, link: MESSAGES }),
    breakdown('web_messages_by_ticket', fixedSlices(TICKETS, tickets), { link: MESSAGES }),
    breakdown('web_applications_by_status', fixedSlices(APPLICATION_STATUSES, split.applications), { ordered: true, link: APPLICATIONS }),
  ];
}

const roleLeaderboard = (roles: readonly RoleRow[]): AnalyticsLeaderboard => ({
  key: 'web_top_roles',
  columns: [
    { key: 'web_applications', format: 'COUNT' },
    { key: 'web_shortlisted', format: 'COUNT' },
    { key: 'web_hired', format: 'COUNT' },
    { key: 'web_rejected', format: 'COUNT' },
  ],
  link: APPLICATIONS,
  rows: roles.map((role) => ({
    id: role._id,
    name: role._id,
    caption: null,
    link: APPLICATIONS,
    values: [role.applications, role.shortlisted, role.hired, role.rejected],
  })),
});

export async function websiteFormsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const { from, to } = window;
  const [received, sources, messages, applications, roles] = await Promise.all([
    loadReceived(window),
    signupsBySource(from, to),
    messagesByStatus(from, to),
    applicationsByStatus(from, to),
    topRoles(from, to),
  ]);
  const [subscribers, openMessages, newApplications] = await Promise.all([
    countSubscribers(),
    countOpenMessages(),
    countNewApplications(),
  ]);
  return linkEverything(
    {
      kpis: formKpis(received, { subscribers, openMessages, newApplications }),
      trends: formTrends(received, window),
      breakdowns: formBreakdowns(received, { sources, messages, applications }),
      leaderboard: roleLeaderboard(roles),
    },
    PAGE
  );
}
