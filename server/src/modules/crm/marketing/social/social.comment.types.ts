import type { ReplyTarget, SocialAccountHandle, SocialAppCredentials } from './social.types';

/**
 * Comments that are taken down, and comments the automation answers or takes
 * down by itself: the words every `social.comment.*` file shares.
 */

/** How a network takes a comment down: deleted, hidden from the public, or rejected off the video. */
export const SOCIAL_COMMENT_REMOVALS = ['DELETE', 'HIDE', 'REJECT'] as const;
export type SocialCommentRemoval = (typeof SOCIAL_COMMENT_REMOVALS)[number];

/** What the automation may do with a comment. */
export const SOCIAL_COMMENT_ACTIONS = ['NONE', 'REPLY', 'DELETE'] as const;
export type SocialCommentAction = (typeof SOCIAL_COMMENT_ACTIONS)[number];

/** Where an automated reply or delete stands. SKIPPED is a decision to leave the comment alone, its reason kept. */
export const SOCIAL_COMMENT_AUTOMATION_STATES = ['SCHEDULED', 'AWAITING_APPROVAL', 'RUNNING', 'DONE', 'FAILED', 'REJECTED', 'SKIPPED'] as const;
export type SocialCommentAutomationState = (typeof SOCIAL_COMMENT_AUTOMATION_STATES)[number];

/** Why the automation acted (the first four) or left the comment alone. */
export const SOCIAL_COMMENT_AUTOMATION_REASONS = [
  'POSITIVE',
  'NEUTRAL',
  'NEGATIVE',
  'FLAGGED',
  'NO_RULE',
  'OWN_COMMENT',
  'NO_TEXT',
  'HOLD_WORDS',
  'DAILY_CAP',
  'PERSON_LIMIT',
  'NOT_ALLOWED',
  'HANDLED',
  'NEEDS_PERSON',
  'SWITCHED_OFF',
] as const;
export type SocialCommentAutomationReason = (typeof SOCIAL_COMMENT_AUTOMATION_REASONS)[number];

/** Where an automated reply's words come from. */
export const SOCIAL_COMMENT_REPLY_SOURCES = ['AI', 'TEMPLATE'] as const;
export type SocialCommentReplySource = (typeof SOCIAL_COMMENT_REPLY_SOURCES)[number];

/** Why the AI flagged a comment (the codes its prompt names); Settings picks which of them are taken down. */
export const SOCIAL_COMMENT_CATEGORIES = ['ABUSE', 'HATE', 'THREAT', 'SEXUAL', 'SPAM', 'SCAM', 'PERSONAL_INFO', 'MISINFORMATION', 'COMPLAINT'] as const;
export type SocialCommentCategory = (typeof SOCIAL_COMMENT_CATEGORIES)[number];

/** The moderating half of a platform: taking a comment off one of the account's posts. */
export interface SocialCommentRemover {
  how: SocialCommentRemoval;
  remove(account: SocialAccountHandle, target: ReplyTarget, creds: SocialAppCredentials): Promise<void>;
}
