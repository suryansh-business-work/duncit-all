// Single global source of truth for the app + portal identifiers that every
// log call is tagged with. Add a new console here and it automatically gets a
// `logs.portal.<name>` logger.
// crmApp is the internal Duncit CRM app (app/crm-app), its own stream apart from
// the member app so its logs and dashboards never mix with members'.
export const APPS = ['server', 'mWeb', 'mobileApp', 'crmApp'] as const;
export type AppKey = (typeof APPS)[number];

export const PORTALS = [
  'admin',
  'crm',
  'finance',
  'tech',
  'support',
  'website-app',
  'legal',
  'ai',
  'products',
  'marketing',
  'onboarding',
  'hr',
  'employee',
  'regional-club-admin',
  'ads-portal',
  'partners-app',
  'challenge-portal',
  'developers-portal',
  // The four directory consoles.
  'venues',
  'clubs',
  'club-admins',
  'hosts',
  'pods',
  // Shell-only consoles, awaiting their first screens.
  'communications',
  'logs',
  'analytics',
  // The pet store's console.
  'ecomm-portal',
  // Locales and translations.
  'localization',
  // Team goals and progress.
  'targets',
  // Gig Jobs moderation.
  'gig-jobs',
  // AI connectors (MCP): connections, tool calls and their settings.
  'mcp',
  // Duncit Coin and every gift card, virtual and printed.
  'loyalty',
  // Testing, code quality and platform monitoring.
  'tests',
  // Duncit Intel: internal business-intelligence chat, connectors and media.
  'intel',
  // Every uploaded file (ImageKit and the VPS store), upload settings and the media organizer.
  'uploads',
  // Workflows: a shell-only console, awaiting its first screens.
  'workflows',
  // Agents: a shell-only console, awaiting its first screens.
  'agents',
  // Engagement: a shell-only console, awaiting its first screens.
  'engagement',
  // Learning: a shell-only console, awaiting its first screens.
  'learning',
] as const;
export type PortalKey = (typeof PORTALS)[number];

/**
 * Four portals mount under a shorter config key than their folder/PORTALS name.
 * Logs carry the PORTALS name, so one portal never splits across two `portal`
 * values (e.g. `partners` from the shell vs `partners-app` from its own calls).
 */
const PORTAL_KEY_BY_CONFIG_KEY: Readonly<Record<string, PortalKey>> = {
  ads: 'ads-portal',
  challenge: 'challenge-portal',
  developers: 'developers-portal',
  partners: 'partners-app',
};

/** The `portal` value a log carries for a portal mounted under `configKey`. */
export function toPortalKey(configKey: string): string {
  return PORTAL_KEY_BY_CONFIG_KEY[configKey] ?? configKey;
}

// Public/marketing static sites (Astro). logs.website.<name>.
export const WEBSITES = ['duncit', 'partners', 'ads', 'status', 'earnwith', 'ecomm'] as const;
export type WebsiteKey = (typeof WEBSITES)[number];

import type { Environment } from './types';

/**
 * Classify a host (or full URL) into the SignOz `environment` bucket:
 *   localhost / 127.* / *.local / empty  → 'localhost'
 *   any host containing 'staging'         → 'staging'
 *   everything else                       → 'production'
 * Works for both `staging.crm.duncit.com` and a bare `localhost:5173`.
 */
export function detectEnvironment(hostOrUrl?: string | null): Environment {
  let host = (hostOrUrl ?? '').toLowerCase().trim();
  if (host.includes('://')) {
    try {
      host = new URL(host).hostname;
    } catch {
      /* fall through with the raw string */
    }
  }
  // IPv6 loopback (::1, [::1], with/without port) or nothing → local.
  if (!host || host.includes('::1')) return 'localhost';
  const bare = host.replace(/:\d+$/, ''); // strip a trailing :port
  if (bare === 'localhost' || bare.startsWith('127.') || bare.endsWith('.local')) {
    return 'localhost';
  }
  if (bare.includes('staging')) return 'staging';
  return 'production';
}
