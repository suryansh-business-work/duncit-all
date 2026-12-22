/**
 * What the stores and the release screens allow, with nothing else in the file:
 * the services enforce these, and the MCP tools show an agent the same numbers
 * (microservices/mcp/catalog/docs/mobile-apps.docs.ts).
 */

/** The longest each copy field of a store listing may be, in characters. */
export const LISTING_TEXT_LIMITS = {
  name: 30,
  subtitle: 30,
  short_description: 80,
  description: 4000,
  keywords: 100,
  whats_new: 500,
  promotional_text: 170,
  copyright: 100,
  review_notes: 4000,
} as const;

/** Character and count limits, the stores' own. */
export const LISTING_LIMITS = {
  ...LISTING_TEXT_LIMITS,
  screenshots: 10,
  play_screenshots: 8,
} as const;

/** A staged Google Play rollout, in whole percent: 100 is everyone, so a stage stops at 99. */
export const ROLLOUT_PCT = { min: 1, maxStaged: 99, full: 100 } as const;

/** How often an open store issue may be raised again, in whole hours. */
export const REMINDER_HOURS = { min: 1, max: 168 } as const;
