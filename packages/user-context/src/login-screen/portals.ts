/** Registry of Duncit consoles for the "Other portals" launcher dialog. */
export interface PortalEntry {
  key: string;
  /** The console's own name — a brand mark, shown as written. */
  name: string;
  /** Catalogue key for the line saying what the console is for (rule 38). */
  descriptionKey: string;
  /** Vite dev-server port (used on localhost). */
  port: number;
  /** Production subdomain under duncit.com. */
  subdomain: string;
  /** Grouping used by the launcher's category filter. */
  category: PortalCategory;
  /** Login-page background image (shown compact in the launcher). */
  image: string;
}

/** A category filter chip: the value the entries carry, and its copy. */
export interface PortalCategoryOption {
  key: PortalCategory;
  labelKey: string;
}

export type PortalCategory =
  | 'operations'
  | 'growth'
  | 'contentAi'
  | 'people'
  | 'partners';

const PEXELS = (id: string) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=160&h=160&fit=crop`;

export const PORTAL_CATEGORIES: readonly PortalCategoryOption[] = [
  { key: 'operations', labelKey: 'session.portals.categories.operations' },
  { key: 'growth', labelKey: 'session.portals.categories.growth' },
  { key: 'contentAi', labelKey: 'session.portals.categories.contentAi' },
  { key: 'people', labelKey: 'session.portals.categories.people' },
  { key: 'partners', labelKey: 'session.portals.categories.partners' },
];

export const PORTALS: PortalEntry[] = [
  { key: 'admin', name: 'Admin', descriptionKey: 'session.portals.descriptions.admin', port: 2002, subdomain: 'admin', category: 'operations', image: PEXELS('36713016') },
  { key: 'tech', name: 'Tech', descriptionKey: 'session.portals.descriptions.tech', port: 2009, subdomain: 'tech', category: 'operations', image: PEXELS('6804068') },
  { key: 'finance', name: 'Finance', descriptionKey: 'session.portals.descriptions.finance', port: 2008, subdomain: 'finance', category: 'operations', image: PEXELS('7869097') },
  { key: 'support', name: 'Support', descriptionKey: 'session.portals.descriptions.support', port: 2010, subdomain: 'support', category: 'operations', image: PEXELS('5453823') },
  { key: 'crm', name: 'CRM', descriptionKey: 'session.portals.descriptions.crm', port: 2007, subdomain: 'crm', category: 'growth', image: PEXELS('7658434') },
  { key: 'ads', name: 'Ads', descriptionKey: 'session.portals.descriptions.ads', port: 2006, subdomain: 'ads-portal', category: 'growth', image: PEXELS('3183153') },
  { key: 'marketing', name: 'Marketing', descriptionKey: 'session.portals.descriptions.marketing', port: 2015, subdomain: 'marketing', category: 'growth', image: PEXELS('7693745') },
  { key: 'challenge', name: 'Challenges', descriptionKey: 'session.portals.descriptions.challenge', port: 2026, subdomain: 'challenge', category: 'growth', image: PEXELS('863988') },
  { key: 'developers', name: 'Developers', descriptionKey: 'session.portals.descriptions.developers', port: 2027, subdomain: 'developers', category: 'contentAi', image: PEXELS('574071') },
  { key: 'website-app', name: 'Website', descriptionKey: 'session.portals.descriptions.websiteApp', port: 2011, subdomain: 'website', category: 'contentAi', image: PEXELS('8524940') },
  { key: 'legal', name: 'Legal', descriptionKey: 'session.portals.descriptions.legal', port: 2012, subdomain: 'legal', category: 'contentAi', image: PEXELS('7841459') },
  { key: 'ai', name: 'AI', descriptionKey: 'session.portals.descriptions.ai', port: 2013, subdomain: 'ai', category: 'contentAi', image: PEXELS('5473956') },
  { key: 'products', name: 'Products', descriptionKey: 'session.portals.descriptions.products', port: 2014, subdomain: 'products', category: 'contentAi', image: PEXELS('16782755') },
  { key: 'onboarding', name: 'Onboarding', descriptionKey: 'session.portals.descriptions.onboarding', port: 2016, subdomain: 'onboarding', category: 'people', image: PEXELS('7857197') },
  { key: 'hr', name: 'HR', descriptionKey: 'session.portals.descriptions.hr', port: 2017, subdomain: 'hr', category: 'people', image: PEXELS('3184292') },
  { key: 'employee', name: 'Employee', descriptionKey: 'session.portals.descriptions.employee', port: 2018, subdomain: 'employee', category: 'people', image: PEXELS('4974915') },
  { key: 'partners', name: 'Partners', descriptionKey: 'session.portals.descriptions.partners', port: 2005, subdomain: 'partners-app', category: 'partners', image: PEXELS('4963388') },
  { key: 'regional-club-admin', name: 'Regional Club Admin', descriptionKey: 'session.portals.descriptions.regionalClubAdmin', port: 2029, subdomain: 'regional-club-admin', category: 'partners', image: PEXELS('1181406') },
  // The directory consoles. The partner-network four are filed under
  // `partners` rather than a new category, because venues, clubs, club admins
  // and hosts ARE that network. Pods sit under `operations`: a pod is the
  // thing the business runs, not a party it contracts with.
  { key: 'venues', name: 'Venues', descriptionKey: 'session.portals.descriptions.venues', port: 2030, subdomain: 'venues', category: 'partners', image: PEXELS('260922') },
  { key: 'clubs', name: 'Clubs', descriptionKey: 'session.portals.descriptions.clubs', port: 2031, subdomain: 'clubs', category: 'partners', image: PEXELS('3184398') },
  { key: 'club-admins', name: 'Club Admins', descriptionKey: 'session.portals.descriptions.clubAdmins', port: 2032, subdomain: 'club-admins', category: 'partners', image: PEXELS('3182812') },
  { key: 'hosts', name: 'Hosts', descriptionKey: 'session.portals.descriptions.hosts', port: 2033, subdomain: 'hosts', category: 'partners', image: PEXELS('1181395') },
  { key: 'pods', name: 'Pods', descriptionKey: 'session.portals.descriptions.pods', port: 2034, subdomain: 'pods', category: 'operations', image: PEXELS('7149165') },
  { key: 'communications', name: 'Communications', descriptionKey: 'session.portals.descriptions.communications', port: 2035, subdomain: 'communications', category: 'growth', image: PEXELS('1591062') },
  { key: 'logs', name: 'Logs', descriptionKey: 'session.portals.descriptions.logs', port: 2036, subdomain: 'logs', category: 'operations', image: PEXELS('546819') },
  { key: 'analytics', name: 'Analytics', descriptionKey: 'session.portals.descriptions.analytics', port: 2037, subdomain: 'analytics', category: 'operations', image: PEXELS('590022') },
  { key: 'ecomm-portal', name: 'E-commerce', descriptionKey: 'session.portals.descriptions.ecommPortal', port: 2038, subdomain: 'ecomm-portal', category: 'growth', image: PEXELS('1350593') },
  { key: 'localization', name: 'Localization', descriptionKey: 'session.portals.descriptions.localization', port: 2042, subdomain: 'localization', category: 'operations', image: PEXELS('267669') },
  { key: 'targets', name: 'Targets', descriptionKey: 'session.portals.descriptions.targets', port: 2044, subdomain: 'targets', category: 'operations', image: PEXELS('3184291') },
  { key: 'gig-jobs', name: 'Gig Jobs', descriptionKey: 'session.portals.descriptions.gigJobs', port: 2045, subdomain: 'gig-jobs', category: 'operations', image: PEXELS('3184465') },
  { key: 'mcp', name: 'MCP', descriptionKey: 'session.portals.descriptions.mcp', port: 2046, subdomain: 'mcp', category: 'operations', image: PEXELS('8386440') },
  { key: 'loyalty', name: 'Loyalty', descriptionKey: 'session.portals.descriptions.loyalty', port: 2047, subdomain: 'loyalty', category: 'operations', image: PEXELS('5632399') },
  { key: 'tests', name: 'Tests', descriptionKey: 'session.portals.descriptions.tests', port: 2048, subdomain: 'tests', category: 'operations', image: PEXELS('577585') },
  { key: 'intel', name: 'Duncit Intel', descriptionKey: 'session.portals.descriptions.intel', port: 2049, subdomain: 'intel', category: 'operations', image: PEXELS('8386434') },
  { key: 'uploads', name: 'Uploads', descriptionKey: 'session.portals.descriptions.uploads', port: 2050, subdomain: 'uploads', category: 'operations', image: PEXELS('1181675') },
  { key: 'workflows', name: 'Workflows', descriptionKey: 'session.portals.descriptions.workflows', port: 2051, subdomain: 'workflows', category: 'operations', image: PEXELS('1181311') },
  { key: 'agents', name: 'Agents', descriptionKey: 'session.portals.descriptions.agents', port: 2052, subdomain: 'agents', category: 'operations', image: PEXELS('1181311') },
  { key: 'engagement', name: 'Engagement', descriptionKey: 'session.portals.descriptions.engagement', port: 2053, subdomain: 'engagement', category: 'operations', image: PEXELS('3184418') },
  { key: 'learning', name: 'Learning', descriptionKey: 'session.portals.descriptions.learning', port: 2054, subdomain: 'learning', category: 'operations', image: PEXELS('5905709') },
];

/** Resolves a portal URL: localhost:<port> in dev, https://<sub>.duncit.com in prod. */
export function resolvePortalUrl(p: PortalEntry): string {
  const host = globalThis.window === undefined ? '' : globalThis.window.location.hostname;
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host);
  return isLocal ? `http://localhost:${p.port}/` : `https://${p.subdomain}.duncit.com/`;
}
