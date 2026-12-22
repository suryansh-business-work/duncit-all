import type { PortalKind } from './portalMode.model';

/**
 * Single source of truth for every Duncit surface that can be toggled into
 * maintenance / development mode: internal portals, public websites and the
 * member web app. `key` must match the `appConfig.key` each frontend passes to
 * the shared PortalModeGate (and the key the Astro sites use).
 */
export interface PortalRegistryEntry {
  key: string;
  name: string;
  kind: PortalKind;
  /** Public URL of the surface, shown as a link on the Maintenance page. */
  url: string;
}

export const PORTAL_REGISTRY: PortalRegistryEntry[] = [
  { key: 'admin', name: 'Admin', kind: 'PORTAL', url: 'https://admin.duncit.com/' },
  { key: 'tech', name: 'Tech', kind: 'PORTAL', url: 'https://tech.duncit.com/' },
  { key: 'finance', name: 'Finance', kind: 'PORTAL', url: 'https://finance.duncit.com/' },
  { key: 'support', name: 'Support', kind: 'PORTAL', url: 'https://support.duncit.com/' },
  { key: 'crm', name: 'CRM', kind: 'PORTAL', url: 'https://crm.duncit.com/' },
  { key: 'ads', name: 'Ads', kind: 'PORTAL', url: 'https://ads.duncit.com/' },
  { key: 'marketing', name: 'Marketing', kind: 'PORTAL', url: 'https://marketing.duncit.com/' },
  { key: 'website-app', name: 'Website Console', kind: 'PORTAL', url: 'https://website.duncit.com/' },
  { key: 'legal', name: 'Legal', kind: 'PORTAL', url: 'https://legal.duncit.com/' },
  { key: 'ai', name: 'AI', kind: 'PORTAL', url: 'https://ai.duncit.com/' },
  { key: 'products', name: 'Products', kind: 'PORTAL', url: 'https://products.duncit.com/' },
  { key: 'onboarding', name: 'Onboarding', kind: 'PORTAL', url: 'https://onboarding.duncit.com/' },
  { key: 'hr', name: 'HR', kind: 'PORTAL', url: 'https://hr.duncit.com/' },
  { key: 'employee', name: 'Employee', kind: 'PORTAL', url: 'https://employee.duncit.com/' },
  { key: 'partners', name: 'Partners App', kind: 'PORTAL', url: 'https://partners-app.duncit.com/' },
  { key: 'regional-club-admin', name: 'Regional Club Admin', kind: 'PORTAL', url: 'https://regional-club-admin.duncit.com/' },
  { key: 'venues', name: 'Venues', kind: 'PORTAL', url: 'https://venues.duncit.com/' },
  { key: 'clubs', name: 'Clubs', kind: 'PORTAL', url: 'https://clubs.duncit.com/' },
  { key: 'club-admins', name: 'Club Admins', kind: 'PORTAL', url: 'https://club-admins.duncit.com/' },
  { key: 'hosts', name: 'Hosts', kind: 'PORTAL', url: 'https://hosts.duncit.com/' },
  { key: 'pods', name: 'Pods', kind: 'PORTAL', url: 'https://pods.duncit.com/' },
  { key: 'communications', name: 'Communications', kind: 'PORTAL', url: 'https://communications.duncit.com/' },
  { key: 'logs', name: 'Logs', kind: 'PORTAL', url: 'https://logs.duncit.com/' },
  { key: 'analytics', name: 'Analytics', kind: 'PORTAL', url: 'https://analytics.duncit.com/' },
  { key: 'ecomm-portal', name: 'E-commerce', kind: 'PORTAL', url: 'https://ecomm-portal.duncit.com/' },
  { key: 'localization', name: 'Localization', kind: 'PORTAL', url: 'https://localization.duncit.com/' },
  { key: 'targets', name: 'Targets', kind: 'PORTAL', url: 'https://targets.duncit.com/' },
  { key: 'gig-jobs', name: 'Gig Jobs', kind: 'PORTAL', url: 'https://gig-jobs.duncit.com/' },
  { key: 'mcp', name: 'MCP', kind: 'PORTAL', url: 'https://mcp.duncit.com/' },
  { key: 'loyalty', name: 'Loyalty', kind: 'PORTAL', url: 'https://loyalty.duncit.com/' },
  { key: 'tests', name: 'Tests', kind: 'PORTAL', url: 'https://tests.duncit.com/' },
  { key: 'intel', name: 'Duncit Intel', kind: 'PORTAL', url: 'https://intel.duncit.com/' },
  { key: 'uploads', name: 'Uploads', kind: 'PORTAL', url: 'https://uploads.duncit.com/' },
  { key: 'workflows', name: 'Workflows', kind: 'PORTAL', url: 'https://workflows.duncit.com/' },
  { key: 'agents', name: 'Agents', kind: 'PORTAL', url: 'https://agents.duncit.com/' },
  { key: 'engagement', name: 'Engagement', kind: 'PORTAL', url: 'https://engagement.duncit.com/' },
  { key: 'learning', name: 'Learning', kind: 'PORTAL', url: 'https://learning.duncit.com/' },
  { key: 'challenge', name: 'Challenges', kind: 'PORTAL', url: 'https://challenge.duncit.com/' },
  { key: 'developers', name: 'Developers', kind: 'PORTAL', url: 'https://developers.duncit.com/' },
  { key: 'mweb', name: 'mWeb (Member App)', kind: 'APP', url: 'https://mweb.duncit.com/' },
  { key: 'website', name: 'duncit.com (Website)', kind: 'WEBSITE', url: 'https://duncit.com/' },
  { key: 'partners-website', name: 'Partners Website', kind: 'WEBSITE', url: 'https://partners.duncit.com/' },
];
