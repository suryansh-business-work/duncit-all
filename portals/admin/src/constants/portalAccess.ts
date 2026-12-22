// Single source of truth for portal-based access. Drives BOTH the Manage Roles
// dialog (portal-access section) and the Roles table's portal-link column, so
// the two stay in sync. Each console portal grants its role(s); the Duncit app
// expands to User (default + mandatory), Host, Venue Owner and E-commerce
// Manager — and ships on two surfaces (mWeb + Native), both listed under it.

export interface PortalRole {
  key: string;
  name: string;
  /** Granted by default and not removable (the base mWeb "User" role). */
  required?: boolean;
}

/** A live surface for a portal (a console may run on more than one URL). */
export interface PortalLink {
  label: string;
  url: string;
}

export interface PortalAccess {
  key: string;
  name: string;
  /** Primary URL — also the link shown against each role in the Roles table. */
  url: string;
  /** Extra surfaces that share the same access (e.g. the app's mWeb + Native). */
  links?: PortalLink[];
  roles: PortalRole[];
}

const url = (sub: string) => `https://${sub}.duncit.com/`;

export const PORTAL_ACCESS: PortalAccess[] = [
  {
    key: 'mweb',
    name: 'Duncit App',
    url: url('mweb'),
    // The same access powers both consumer surfaces — granting any role here
    // applies identically to the responsive web app and the native app.
    links: [
      { label: 'mWeb', url: url('mweb') },
      { label: 'Native', url: url('native') },
    ],
    roles: [
      { key: 'USER', name: 'User', required: true },
      { key: 'HOST', name: 'Host' },
      { key: 'VENUE_OWNER', name: 'Venue Owner' },
      { key: 'ECOMM_MANAGER', name: 'E-commerce Manager' },
      { key: 'CLUB_ADMIN', name: 'Club Admin' },
      // Granted straight from here, like Club Admin: there is no onboarding
      // application behind either role, so the switch IS the appointment.
      { key: 'REGIONAL_CLUB_ADMIN', name: 'Regional Club Admin' },
    ],
  },
  {
    key: 'admin',
    name: 'Admin',
    url: url('admin'),
    // Admin access = Super Admin only. Granting/revoking admins (with emails) is
    // managed from the dedicated Super Admins panel on the Roles page.
    roles: [{ key: 'SUPER_ADMIN', name: 'Super Admin' }],
  },
  { key: 'ads', name: 'Ads', url: url('ads'), roles: [{ key: 'ADS_MANAGER', name: 'Ads Manager' }] },
  { key: 'crm', name: 'CRM', url: url('crm'), roles: [{ key: 'CRM_MANAGER', name: 'CRM Manager' }] },
  {
    key: 'finance',
    name: 'Finance',
    url: url('finance'),
    // The analyst seat reads the whole console and writes nothing.
    roles: [
      { key: 'FINANCE_MANAGER', name: 'Finance Manager' },
      { key: 'FINANCE_USER', name: 'Finance Analyst' },
    ],
  },
  {
    key: 'tech',
    name: 'Tech',
    url: url('tech'),
    roles: [
      { key: 'TECH_MANAGER', name: 'Tech Manager' },
      { key: 'SIMULATOR_USER', name: 'Simulator User' },
    ],
  },
  {
    key: 'support',
    name: 'Support',
    url: url('support'),
    roles: [
      { key: 'SUPPORT_MANAGER', name: 'Support Manager' },
      { key: 'SUPPORT_USER', name: 'Support Agent' },
    ],
  },
  { key: 'website', name: 'Website', url: url('website'), roles: [{ key: 'WEBSITE_MANAGER', name: 'Website Manager' }] },
  { key: 'legal', name: 'Legal', url: url('legal'), roles: [{ key: 'LEGAL_MANAGER', name: 'Legal Manager' }] },
  { key: 'ai', name: 'AI', url: url('ai'), roles: [{ key: 'AI_MANAGER', name: 'AI Manager' }] },
  { key: 'products', name: 'Products', url: url('products'), roles: [{ key: 'PRODUCTS_MANAGER', name: 'Products Manager' }] },
  { key: 'marketing', name: 'Marketing', url: url('marketing'), roles: [{ key: 'MARKETING_MANAGER', name: 'Marketing Manager' }] },
  { key: 'hr', name: 'HR', url: url('hr'), roles: [{ key: 'HR_MANAGER', name: 'HR Manager' }] },
  { key: 'employee', name: 'Employee', url: url('employee'), roles: [{ key: 'EMPLOYEE', name: 'Employee' }] },
  { key: 'onboarding', name: 'Onboarding', url: url('onboarding'), roles: [{ key: 'ONBOARDING_MANAGER', name: 'Onboarding Manager' }] },
  { key: 'challenge', name: 'Challenges', url: url('challenge'), roles: [{ key: 'CHALLENGE_MANAGER', name: 'Challenge Manager' }] },
  { key: 'developers', name: 'Developers', url: url('developers'), roles: [{ key: 'DEVELOPERS_MANAGER', name: 'Developers Manager' }] },
  { key: 'regional-club-admin', name: 'Regional Club Admin', url: url('regional-club-admin'), roles: [{ key: 'REGIONAL_CLUB_ADMIN', name: 'Regional Club Admin' }] },
  { key: 'venues', name: 'Venues', url: url('venues'), roles: [{ key: 'ALL_VENUES_ACCESS', name: 'All Venues Access' }] },
  { key: 'clubs', name: 'Clubs', url: url('clubs'), roles: [{ key: 'ALL_CLUBS_ACCESS', name: 'All Clubs Access' }] },
  { key: 'club-admins', name: 'Club Admins', url: url('club-admins'), roles: [{ key: 'ALL_CLUB_ADMINS_ACCESS', name: 'All Club Admins Access' }] },
  { key: 'hosts', name: 'Hosts', url: url('hosts'), roles: [{ key: 'ALL_HOSTS_ACCESS', name: 'All Hosts Access' }] },
  { key: 'pods', name: 'Pods', url: url('pods'), roles: [{ key: 'ALL_PODS_ACCESS', name: 'All Pods Access' }] },
  { key: 'communications', name: 'Communications', url: url('communications'), roles: [{ key: 'COMMUNICATIONS_MANAGER', name: 'Communications Manager' }] },
  { key: 'logs', name: 'Logs', url: url('logs'), roles: [{ key: 'LOGS_MANAGER', name: 'Logs Manager' }] },
  { key: 'analytics', name: 'Analytics', url: url('analytics'), roles: [{ key: 'ANALYTICS_MANAGER', name: 'Analytics Manager' }] },
  // Its own staff role: ECOMM_MANAGER (under Duncit App above) is the Partner
  // Brand role and does not open the pet store console.
  { key: 'ecomm-portal', name: 'E-commerce', url: url('ecomm-portal'), roles: [{ key: 'ECOMM_STORE_MANAGER', name: 'Pet Store Manager' }] },
  { key: 'localization', name: 'Localization', url: url('localization'), roles: [{ key: 'LOCALIZATION_MANAGER', name: 'Localization Manager' }] },
  { key: 'targets', name: 'Targets', url: url('targets'), roles: [{ key: 'TARGETS_MANAGER', name: 'Targets Manager' }] },
  { key: 'gig-jobs', name: 'Gig Jobs', url: url('gig-jobs'), roles: [{ key: 'GIG_JOBS_MANAGER', name: 'Gig Jobs Manager' }] },
  {
    key: 'mcp',
    name: 'MCP',
    url: url('mcp'),
    // MCP_USER connects an AI app; MCP_MANAGER also sees everyone's usage and owns the settings.
    roles: [
      { key: 'MCP_USER', name: 'MCP User' },
      { key: 'MCP_MANAGER', name: 'MCP Manager' },
    ],
  },
  // The Finance seats open it too (Duncit Coin and gift cards moved here from
  // Finance), but they are granted under Finance: a role is listed once.
  { key: 'loyalty', name: 'Loyalty', url: url('loyalty'), roles: [{ key: 'LOYALTY_MANAGER', name: 'Loyalty Manager' }] },
  { key: 'tests', name: 'Tests', url: url('tests'), roles: [{ key: 'TESTS_MANAGER', name: 'Tests Manager' }] },
  {
    key: 'intel',
    name: 'Duncit Intel',
    url: url('intel'),
    roles: [
      { key: 'INTEL_USER', name: 'Intel User' },
      { key: 'INTEL_MANAGER', name: 'Intel Manager' },
    ],
  },
  // Tech Managers open it too, but they are granted under Tech: a role is listed once.
  { key: 'uploads', name: 'Uploads', url: url('uploads'), roles: [{ key: 'UPLOADS_MANAGER', name: 'Uploads Manager' }] },
  { key: 'workflows', name: 'Workflows', url: url('workflows'), roles: [{ key: 'WORKFLOWS_MANAGER', name: 'Workflows Manager' }] },
  { key: 'agents', name: 'Agents', url: url('agents'), roles: [{ key: 'AGENTS_MANAGER', name: 'Agents Manager' }] },
  { key: 'engagement', name: 'Engagement', url: url('engagement'), roles: [{ key: 'ENGAGEMENT_MANAGER', name: 'Engagement Manager' }] },
  { key: 'learning', name: 'Learning', url: url('learning'), roles: [{ key: 'LEARNING_MANAGER', name: 'Learning Manager' }] },
];

export interface RolePortalInfo {
  portalName: string;
  url: string;
}

const ROLE_INDEX: Record<string, RolePortalInfo> = Object.fromEntries(
  PORTAL_ACCESS.flatMap((p) => p.roles.map((r) => [r.key, { portalName: p.name, url: p.url }]))
);

/** Portal a role belongs to (for the Roles table link column). */
export const portalForRole = (roleKey: string): RolePortalInfo | undefined => ROLE_INDEX[roleKey];
