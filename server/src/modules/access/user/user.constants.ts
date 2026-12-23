export const ROLES = [
  'SUPER_ADMIN',
  'CITY_ADMIN',
  'ZONAL_ADMIN',
  'USER',
  'HOST',
  'VENUE_OWNER',
  'ECOMM_MANAGER',
  // The pet store's staff (ecomm.duncit.com). Apart from ECOMM_MANAGER on
  // purpose: that one is granted to every approved E-Commerce Brand partner, and
  // a brand partner must never open the store's orders, customers or coupons.
  'ECOMM_STORE_MANAGER',
  'CLUB_ADMIN',
  'REGIONAL_CLUB_ADMIN',
  // Self-serve from Earn with Duncit: saving a freelancer profile grants it, and
  // it unlocks "I'm interested" on Gig Jobs. No console, no approval.
  'FREELANCER',
  // The Gig Jobs console (gig-jobs.duncit.com): categories, moderation, freelancers.
  'GIG_JOBS_MANAGER',
  'SUPPORT_USER',
  'FINANCE_USER',
  'ADS_MANAGER',
  'CRM_MANAGER',
  'FINANCE_MANAGER',
  'TECH_MANAGER',
  'SUPPORT_MANAGER',
  'WEBSITE_MANAGER',
  'LEGAL_MANAGER',
  'AI_MANAGER',
  'PRODUCTS_MANAGER',
  'MARKETING_MANAGER',
  'MARKETING_EDITOR',
  'HR_MANAGER',
  'EMPLOYEE',
  'ONBOARDING_MANAGER',
  'CHALLENGE_MANAGER',
  'DEVELOPERS_MANAGER',
  // The directory consoles. Named for what they open rather than for a
  // job title, because that is what they grant: every venue, every club, every
  // club admin, every host — regardless of which city or club the holder sits
  // in. A CITY_ADMIN sees their own city; these see the lot.
  'ALL_VENUES_ACCESS',
  'ALL_CLUBS_ACCESS',
  'ALL_CLUB_ADMINS_ACCESS',
  'ALL_HOSTS_ACCESS',
  'ALL_PODS_ACCESS',
  'COMMUNICATIONS_MANAGER',
  'LOGS_MANAGER',
  'ANALYTICS_MANAGER',
  'LOCALIZATION_MANAGER',
  'TARGETS_MANAGER',
  'MCP_USER',
  'MCP_MANAGER',
  'LOYALTY_MANAGER',
  'TESTS_MANAGER',
  'INTEL_USER',
  'INTEL_MANAGER',
  // The Uploads console (uploads.duncit.com): every uploaded file and its history.
  'UPLOADS_MANAGER',
  // The Tech console's App Web Simulator and nothing else in it.
  'SIMULATOR_USER',
  // The Workflows console (workflows.duncit.com).
  'WORKFLOWS_MANAGER',
  // The Agents console (agents.duncit.com).
  'AGENTS_MANAGER',
  // The Engagement console (engagement.duncit.com).
  'ENGAGEMENT_MANAGER',
  // The Learning console (learning.duncit.com).
  'LEARNING_MANAGER',
] as const;

export type UserRole = (typeof ROLES)[number];

/**
 * Who may hand a role to a member: the role mutations (assignUserRoles,
 * addUserRole, grantAdminAccess). A path that ends in a role grant — an
 * approved Portal Access request — asks for the same authority, so a request
 * queue never grants what its reviewer could not grant directly.
 */
export const ROLE_ASSIGNERS: readonly string[] = ['SUPER_ADMIN'];

/**
 * Who may read the user directory, and the staff-only facts about an account
 * (contact-data issues, last activity, platforms). Marketing reads it to target
 * push notifications; no other user operation is granted by it.
 */
export const USER_DIRECTORY_ROLES: readonly string[] = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER', 'MARKETING_MANAGER'];

export const STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof STATUSES)[number];

/** Self-reported on Edit profile. Mirrors @duncit/utils' GENDERS (server has no @duncit deps). */
export const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
export type Gender = (typeof GENDERS)[number];

// Access is portal-based: each role maps to exactly one console (or the app /
// admin scopes). Holding the role grants full access to that portal — there are
// no sub-permissions/resources/actions. This catalog seeds the Role collection
// and powers the admin role picker, so every assignable access lives here.
export interface RoleDefinition {
  key: UserRole;
  name: string;
  description: string;
}

