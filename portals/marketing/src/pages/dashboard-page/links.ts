import { buildNav } from '../../config/nav';
import type { InboxChannel } from '../inbox-page/dm.queries';
import type { SocialInboxView } from '../inbox-page/queries';

/** The pages the dashboard's cards and insights open — every one a route in App.tsx. */
export const DASHBOARD_LINKS = {
  calendar: '/publish/calendar',
  accounts: '/social/accounts',
  emailCampaigns: '/campaigns/email',
  shortLinks: '/short-links',
  igLeads: '/leads/instagram',
  analyticsOverview: '/analytics/overview',
  analyticsSocial: '/analytics/social',
  analyticsAutomation: '/analytics/automation',
} as const;

const APPROVALS_PATH = '/approvals';

/** The Inbox on one slice, the way its own summary cards open it (`?channel=all&view=FLAGGED`). */
export const inboxPath = (view: SocialInboxView, channel: InboxChannel = 'all') => `/social/inbox?channel=${channel}&view=${view}`;

/**
 * Runs waiting on a person: Approvals for whoever decides them, otherwise
 * Activity pinned to the same runs — an editor reads them but cannot decide.
 */
export const approvalsPath = (canApprove: boolean) => (canApprove ? APPROVALS_PATH : '/activity?status=AWAITING_APPROVAL');

/** Whether this person's sidebar offers Approvals; the nav is where who decides runs is settled. */
export const offersApprovals = (roles: readonly string[]): boolean =>
  buildNav(roles).some((item) => Boolean(item.children?.some((child) => child.to === APPROVALS_PATH)));
