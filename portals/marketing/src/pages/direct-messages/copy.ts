import type { Translate } from '@duncit/shell';
import type { SocialChatLabel, SocialConversation } from '../inbox-page/dm.queries';
import { PLATFORMS } from '../social-accounts-page/copy';
import type { SocialPlatform } from '../social-accounts-page/queries';
import type { SocialChatAttachmentKind, SocialChatPeriod } from './queries';

/**
 * Direct Messages' enums mapped to their Localization keys, written out in full
 * so the translation gate can see each one is used.
 */
export const CHAT_LABEL: Record<SocialChatLabel, string> = {
  HOT_LEAD: 'marketing.chats.labelHotLead',
  INTERESTED: 'marketing.chats.labelInterested',
  SUPPORT: 'marketing.chats.labelSupport',
  COMPLAINT: 'marketing.chats.labelComplaint',
  GENERAL: 'marketing.chats.labelGeneral',
  SPAM: 'marketing.chats.labelSpam',
};

export const CHAT_LABEL_COLORS = {
  HOT_LEAD: 'success',
  INTERESTED: 'info',
  SUPPORT: 'primary',
  COMPLAINT: 'error',
  GENERAL: 'default',
  SPAM: 'warning',
} as const satisfies Record<SocialChatLabel, string>;

export const ATTACHMENT_LABEL: Record<SocialChatAttachmentKind, string> = {
  IMAGE: 'marketing.chats.kindImage',
  VIDEO: 'marketing.chats.kindVideo',
  AUDIO: 'marketing.chats.kindAudio',
  FILE: 'marketing.chats.kindFile',
};

/** Why a network has no chat here; only the networks whose API gives no direct messages have one. */
export const UNSUPPORTED_REASON: Partial<Record<SocialPlatform, string>> = {
  THREADS: 'marketing.chats.unsupportedThreads',
  YOUTUBE: 'marketing.chats.unsupportedYoutube',
  LINKEDIN: 'marketing.chats.unsupportedLinkedin',
};

export const CHAT_PERIODS: readonly SocialChatPeriod[] = ['TODAY', 'YESTERDAY', 'LAST_7_DAYS', 'LAST_30_DAYS', 'ALL', 'CUSTOM'];

export const PERIOD_LABEL: Record<SocialChatPeriod, string> = {
  TODAY: 'marketing.chats.periodToday',
  YESTERDAY: 'marketing.chats.periodYesterday',
  LAST_7_DAYS: 'marketing.chats.period7',
  LAST_30_DAYS: 'marketing.chats.period30',
  ALL: 'marketing.chats.periodAll',
  CUSTOM: 'marketing.chats.periodCustom',
};

/** The network a chat page's address names (`/dms/instagram`), or null for one it does not know. */
export const networkOf = (slug: string | undefined): SocialPlatform | null => PLATFORMS.find((platform) => platform.toLowerCase() === slug) ?? null;

/** Who a chat is with, however much the network told us. */
export const personOf = (participant: SocialConversation['participant'], t: Translate): string =>
  participant.name || participant.username || t('marketing.inbox.unknownAuthor');
