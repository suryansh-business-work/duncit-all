/**
 * Tech › Mobile Applications › Installed versions: the bounds the service
 * checks and the MCP tools show (microservices/mcp/catalog/docs/mobile-apps.docs.ts).
 */

/** How far back a device counts as still having the app, in whole days. */
export const ACTIVE_DAYS = { min: 1, max: 365, default: 30 } as const;

/** The update notice: the push title and body, in characters. */
export const UPDATE_NOTICE_LIMITS = { title: 65, body: 240 } as const;

/** One notice per app, platform and live version in this window, so nobody is pushed twice about one update. */
export const UPDATE_NOTICE_COOLDOWN_HOURS = 24;
