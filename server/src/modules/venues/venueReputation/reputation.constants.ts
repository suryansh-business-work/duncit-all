import type { OpenAiTaskKey } from '@modules/ai/openaiUsage/openaiUsage.tasks';

/**
 * AI Reputation Management for venues: the words every layer (server, screens,
 * MCP) shares. Duncit ratings and Google ratings are never merged: they have
 * their own sources and their own fields.
 */

/** What the venue's Google Business Profile link is doing right now. */
export const GOOGLE_CONNECTION_STATES = [
  'NOT_CONNECTED',
  'VERIFICATION_REQUIRED',
  'API_ACCESS_PENDING',
  'CONNECTED',
  'SYNC_FAILED',
  'AUTHORIZATION_EXPIRED',
] as const;
export type GoogleConnectionState = (typeof GOOGLE_CONNECTION_STATES)[number];

/** Where a review QR is placed. Scans and clicks are counted per source. */
export const REVIEW_QR_SOURCES = ['VENUE', 'TABLE', 'POS_RECEIPT', 'POD_COMPLETION', 'VISIT', 'NFC'] as const;
export type ReviewQrSource = (typeof REVIEW_QR_SOURCES)[number];

/** A reply is never published without a person approving it (there is no auto-publish). */
export const REPLY_STATUSES = ['PENDING_APPROVAL', 'PUBLISHED', 'REJECTED'] as const;
export type ReplyStatus = (typeof REPLY_STATUSES)[number];

export const REPLY_LANGUAGES = ['en', 'hi', 'hinglish'] as const;
export type ReplyLanguage = (typeof REPLY_LANGUAGES)[number];

export const REPLY_STYLES = ['PROFESSIONAL', 'FRIENDLY', 'CONCISE'] as const;
export type ReplyStyle = (typeof REPLY_STYLES)[number];

/** The Google scope Business Profile review access needs. */
export const GOOGLE_BUSINESS_SCOPE = 'https://www.googleapis.com/auth/business.manage';

export const REPUTATION_LOG = 'venue-reputation';

/** What a review link can count. A Google click is someone OPENING Google's page, never a posted review. */
export const REVIEW_EVENT_KINDS = ['SCAN', 'GOOGLE_CLICK', 'FEEDBACK_CLICK'] as const;
export type ReviewEventKind = (typeof REVIEW_EVENT_KINDS)[number];

/** A complaint opened from low first-party feedback. */
export const COMPLAINT_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

/** Feedback is for an experience Duncit saw happen: here, a pod at the venue the person checked in to. */
export const FEEDBACK_WINDOW_DAYS = 60;

/** The AI tasks, as the AI portal lists them (AI Features + Usage & Limits). */
export const REPUTATION_AI_TASK = {
  REPLY: 'venue_reputation.reply',
  RESOLUTION: 'venue_reputation.resolution',
  IMPROVEMENTS: 'venue_reputation.improvements',
} as const satisfies Record<string, OpenAiTaskKey>;

/** The OAuth `state` purpose: the one Google callback route sends this flow back here. */
export const VENUE_GOOGLE_PURPOSE = 'venue_google_business';

/** Where Venue Studio's web console shows the module (Partners console). */
export const REPUTATION_PAGE_PATH = '/venues/smart/reputation';
