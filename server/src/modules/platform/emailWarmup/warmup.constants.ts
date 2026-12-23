/**
 * Email Warm-up: the fixed vocabulary of the feature. Every number an operator
 * may change lives in the settings record (warmup.model.ts), not here; these
 * are the starting values a fresh install gets and the hard limits no setting
 * may cross.
 */

/** Which flow a signed OAuth state belongs to (the Gmail callback serves several). */
export const EMAIL_WARMUP_PURPOSE = 'email_warmup_connect';

/**
 * Read and file mail (gmail.modify: open it, take it out of Spam, mark it
 * important, move it under the warm-up label) and send as the mailbox.
 * gmail.modify is a restricted scope; the accounts are the company's own
 * Google Workspace users, so the OAuth client is an Internal app and Google
 * asks for no verification.
 */
export const WARMUP_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.send',
];
export const GMAIL_MODIFY_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';

/** Where the warm-up page lives in the Communications console. */
export const WARMUP_PAGE_PATH = '/emails/warm-up';

export const WARMUP_ROLES = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER'];

/** A mailbox that only sends (Duncit's SMTP sender) or a Gmail mailbox that sends and receives. */
export const MAILBOX_KINDS = ['GMAIL', 'SMTP'] as const;
export type MailboxKind = (typeof MAILBOX_KINDS)[number];

export const MAILBOX_STATUSES = ['WARMING', 'READY', 'NEEDS_RECOVERY', 'PAUSED', 'ERROR'] as const;
export type MailboxStatus = (typeof MAILBOX_STATUSES)[number];

/** Where a warm-up mail was found in the receiving mailbox. */
export const PLACEMENTS = ['PENDING', 'INBOX', 'SPAM', 'PROMOTIONS', 'OTHER_TAB', 'NOT_FOUND'] as const;
export type Placement = (typeof PLACEMENTS)[number];

export const MESSAGE_KINDS = ['SEND', 'REPLY'] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const MESSAGE_STATUSES = ['SENT', 'FAILED', 'SKIPPED'] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

/** The pool is the company's own mailboxes; past this the in-house pool is not the right tool. */
export const MAX_MAILBOXES = 100;

export const DAY_MS = 24 * 60 * 60 * 1000;
/** The health window (Instantly's: inbox ÷ sent over the last 7 days). */
export const HEALTH_WINDOW_DAYS = 7;
/** A mail not found in the receiving mailbox after this long counts as missing. */
export const NOT_FOUND_AFTER_MS = DAY_MS;
/** Ready to send campaigns: this many days of warm-up and a health above READY_HEALTH. */
export const READY_AFTER_DAYS = 14;
export const READY_HEALTH = 90;
/** Below this a mailbox that has been warming for a while needs recovery. */
export const RECOVERY_HEALTH = 70;
/** The fewest found mails before a health score means anything. */
export const MIN_SAMPLE = 5;

/** Starting values for the settings record. */
export const DEFAULT_SETTINGS = {
  start_per_day: 2,
  ramp_per_day: 1,
  max_per_day: 40,
  reply_rate: 30,
  weekdays_only: false,
  window_start: '09:00',
  window_end: '19:00',
  timezone: 'Asia/Kolkata',
  label_name: 'Duncit Warm-up',
  languages: ['en', 'hinglish'],
  pause_failure_rate: 3,
} as const;

/** Hard limits every saved setting is checked against. */
export const LIMITS = {
  per_day_max: 100,
  ramp_max: 10,
  reply_rate_max: 100,
  failure_rate_max: 50,
} as const;

/**
 * A time of day, 00:00 to 23:59. The mirror of CLOCK_TIME in @duncit/regex (the
 * console's form uses that one), restated because server/src imports no
 * @duncit/* package; the server is the check a hand-written mutation meets.
 */
export const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

/** Length of the random warm-up tag the server generates (letters and digits). */
export const TAG_LENGTH = 6;

export const WARMUP_LANGUAGES = ['en', 'hinglish', 'hi'] as const;
export type WarmupLanguage = (typeof WARMUP_LANGUAGES)[number];