export const ROLE_CATALOG: RoleDefinition[] = [
  { key: 'SUPER_ADMIN', name: 'Super Admin', description: 'Full access to every Duncit console.' },
  { key: 'CITY_ADMIN', name: 'City Admin', description: 'Manage an assigned city: users, venues and pods.' },
  { key: 'ZONAL_ADMIN', name: 'Zonal Admin', description: 'Manage an assigned zone.' },
  { key: 'USER', name: 'User', description: 'Standard Duncit app member.' },
  { key: 'HOST', name: 'Host', description: 'Hosts pods on the Duncit app.' },
  { key: 'VENUE_OWNER', name: 'Venue Owner', description: 'Owns and manages venues.' },
  { key: 'ECOMM_MANAGER', name: 'E-commerce Manager', description: 'E-Commerce Brand partner — sells their own products from the Partners portal (/ecomm-brand). Does not open the pet store console.' },
  { key: 'ECOMM_STORE_MANAGER', name: 'Pet Store Manager', description: 'E-commerce console — ecomm-portal.duncit.com (runs the Duncit Pet Store at ecomm.duncit.com).' },
  { key: 'CLUB_ADMIN', name: 'Club Admin', description: 'Manages assigned clubs and their pods from the Partners portal.' },
  { key: 'REGIONAL_CLUB_ADMIN', name: 'Regional Club Admin', description: 'Oversees a region of Club Admins from the Partners portal. Granted directly — there is no onboarding application for it.' },
  { key: 'GIG_JOBS_MANAGER', name: 'Gig Jobs Manager', description: 'Gig Jobs console — gig-jobs.duncit.com: every gig, freelancer and interest, the categories, and moderation.' },
  { key: 'FREELANCER', name: 'Freelancer', description: 'Takes gig jobs (photography, catering, sponsorship …) posted by hosts, venue owners and brand owners. Self-serve from Earn with Duncit — no meeting or approval.' },
  { key: 'SUPPORT_USER', name: 'Support Agent', description: 'Support console access (agent level).' },
  { key: 'FINANCE_USER', name: 'Finance Analyst', description: 'Finance console access (analyst level).' },
  { key: 'ADS_MANAGER', name: 'Ads Manager', description: 'Ads console — ads.duncit.com.' },
  { key: 'CRM_MANAGER', name: 'CRM Manager', description: 'CRM console — crm.duncit.com.' },
  { key: 'FINANCE_MANAGER', name: 'Finance Manager', description: 'Finance console — finance.duncit.com.' },
  { key: 'TECH_MANAGER', name: 'Tech Manager', description: 'Tech console — tech.duncit.com.' },
  { key: 'SUPPORT_MANAGER', name: 'Support Manager', description: 'Support console — support.duncit.com.' },
  { key: 'WEBSITE_MANAGER', name: 'Website Manager', description: 'Website console — website.duncit.com.' },
  { key: 'LEGAL_MANAGER', name: 'Legal Manager', description: 'Legal console — legal.duncit.com.' },
  { key: 'AI_MANAGER', name: 'AI Manager', description: 'AI console — ai.duncit.com.' },
  { key: 'PRODUCTS_MANAGER', name: 'Products Manager', description: 'Products console — products.duncit.com.' },
  { key: 'MARKETING_MANAGER', name: 'Marketing Manager', description: 'Marketing console — marketing.duncit.com.' },
  { key: 'MARKETING_EDITOR', name: 'Marketing Editor', description: 'Marketing console — writes posts, reels and lead searches and sends them for approval; cannot connect accounts, change integrations or decide approvals.' },
  { key: 'HR_MANAGER', name: 'HR Manager', description: 'HR console — hr.duncit.com.' },
  { key: 'EMPLOYEE', name: 'Employee', description: 'Employee self-service console.' },
  { key: 'ONBOARDING_MANAGER', name: 'Onboarding Manager', description: 'Partner/host onboarding console.' },
  { key: 'CHALLENGE_MANAGER', name: 'Challenge Manager', description: 'Challenges console — challenge.duncit.com.' },
  { key: 'DEVELOPERS_MANAGER', name: 'Developers Manager', description: 'Developer platform — API keys for the public venue API.' },
  { key: 'ALL_VENUES_ACCESS', name: 'All Venues Access', description: 'Every venue on Duncit — venues.duncit.com.' },
  { key: 'ALL_CLUBS_ACCESS', name: 'All Clubs Access', description: 'Every club on Duncit — clubs.duncit.com.' },
  { key: 'ALL_CLUB_ADMINS_ACCESS', name: 'All Club Admins Access', description: 'Every club admin on Duncit — club-admins.duncit.com.' },
  { key: 'ALL_HOSTS_ACCESS', name: 'All Hosts Access', description: 'Every host on Duncit — hosts.duncit.com.' },
  { key: 'ALL_PODS_ACCESS', name: 'All Pods Access', description: 'Every pod on Duncit — pods.duncit.com.' },
  { key: 'COMMUNICATIONS_MANAGER', name: 'Communications Manager', description: 'Communications console — communications.duncit.com.' },
  { key: 'LOGS_MANAGER', name: 'Logs Manager', description: 'Logs console — logs.duncit.com.' },
  { key: 'ANALYTICS_MANAGER', name: 'Analytics Manager', description: 'Analytics console — analytics.duncit.com.' },
  { key: 'LOCALIZATION_MANAGER', name: 'Localization Manager', description: 'Localization console — localization.duncit.com.' },
  { key: 'TARGETS_MANAGER', name: 'Targets Manager', description: 'Targets console — targets.duncit.com.' },
  { key: 'MCP_USER', name: 'MCP User', description: 'Connect Claude, ChatGPT or Gemini to Duncit through mcp.duncit.com — the AI acts with exactly the consoles this person already has.' },
  { key: 'MCP_MANAGER', name: 'MCP Manager', description: 'MCP console — mcp.duncit.com: every connection and tool call, usage and cost, and the MCP safety settings.' },
  { key: 'LOYALTY_MANAGER', name: 'Loyalty Manager', description: 'Loyalty console — loyalty.duncit.com: Duncit Coin, virtual gift cards and physical gift cards.' },
  { key: 'TESTS_MANAGER', name: 'Tests Manager', description: 'Tests console — tests.duncit.com: unit, E2E, stress, regression and manual testing, code quality and platform monitoring.' },
  { key: 'INTEL_USER', name: 'Intel User', description: 'Duncit Intel — intel.duncit.com: chat with company knowledge (files, code, Slack, Gmail, databases), private chat history and own uploads. Staging only by default.' },
  { key: 'INTEL_MANAGER', name: 'Intel Manager', description: 'Duncit Intel admin — intel.duncit.com: everything an Intel User can do, plus settings, connectors, sync, indexes and approving changes.' },
  { key: 'SIMULATOR_USER', name: 'Simulator User', description: 'App Web Simulator in the Tech console (tech.duncit.com) and nothing else there. What they may do in it is set in its own Access Management.' },
  { key: 'UPLOADS_MANAGER', name: 'Uploads Manager', description: 'Uploads console — uploads.duncit.com: every uploaded file (ImageKit and the VPS store) with who, when and from where, deleting and AI re-scans, the dashboard, Upload Settings and the Media Organizer.' },
  { key: 'WORKFLOWS_MANAGER', name: 'Workflows Manager', description: 'Workflows console (workflows.duncit.com): build, run and schedule workflows, answer their approvals and review AI decisions.' },
  { key: 'AGENTS_MANAGER', name: 'Agents Manager', description: 'Agents console (agents.duncit.com): Duncit bots and automations — club WhatsApp rules, their runs and their health.' },
  { key: 'ENGAGEMENT_MANAGER', name: 'Engagement Manager', description: 'Engagement console (engagement.duncit.com): Duncit engagement. It is new: sign in, a welcome dashboard and your profile.' },
  { key: 'LEARNING_MANAGER', name: 'Learning Manager', description: 'Learning console (learning.duncit.com): Duncit learning. It is new: sign in, a welcome dashboard and your profile.' },
];

// The portal login gate (PORTAL_ROLE_REQUIREMENTS / PORTAL_GATE_EXEMPT_KEYS /
// assertPortalLogin) now lives in @modules/portals.

/** The platform an account signed up on (user.signup.ts); exactly one per account. */
export const SIGNUP_PLATFORMS = ['ANDROID', 'IOS', 'MWEB', 'OTHER'] as const;
export type SignupPlatform = (typeof SIGNUP_PLATFORMS)[number];

/** RECORDED at creation; INFERRED by the backfill from the earliest history. */
export const SIGNUP_SOURCES = ['RECORDED', 'INFERRED'] as const;
export type SignupSource = (typeof SIGNUP_SOURCES)[number];
