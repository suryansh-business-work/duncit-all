import type { StatusColorMap } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import type {
  SocialFollower,
  SocialFollowerBlock,
  SocialFollowerMessageStatus,
  SocialFollowerMessageWay,
  SocialFollowerReach,
  SocialFollowerReadStatus,
  SocialFollowerReason,
  SocialFollowerSource,
  SocialFollowerState,
} from './queries';

/**
 * Followers' enums mapped to their Localization keys, written out in full so
 * the translation gate can see each one is used.
 */
export const SOURCE_LABEL: Record<SocialFollowerSource, string> = {
  NETWORK: 'marketing.followers.fromNetwork',
  CHAT: 'marketing.followers.fromChat',
  FILE: 'marketing.followers.fromFile',
};

/** How an account's followers become known, in a sentence. */
export const SOURCE_NOTE: Record<SocialFollowerSource, string> = {
  NETWORK: 'marketing.followers.sourceNetwork',
  CHAT: 'marketing.followers.sourceChat',
  FILE: 'marketing.followers.sourceFile',
};

/** Why a list cannot be read; a network with no list at all is said by its SOURCE_NOTE. */
export const BLOCK_NOTE: Record<Exclude<SocialFollowerBlock, 'FILE_ONLY'>, string> = {
  SWITCHED_OFF: 'marketing.followers.blockSwitchedOff',
  NEEDS_PERMISSION: 'marketing.followers.blockPermission',
  RECONNECT: 'marketing.followers.blockReconnect',
};

export const STATE_LABEL: Record<SocialFollowerState, string> = {
  FOLLOWING: 'marketing.followers.stateFollowing',
  LEFT: 'marketing.followers.stateLeft',
};

export const STATE_COLORS: StatusColorMap = { FOLLOWING: 'success', LEFT: 'default' };

export const REACH_LABEL: Record<SocialFollowerReach, string> = {
  NOW: 'marketing.followers.reachNow',
  BY_HAND: 'marketing.followers.reachByHand',
  NONE: 'marketing.followers.reachNone',
};

export const REACH_COLORS: StatusColorMap = { NOW: 'success', BY_HAND: 'warning', NONE: 'default' };

export const REASON_LABEL: Record<SocialFollowerReason, string> = {
  READY: 'marketing.followers.whyReady',
  NEVER_WROTE: 'marketing.followers.whyNeverWrote',
  WINDOW_CLOSED: 'marketing.followers.whyWindowClosed',
  ACCOUNT_NOT_READY: 'marketing.followers.whyAccountNotReady',
  DMS_CLOSED: 'marketing.followers.whyDmsClosed',
  NO_ID: 'marketing.followers.whyNoId',
  NO_API: 'marketing.followers.whyNoApi',
  OPTED_OUT: 'marketing.followers.whyOptedOut',
  DO_NOT_MESSAGE: 'marketing.followers.whyDoNotMessage',
  LEFT: 'marketing.followers.whyLeft',
  TOO_SOON: 'marketing.followers.whyTooSoon',
  ALREADY_QUEUED: 'marketing.followers.whyAlreadyQueued',
  DAILY_LIMIT: 'marketing.followers.whyDailyLimit',
  INTERRUPTED: 'marketing.followers.whyInterrupted',
  SWITCHED_OFF: 'marketing.followers.whySwitchedOff',
  REFUSED: 'marketing.followers.whyRefused',
};

/** The reasons a logged message can carry, in the order its filter lists them. */
export const LOG_REASONS: readonly SocialFollowerReason[] = [
  'REFUSED',
  'WINDOW_CLOSED',
  'NEVER_WROTE',
  'OPTED_OUT',
  'DO_NOT_MESSAGE',
  'LEFT',
  'TOO_SOON',
  'DAILY_LIMIT',
  'ACCOUNT_NOT_READY',
  'SWITCHED_OFF',
  'INTERRUPTED',
];

export const MESSAGE_STATUS_LABEL: Record<SocialFollowerMessageStatus, string> = {
  QUEUED: 'marketing.followers.statusQueued',
  SENDING: 'marketing.followers.statusSending',
  SENT: 'marketing.followers.statusSent',
  FAILED: 'marketing.followers.statusFailed',
  SKIPPED: 'marketing.followers.statusSkipped',
  CANCELLED: 'marketing.followers.statusCancelled',
};

export const MESSAGE_STATUS_COLORS: StatusColorMap = { QUEUED: 'info', SENDING: 'info', SENT: 'success', FAILED: 'error', SKIPPED: 'warning', CANCELLED: 'default' };

export const WAY_LABEL: Record<SocialFollowerMessageWay, string> = {
  DIRECT: 'marketing.followers.wayDirect',
  BULK: 'marketing.followers.wayBulk',
  BY_HAND: 'marketing.followers.wayByHand',
};

export const READ_STATUS_LABEL: Record<SocialFollowerReadStatus, string> = {
  RUNNING: 'marketing.followers.readRunning',
  DONE: 'marketing.followers.readDone',
  PARTIAL: 'marketing.followers.readPartial',
  FAILED: 'marketing.followers.readFailed',
};

export const READ_STATUS_COLORS: StatusColorMap = { RUNNING: 'info', DONE: 'success', PARTIAL: 'warning', FAILED: 'error' };

/** The values of an enum as a column's filter options, in the order given. */
export const optionsOf = <T extends string>(values: readonly T[], labels: Record<T, string>, t: Translate) => values.map((value) => ({ value, label: t(labels[value]) }));

/** What a follower is called: their name, their @username, or that they have neither. */
export function nameOf(person: Pick<SocialFollower, 'name' | 'username'>, t: Translate): string {
  if (person.name) return person.name;
  return person.username ? `@${person.username}` : t('marketing.followers.noName');
}

/** Their @username under their name; '' when it is the name already shown. */
export const handleUnder = (person: Pick<SocialFollower, 'name' | 'username'>): string => (person.name && person.username ? `@${person.username}` : '');
