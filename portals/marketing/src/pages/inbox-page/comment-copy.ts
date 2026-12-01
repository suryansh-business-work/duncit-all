import type {
  SocialCommentAction,
  SocialCommentAutomation,
  SocialCommentAutomationReason,
  SocialCommentAutomationState,
  SocialCommentCategory,
  SocialCommentRemoval,
} from './comments.queries';

/**
 * Deleting a comment and what the automation did, mapped to their Localization
 * keys, written out in full so the translation gate can see each one is used.
 */
export const REMOVED_LABEL: Record<SocialCommentRemoval, string> = {
  DELETE: 'marketing.comments.removedDelete',
  HIDE: 'marketing.comments.removedHide',
  REJECT: 'marketing.comments.removedReject',
};

/** The words of taking one down, by what its network does: the button, the question and the answer. */
export const REMOVAL_COPY: Record<SocialCommentRemoval, { action: string; title: string; body: string; done: string }> = {
  DELETE: { action: 'marketing.comments.deleteAction', title: 'marketing.comments.deleteTitle', body: 'marketing.comments.deleteBody', done: 'marketing.comments.deletedToast' },
  HIDE: { action: 'marketing.comments.hideAction', title: 'marketing.comments.hideTitle', body: 'marketing.comments.hideBody', done: 'marketing.comments.hiddenToast' },
  REJECT: { action: 'marketing.comments.rejectAction', title: 'marketing.comments.rejectTitle', body: 'marketing.comments.rejectBody', done: 'marketing.comments.rejectedToast' },
};

const STATE_LABEL: Record<SocialCommentAutomationState, string> = {
  SCHEDULED: 'marketing.comments.replyScheduled',
  AWAITING_APPROVAL: 'marketing.comments.awaitingApproval',
  RUNNING: 'marketing.comments.running',
  DONE: 'marketing.comments.autoReplied',
  FAILED: 'marketing.comments.failed',
  REJECTED: 'marketing.comments.rejected',
  SKIPPED: 'marketing.comments.leftForPerson',
};

export const AUTOMATION_STATES: readonly SocialCommentAutomationState[] = ['SCHEDULED', 'AWAITING_APPROVAL', 'RUNNING', 'DONE', 'FAILED', 'REJECTED', 'SKIPPED'];

/** The states as the table's filter names them: one word for a reply and a delete alike. */
export const STATE_FILTER_LABEL: Record<SocialCommentAutomationState, string> = {
  ...STATE_LABEL,
  SCHEDULED: 'marketing.comments.filterScheduled',
  DONE: 'marketing.comments.filterDone',
};

const DELETE_LABEL: Partial<Record<SocialCommentAutomationState, string>> = {
  SCHEDULED: 'marketing.comments.deleteScheduled',
  DONE: 'marketing.comments.autoDeleted',
};

/** What to call where it stands: a delete and a reply that went through read differently. */
export const automationLabel = ({ action, state }: Pick<SocialCommentAutomation, 'action' | 'state'>): string =>
  (action === 'DELETE' ? DELETE_LABEL[state] : undefined) ?? STATE_LABEL[state];

export const AUTOMATION_COLORS = {
  SCHEDULED: 'info',
  AWAITING_APPROVAL: 'warning',
  RUNNING: 'info',
  DONE: 'success',
  FAILED: 'error',
  REJECTED: 'default',
  SKIPPED: 'default',
} as const satisfies Record<SocialCommentAutomationState, string>;

export const REASON_LABEL: Record<SocialCommentAutomationReason, string> = {
  POSITIVE: 'marketing.comments.reasonPositive',
  NEUTRAL: 'marketing.comments.reasonNeutral',
  NEGATIVE: 'marketing.comments.reasonNegative',
  FLAGGED: 'marketing.comments.reasonFlagged',
  NO_RULE: 'marketing.comments.reasonNoRule',
  OWN_COMMENT: 'marketing.comments.reasonOwnComment',
  NO_TEXT: 'marketing.comments.reasonNoText',
  HOLD_WORDS: 'marketing.comments.reasonHoldWords',
  DAILY_CAP: 'marketing.comments.reasonDailyCap',
  PERSON_LIMIT: 'marketing.comments.reasonPersonLimit',
  NOT_ALLOWED: 'marketing.comments.reasonNotAllowed',
  HANDLED: 'marketing.comments.reasonHandled',
  NEEDS_PERSON: 'marketing.comments.reasonNeedsPerson',
  SWITCHED_OFF: 'marketing.comments.reasonSwitchedOff',
};

export const ACTION_LABEL: Record<SocialCommentAction, string> = {
  NONE: 'marketing.comments.actionNone',
  REPLY: 'marketing.comments.actionReply',
  DELETE: 'marketing.comments.actionDelete',
};

/** The reasons the AI flags for, worst first. */
export const CATEGORIES: readonly SocialCommentCategory[] = ['ABUSE', 'HATE', 'THREAT', 'SEXUAL', 'SPAM', 'SCAM', 'PERSONAL_INFO', 'MISINFORMATION', 'COMPLAINT'];
