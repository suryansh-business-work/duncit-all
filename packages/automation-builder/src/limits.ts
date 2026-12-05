/**
 * Every limit the builder validates against, in one place.
 *
 * These MIRROR the server — they are not imported from it (a client package
 * never reaches into server code). Keep each number equal to its source:
 *   server/src/modules/ai/automation/automation.graph.ts
 *     TEXT_LIMIT, CAPTION_LIMIT, MAX_ROUTES, MAX_DELAY_AMOUNT, MAX_WAIT_HOURS, MEDIA_KINDS
 *   server/src/modules/ai/automation/automation.model.ts
 *     MAX_TAKEOVER_HOURS, DEFAULT_TAKEOVER_HOURS
 *   server/src/modules/ai/automation/bot/bot.settings.ts
 *     MAX_TEST_NUMBERS, MAX_BOT_NUMBERS
 * The server's checks still decide; matching them means a form with no red
 * text saves something the server accepts.
 */

/** The longest text message a send-text step may carry. */
export const TEXT_LIMIT = 4096;
/** The longest caption a send-media step may carry. */
export const CAPTION_LIMIT = 1024;
/** How many keyword routes one router step may have. */
export const MAX_ROUTES = 10;
/** The largest single pause of a delay step. */
export const MAX_DELAY_AMOUNT = 10_000;
/** The longest a wait-for-reply step waits, in hours. */
export const MAX_WAIT_HOURS = 720;
/** The longest a takeover or a handover keeps the bots quiet, in hours. */
export const MAX_TAKEOVER_HOURS = 168;
/** What a new bot's takeover and a fresh handover step start at, in hours. */
export const DEFAULT_TAKEOVER_HOURS = 4;
/** How many test numbers a bot may answer in test mode. */
export const MAX_TEST_NUMBERS = 20;
/** How many numbers one bot may be switched on for. */
export const MAX_BOT_NUMBERS = 20;
/** The file kinds a send-media step may send. */
export const MEDIA_KINDS = ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
