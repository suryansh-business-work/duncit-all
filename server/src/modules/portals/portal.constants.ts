// Server-side login gate for the console portals. Each key equals the portal
// client's own `appConfig.key` and each role list equals that portal's own
// `requiredRoles` (portals/<name>/src/config/app-config.ts); `admin` has no
// app-config, so its list mirrors the ADMIN_ROLES gate in its LoginPage.
// SUPER_ADMIN passes every portal (checked in assertPortalLogin).
export const PORTAL_ROLE_REQUIREMENTS: Record<string, readonly string[]> = {
  admin: ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'FINANCE_USER'],
  ads: ['ADS_MANAGER'],
  ai: ['AI_MANAGER'],
  analytics: ['ANALYTICS_MANAGER'],
  // Its own staff role — ECOMM_MANAGER is the Partner Brand role, granted to
  // every approved brand partner, and must not open the pet store.
  'ecomm-portal': ['ECOMM_STORE_MANAGER'],
  localization: ['LOCALIZATION_MANAGER'],
  targets: ['TARGETS_MANAGER'],
  'gig-jobs': ['GIG_JOBS_MANAGER'],
  // Duncit Coin and gift cards moved here from Finance, so the Finance seats
  // that ran them keep a way in beside the console's own role.
  loyalty: ['LOYALTY_MANAGER', 'FINANCE_MANAGER', 'FINANCE_USER'],
  challenge: ['CHALLENGE_MANAGER'],
  communications: ['COMMUNICATIONS_MANAGER'],
  // The directory consoles. An Onboarding Manager opens the venue and
  // host ones too: reviewing an application and managing the venue it becomes
  // are the same screen now (one console, union of both), so gating them apart
  // would hand onboarding staff a console that refuses the half they own.
  clubs: ['ALL_CLUBS_ACCESS'],
  'club-admins': ['ALL_CLUB_ADMINS_ACCESS'],
  hosts: ['ALL_HOSTS_ACCESS', 'ONBOARDING_MANAGER'],
  pods: ['ALL_PODS_ACCESS'],
  venues: ['ALL_VENUES_ACCESS', 'ONBOARDING_MANAGER'],
  crm: ['CRM_MANAGER'],
  developers: ['DEVELOPERS_MANAGER'],
  employee: ['EMPLOYEE'],
  // FINANCE_USER is the read-only analyst seat (FINANCE_READER in rbac.ts).
  finance: ['FINANCE_MANAGER', 'FINANCE_USER'],
  hr: ['HR_MANAGER'],
  legal: ['LEGAL_MANAGER'],
  logs: ['LOGS_MANAGER'],
  marketing: ['MARKETING_MANAGER', 'MARKETING_EDITOR'],
  onboarding: ['ONBOARDING_MANAGER'],
  products: ['PRODUCTS_MANAGER'],
  'regional-club-admin': ['REGIONAL_CLUB_ADMIN'],
  support: ['SUPPORT_MANAGER', 'SUPPORT_USER'],
  // SIMULATOR_USER opens the App Web Simulator alone: every other Tech operation still asks for TECH_MANAGER.
  tech: ['TECH_MANAGER', 'SIMULATOR_USER'],
  'website-app': ['WEBSITE_MANAGER'],
  // MCP_USER may connect an AI client; MCP_MANAGER also sees everyone's usage
  // and owns the settings. Neither widens what the AI can do: every tool runs
  // with the person's own console roles.
  mcp: ['MCP_MANAGER', 'MCP_USER'],
  tests: ['TESTS_MANAGER'],
  // Duncit Intel: INTEL_USER chats; INTEL_MANAGER also runs settings, connectors and approvals.
  intel: ['INTEL_MANAGER', 'INTEL_USER'],
  // Every uploaded file and its history. Tech keeps read access to it, so its seat opens the console too.
  uploads: ['UPLOADS_MANAGER', 'TECH_MANAGER'],
  workflows: ['WORKFLOWS_MANAGER'],
  agents: ['AGENTS_MANAGER'],
  engagement: ['ENGAGEMENT_MANAGER'],
  // Staff training: its own seat plus the staff of every console with videos
  // there (tutorial.audience's STAFF_PORTAL_CONSOLES: crm, finance, support,
  // marketing, onboarding, admin, venues, hosts). Mirrors the Learning portal's
  // requiredRoles; the server still lists each person only their own portals.
  learning: [
    'LEARNING_MANAGER',
    'CRM_MANAGER',
    'FINANCE_MANAGER',
    'FINANCE_USER',
    'SUPPORT_MANAGER',
    'SUPPORT_USER',
    'MARKETING_MANAGER',
    'MARKETING_EDITOR',
    'ONBOARDING_MANAGER',
    'ALL_VENUES_ACCESS',
    'ALL_HOSTS_ACCESS',
    'CITY_ADMIN',
    'ZONAL_ADMIN',
  ],
};

// Consumer + partner surfaces are never portal-gated at login.
export const PORTAL_GATE_EXEMPT_KEYS: ReadonlySet<string> = new Set([
  'mweb',
  'native',
  'partners',
]);
