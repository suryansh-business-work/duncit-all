import { VENUE_SMART_FLAG } from '@modules/platform/settings/featureFlagKeys';
import { hasPortalAccess } from '@modules/portals/portal.gate';
import { GATEWAY_ENDPOINT, MCP_PORTAL_KEY } from '../mcp.constants';
import type { McpCategoryKey } from './categories';

/**
 * The connector URLs. Each portal has its own — `https://mcp.duncit.com/<key>/mcp`
 * — serving the categories that console owns, so an AI client connected for
 * finance work sees finance tools and nothing else. The gateway at `/mcp`
 * serves every endpoint the person can open, through search-and-call tools
 * rather than two thousand entries in one list.
 *
 * `portal` is the console whose access decides whether the endpoint opens
 * (hasPortalAccess, the same check the console login makes). `mweb` and
 * `partners` are the member and partner apps, open to every signed-in account;
 * the resolvers behind each tool still decide what that account may actually do.
 */

export interface McpEndpoint {
  key: string;
  label: string;
  portal: string;
  /** Narrower than the console's own door: the seats that open this connector (SUPER_ADMIN always does). */
  roles?: readonly string[];
  categories: readonly McpCategoryKey[];
}

/** A partner studio's own connector: one partner seat opens it. */
export interface StudioEndpoint extends McpEndpoint {
  roles: readonly [string];
  /** Venue Studio only: the venue feature flag, which must be on and in the plan of a venue the person owns. */
  venuePlanFlag?: string;
}

/**
 * The partner studios. A partner connects an AI app to their own studio without
 * an MCP role (auth/studio-access.ts); every tool still runs as them, so the
 * resolvers keep them to their own venues, pods, clubs and brand.
 */
export const STUDIO_ENDPOINTS: readonly StudioEndpoint[] = [
  {
    key: 'venue-studio',
    label: 'Venue Studio',
    portal: 'partners',
    roles: ['VENUE_OWNER'],
    categories: ['venues', 'pods'],
    venuePlanFlag: VENUE_SMART_FLAG.MCP,
  },
  { key: 'host-studio', label: 'Host Studio', portal: 'partners', roles: ['HOST'], categories: ['hosts', 'pods'] },
  { key: 'club-studio', label: 'Club Admin Studio', portal: 'partners', roles: ['CLUB_ADMIN'], categories: ['clubs', 'pods'] },
  { key: 'brand-studio', label: 'Brand Studio', portal: 'partners', roles: ['ECOMM_MANAGER'], categories: ['partner-brand'] },
];

