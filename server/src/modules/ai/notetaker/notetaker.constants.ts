/**
 * Duncit Meeting Notetaker: what every part of the engine agrees on.
 * One engine, four consoles; each console sees only its own meetings.
 */
export const NOTETAKER_SOURCES = ['AI', 'CRM', 'ONBOARDING', 'EMPLOYEE'] as const;
export type NotetakerSource = (typeof NOTETAKER_SOURCES)[number];

export const NOTETAKER_STATUSES = [
  'SCHEDULED',
  'QUEUED',
  'JOINING',
  'WAITING_ADMISSION',
  'RECORDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;
export type NotetakerStatus = (typeof NOTETAKER_STATUSES)[number];

/** A meeting the bot is in, or on its way into: what the worker is asked about. */
export const LIVE_STATUSES: readonly NotetakerStatus[] = ['JOINING', 'WAITING_ADMISSION', 'RECORDING'];

export const BUCKETS = {
  UPCOMING: ['SCHEDULED', 'QUEUED'],
  LIVE: LIVE_STATUSES,
  COMPLETED: ['PROCESSING', 'COMPLETED'],
  FAILED: ['FAILED', 'CANCELLED'],
} as const satisfies Record<string, readonly NotetakerStatus[]>;
export type NotetakerBucket = keyof typeof BUCKETS;

export const LINK_KINDS = ['CRM_LEAD', 'ONBOARDING_MEETING'] as const;
export type NotetakerLinkKind = (typeof LINK_KINDS)[number];

export const NOTES_STATUSES = ['NONE', 'GENERATING', 'READY', 'FAILED'] as const;
export type NotesStatus = (typeof NOTES_STATUSES)[number];

/** A Google Meet meeting link, the only kind the worker joins. */
export const MEET_URL = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?[^\s#]*)?$/;

export const LANGUAGES = ['auto', 'mixed', 'hi', 'en'] as const;

/** The name each console's bot joins under, until Tech renames it. */
export const DEFAULT_BOT_NAMES: Record<NotetakerSource, string> = {
  AI: 'Duncit AI Note Taker',
  CRM: 'Duncit CRM Note Taker',
  ONBOARDING: 'Duncit Onboarding Note Taker',
  EMPLOYEE: 'Duncit Employee Note Taker',
};

/** Who runs the engine: settings, health, every console's meetings. */
export const NOTETAKER_ADMIN_ROLES: readonly string[] = ['SUPER_ADMIN', 'TECH_MANAGER'];

/**
 * Who uses a console's notetaker (its portal role), and who sees every meeting of it.
 * Everyone else sees their own meetings (and, in Employee, their direct reports'):
 * a CRM or onboarding call is private to whoever recorded it until its reviewed
 * notes are saved to the shared record. SUPER_ADMIN sees all everywhere.
 */
export const SOURCE_ROLES: Record<NotetakerSource, { use: readonly string[]; all: readonly string[] }> = {
  AI: { use: ['AI_MANAGER'], all: ['AI_MANAGER'] },
  CRM: { use: ['CRM_MANAGER'], all: [] },
  ONBOARDING: { use: ['ONBOARDING_MANAGER'], all: [] },
  EMPLOYEE: { use: ['EMPLOYEE', 'HR_MANAGER'], all: ['HR_MANAGER'] },
};

/**
 * How long a meeting may wait in the queue past its time. Past it, the bot could only
 * arrive late (or, with a recurring link, in a different meeting), so the meeting fails
 * with the reason it waited and the person can try again.
 */
export const QUEUE_EXPIRY_MS = 30 * 60_000;

/** The speech integration the recorded audio is transcribed under. */
export const NOTETAKER_SPEECH = 'notetaker';
/** The OpenAI task the notes are written under (switch, limits and cost log). */
export const NOTETAKER_NOTES_TASK = 'notetaker.notes';
/** Google Calendar, read only, for meetings with a Meet link. */
export const CALENDAR_SCOPES = ['openid', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/calendar.events.readonly'];
export const CALENDAR_PURPOSE = 'notetaker_calendar';
