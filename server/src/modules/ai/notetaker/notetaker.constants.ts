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

/**
 * What the meeting is spoken in, as the speech service takes it: `auto` finds one language, `mixed`
 * follows people switching between languages phrase by phrase (Hinglish), the rest are language codes.
 */
export const LANGUAGES = [
  'auto', 'mixed', 'hi', 'en', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml', 'pa', 'ur',
  // Every other language Whisper writes down.
  'af', 'am', 'ar', 'as', 'az', 'ba', 'be', 'bg', 'bo', 'br', 'bs', 'ca', 'cs', 'cy', 'da', 'de', 'el', 'es', 'et', 'eu', 'fa', 'fi', 'fo', 'fr', 'gl', 'ha', 'haw', 'he', 'hr', 'ht', 'hu', 'hy', 'id', 'is', 'it', 'ja', 'jw', 'ka', 'kk', 'km', 'ko', 'la', 'lb', 'ln', 'lo', 'lt', 'lv', 'mg', 'mi', 'mk', 'mn', 'ms', 'mt', 'my', 'ne', 'nl', 'nn', 'no', 'oc', 'pl', 'ps', 'pt', 'ro', 'ru', 'sa', 'sd', 'si', 'sk', 'sl', 'sn', 'so', 'sq', 'sr', 'su', 'sv', 'sw', 'tg', 'th', 'tk', 'tl', 'tr', 'tt', 'uk', 'uz', 'vi', 'yi', 'yo', 'yue', 'zh',
] as const;

/** The language the notes are written in: the same as the meeting, or one fixed language. */
export const NOTES_LANGUAGES = ['same', 'en', 'hi', 'hinglish'] as const;

/** Where a finished meeting's notes can be sent. */
export const DELIVERY_CHANNELS = ['EMAIL', 'SLACK', 'WHATSAPP'] as const;
export type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number];

/** What is sent: the whole minutes of meeting, or one pointer of it. */
export const DELIVERY_CONTENTS = ['MOM', 'SUMMARY', 'ACTION_ITEMS', 'DECISIONS', 'FOLLOW_UPS'] as const;
export type DeliveryContent = (typeof DELIVERY_CONTENTS)[number];

/** Which moment plans the send: a person reviewed the notes (the safe default), or they were just written. */
export const DELIVERY_TRIGGERS = ['AFTER_REVIEW', 'AFTER_NOTES'] as const;
export type DeliveryTrigger = (typeof DELIVERY_TRIGGERS)[number];

/** When it goes once planned: at once, a while later, or at a fixed time of day. */
export const DELIVERY_SCHEDULES = ['NOW', 'DELAY', 'AT_TIME'] as const;
export type DeliverySchedule = (typeof DELIVERY_SCHEDULES)[number];

/** The sections a minutes of meeting can hold, in the order they are written. */
export const MOM_SECTIONS = ['summary', 'action_items', 'decisions', 'blockers', 'requirements', 'objections', 'commitments', 'follow_ups', 'completed_work', 'outputs'] as const;
export type MomSection = (typeof MOM_SECTIONS)[number];

export const DELIVERY_STATUSES = ['PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED', 'CANCELLED'] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

/** The name each console's bot joins under, until Tech renames it. */
export const DEFAULT_BOT_NAMES: Record<NotetakerSource, string> = {
  AI: 'Duncit AI Note Taker',
  CRM: 'Duncit CRM Note Taker',
  ONBOARDING: 'Duncit Onboarding Note Taker',
  EMPLOYEE: 'Duncit Employee Note Taker',
};

/** The Product Domains key of each console's address: where its Notetaker page lives. */
export const CONSOLE_URL_KEY: Record<NotetakerSource, 'aiUrl' | 'crmUrl' | 'onboardingUrl' | 'employeeUrl'> = {
  AI: 'aiUrl',
  CRM: 'crmUrl',
  ONBOARDING: 'onboardingUrl',
  EMPLOYEE: 'employeeUrl',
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