export const MCP_ENDPOINTS: readonly McpEndpoint[] = [
  {
    key: 'admin',
    label: 'Admin',
    portal: 'admin',
    categories: ['users', 'platform', 'uploads', 'pods', 'clubs', 'venues', 'hosts', 'engagement', 'moderation'],
  },
  { key: 'app', label: 'Duncit app (member)', portal: 'mweb', categories: ['account', 'pods', 'clubs', 'engagement', 'chat', 'support', 'legal'] },
  { key: 'partners', label: 'Partners app', portal: 'partners', categories: ['venues', 'hosts', 'partner-brand', 'gig-jobs', 'pods', 'clubs'] },
  ...STUDIO_ENDPOINTS,
  { key: 'pods', label: 'Pods console', portal: 'pods', categories: ['pods'] },
  { key: 'clubs', label: 'Clubs console', portal: 'clubs', categories: ['clubs'] },
  { key: 'club-admins', label: 'Club Admins console', portal: 'club-admins', categories: ['clubs'] },
  { key: 'regional-club-admin', label: 'Regional Club Admin', portal: 'regional-club-admin', categories: ['clubs', 'pods'] },
  { key: 'venues', label: 'Venues console', portal: 'venues', categories: ['venues'] },
  { key: 'hosts', label: 'Hosts console', portal: 'hosts', categories: ['hosts'] },
  { key: 'finance', label: 'Finance', portal: 'finance', categories: ['finance'] },
  { key: 'loyalty', label: 'Loyalty', portal: 'loyalty', categories: ['loyalty'] },
  { key: 'employee', label: 'Employee', portal: 'employee', categories: ['employee'] },
  { key: 'hr', label: 'HR', portal: 'hr', categories: ['hr'] },
  { key: 'products', label: 'Products (partner brands)', portal: 'products', categories: ['partner-brand'] },
  { key: 'ecomm-portal', label: 'E-commerce store', portal: 'ecomm-portal', categories: ['ecomm-store'] },
  { key: 'crm', label: 'CRM', portal: 'crm', categories: ['crm'] },
  { key: 'onboarding', label: 'Onboarding', portal: 'onboarding', categories: ['onboarding', 'hosts'] },
  { key: 'communications', label: 'Communications', portal: 'communications', categories: ['communications'] },
  { key: 'marketing', label: 'Marketing', portal: 'marketing', categories: ['marketing'] },
  { key: 'analytics', label: 'Analytics', portal: 'analytics', categories: ['analytics', 'clickstream'] },
  { key: 'targets', label: 'Targets', portal: 'targets', categories: ['targets'] },
  { key: 'engagement', label: 'Engagement', portal: 'engagement', categories: ['partner-engagement'] },
  { key: 'logs', label: 'Logs', portal: 'logs', categories: ['logs'] },
  // A SIMULATOR_USER opens the Tech console for the simulator alone, so the Tech connector asks for the Tech seat itself.
  { key: 'tech', label: 'Tech', portal: 'tech', roles: ['TECH_MANAGER'], categories: ['tech', 'logs', 'platform', 'uploads', 'simulator', 'openwa'] },
  { key: 'simulator', label: 'App Web Simulator', portal: 'tech', categories: ['simulator'] },
  // The OpenWA gateway alone (Tech › OpenWA): every capability, the registry, coverage and diagnostics.
  { key: 'openwa', label: 'OpenWA', portal: 'tech', roles: ['TECH_MANAGER'], categories: ['openwa'] },
  // Every uploaded file (uploads.duncit.com), plus the upload settings, media
  // organizer and upload operations it moved from Admin and Tech (self-service.ts).
  { key: 'uploads', label: 'Uploads', portal: 'uploads', categories: ['uploads'] },
  // Telemetry, error boundaries and the GraphQL monitor moved here from Tech too.
  { key: 'tests', label: 'Tests', portal: 'tests', categories: ['tests', 'logs'] },
  { key: 'ai', label: 'AI', portal: 'ai', categories: ['ai'] },
  // Its module is filed under AI, so only Intel's own operations are listed
  // (connector-shared.ts) — never the rest of the AI console.
  { key: 'intel', label: 'Duncit Intel', portal: 'intel', categories: [] },
  // Duncit bots and automations; only the operations its screens send (connector-shared.ts).
  { key: 'agents', label: 'Agents', portal: 'agents', categories: [] },
  // Staff-only Learnings (learning.duncit.com); only the operations its screens send (connector-shared.ts).
  // The console opens to staff of every portal with training videos; its connector stays with its own seat.
  { key: 'learning', label: 'Learning', portal: 'learning', roles: ['LEARNING_MANAGER'], categories: [] },
  // Builds and runs workflows; what a run does elsewhere is still the person's own consoles' tools.
  { key: 'workflows', label: 'Workflows', portal: 'workflows', categories: ['workflows'] },
  { key: 'localization', label: 'Localization', portal: 'localization', categories: ['localization'] },
  { key: 'legal', label: 'Legal', portal: 'legal', categories: ['legal'] },
  { key: 'support', label: 'Support', portal: 'support', categories: ['support', 'moderation'] },
  { key: 'website-app', label: 'Website & CMS', portal: 'website-app', categories: ['website'] },
  { key: 'challenge', label: 'Challenges', portal: 'challenge', categories: ['challenges'] },
  { key: 'gig-jobs', label: 'Gig Jobs', portal: 'gig-jobs', categories: ['gig-jobs'] },
  { key: 'ads', label: 'Ads', portal: 'ads', categories: ['ads'] },
  { key: 'mcp', label: 'MCP console', portal: MCP_PORTAL_KEY, categories: ['mcp'] },
  // Duncit Lite is its own product with its own accounts: every MCP user may
  // open it (like the member app), and Lite's resolvers decide what their Lite
  // account — found by email — may do. Admin tools need a Lite admin.
  { key: 'lite', label: 'Duncit Lite', portal: 'mweb', categories: ['lite'] },
];

const BY_KEY: ReadonlyMap<string, McpEndpoint> = new Map(MCP_ENDPOINTS.map((e) => [e.key, e]));
const STUDIO_BY_KEY: ReadonlyMap<string, StudioEndpoint> = new Map(STUDIO_ENDPOINTS.map((e) => [e.key, e]));

export const findEndpoint = (key: string): McpEndpoint | undefined => BY_KEY.get(key);

export const findStudioEndpoint = (key: string): StudioEndpoint | undefined => STUDIO_BY_KEY.get(key);

/** Whether these roles open the endpoint: its console's door, then its own seats. */
export function opensEndpoint(endpoint: McpEndpoint, roles: readonly string[]): boolean {
  if (!hasPortalAccess(endpoint.portal, roles)) return false;
  return !endpoint.roles || roles.includes('SUPER_ADMIN') || endpoint.roles.some((role) => roles.includes(role));
}

/** The endpoints this account can open — the gateway serves exactly these. */
export function accessibleEndpoints(roles: readonly string[]): McpEndpoint[] {
  return MCP_ENDPOINTS.filter((endpoint) => opensEndpoint(endpoint, roles));
}

/** Every endpoint that serves a category. */
export function endpointsForCategory(category: McpCategoryKey): string[] {
  return MCP_ENDPOINTS.filter((endpoint) => endpoint.categories.includes(category)).map((e) => e.key);
}

/** `/mcp` for the gateway, `/<key>/mcp` for every other endpoint. */
export const endpointPath = (key: string): string => (key === GATEWAY_ENDPOINT ? '/mcp' : `/${key}/mcp`);
