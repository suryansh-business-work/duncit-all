import { PORTAL_ROLE_REQUIREMENTS } from '@modules/portals/portal.constants';

/**
 * The numbers every part of Learning tracking agrees on: what counts as a skip,
 * as fast, as completed, and how much a single heartbeat may claim. Kept in one
 * place so the tracker, the reports and their tests cannot drift apart.
 */

/** Who reads other people's learning: the platform admins and the Learning console's own seat. */
export const LEARNING_MANAGERS: readonly string[] = ['SUPER_ADMIN', 'LEARNING_MANAGER'];

/** Everyone who signs in to the Learning console: the team a manager's overview lists. */
export const LEARNING_STAFF_ROLES: readonly string[] = [...new Set(['SUPER_ADMIN', ...(PORTAL_ROLE_REQUIREMENTS.learning ?? [])])];

// ---- a heartbeat -----------------------------------------------------------
/** One beat covers at most this many seconds, of video and of the clock. */
export const MAX_BEAT_SEC = 30;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
/** The position may sit this far past the end (player rounding). */
export const END_SLACK_SEC = 1;
/** A beat's `played_sec` may exceed wall time x speed by this factor (timer jitter). */
export const PLAYED_TOLERANCE = 1.25;
/** Real time a session may have claimed beyond the server's own clock (network and timer jitter). */
export const WALL_SLACK_SEC = 10;
/** Watched ranges closer than this are one range (the player's timer jitter between two beats). */
export const RANGE_GAP_SEC = 1;
/** Most ranges kept per person and video; past it the closest two are joined. */
export const MAX_RANGES = 120;
/** Sessions remembered per person and video, for replay protection. */
export const MAX_SESSIONS = 10;
/** Tries a concurrent write gets before the caller is asked to retry. */
export const MAX_WRITE_ATTEMPTS = 4;

// ---- completion and integrity ---------------------------------------------
/** Watched share of the video that completes it. */
export const COMPLETE_SHARE = 0.9;
/** Watched share that completes it when the video played to its end. */
export const ENDED_SHARE = 0.8;
/** A forward jump of more than this is a skip. */
export const SKIP_MIN_SEC = 10;
/** Playing faster than this is "fast". */
export const FAST_SPEED = 2;
/** More than this share of the video jumped over: skipped_ahead. */
export const SKIPPED_SHARE = 0.25;
/** More than this share of played time fast / of the clock hidden or muted. */
export const MAJORITY_SHARE = 0.5;
/** Finished in less than this share of its length on the clock: too_quick. */
export const TOO_QUICK_SHARE = 0.4;
/** Below this many seconds there is too little to judge a share by. */
export const FLAG_MIN_SAMPLE_SEC = 10;
/** A day counts as a study day from this many seconds of video played. */
export const ACTIVE_DAY_MIN_SEC = 60;

export const LEARNING_FLAGS = [
  'skipped_ahead',
  'sped_through',
  'mostly_hidden',
  'mostly_muted',
  'manual_tick',
  'too_quick',
] as const;
export type LearningFlag = (typeof LEARNING_FLAGS)[number];

// ---- lists -----------------------------------------------------------------
export const DASHBOARD_DAYS_DEFAULT = 30;
export const DASHBOARD_DAYS_MIN = 7;
export const DASHBOARD_DAYS_MAX = 90;
export const CONTINUE_LIMIT = 8;
export const TEAM_PAGE_SIZE = 25;
export const TEAM_MAX_PAGE_SIZE = 100;
/** The colleagues list is for everyone, so it pages smaller. */
export const COLLEAGUE_PAGE_SIZE = 20;
export const COLLEAGUE_MAX_PAGE_SIZE = 50;
/** The most colleagues one comparison reads: a team of this size is ranked in one pass. */
export const COLLEAGUE_SCAN_LIMIT = 2000;
/** Videos one status change or reorder may name. */
export const MANAGE_MAX_IDS = 500;
/** The language a pair of recordings is shown in when the caller names none. */
export const DEFAULT_PAIR_LANGUAGE = 'en';

// ---- fields mirrored from the clients (the server imports no @duncit/* package) ----
/** One video in two languages: "CRM-001". */
export const PAIR_KEY_PATTERN = /^[A-Z0-9][A-Z0-9._-]*$/;
export const PAIR_KEY_MAX = 80;
/** The player's random session id. */
export const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
export const SESSION_ID_MIN = 8;
export const SESSION_ID_MAX = 64;
export const MAX_RENDITIONS = 6;
export const RENDITION_LABEL_MAX = 12;
export const RENDITION_MIN_HEIGHT = 144;
export const RENDITION_MAX_HEIGHT = 4320;

const SLUG_MAX = 80;
const joinSlug = (text: string, separators: RegExp) => text.toLowerCase().split(separators).filter(Boolean).join('-').slice(0, SLUG_MAX);

/**
 * A playlist's name as it is written in a URL: "A: Portal and MCP track" ->
 * "a-portal-and-mcp-track". A Latin accent is dropped; every other combining
 * mark stays, or a Hindi name would lose its matras.
 */
export function playlistSlug(playlist: string): string {
  return joinSlug(playlist.normalize('NFKD').replaceAll(/[\u0300-\u036f]/g, ''), /[^\p{L}\p{M}\p{N}]+/u);
}

/** The slug links were written with before marks were kept, so an old link still opens its playlist. */
export const legacyPlaylistSlug = (playlist: string): string => joinSlug(playlist.normalize('NFKD'), /[^\p{L}\p{N}]+/u);

/** The address of the videos filed under no playlist. */
export const UNFILED_SLUG = 'unfiled';

/** The address of a playlist, or of the videos with none. */
export const listSlug = (playlist: string): string => playlistSlug(playlist) || UNFILED_SLUG;

/** Whether a link's slug names this playlist, written the new way or the old. */
export function namesPlaylist(playlist: string, slug: string): boolean {
  const asked = slug.normalize('NFKD').toLowerCase();
  return asked === listSlug(playlist) || (playlist !== '' && asked === legacyPlaylistSlug(playlist));
}

/** What makes two rows one video: their pair key, or the row itself when it has none. */
export const videoKey = (row: { _id: unknown; pair_key?: string | null }): string => (row.pair_key ? row.pair_key : String(row._id));

/** The same rule as a Mongo expression, for `$group`. */
export const VIDEO_KEY_EXPR = {
  $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$pair_key', ''] } }, 0] }, '$pair_key', { $toString: '$_id' }],
} as const;

export const round1 = (value: number): number => Math.round(value * 10) / 10;
export const round3 = (value: number): number => Math.round(value * 1000) / 1000;
