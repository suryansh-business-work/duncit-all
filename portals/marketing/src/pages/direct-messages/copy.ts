import type { Translate } from '@duncit/shell';
import type {
  SocialAiPause,
  SocialChatEmotion,
  SocialChatLabel,
  SocialChatLeadType,
  SocialChatMood,
  SocialChatTrend,
  SocialConversation,
} from '../inbox-page/dm.queries';
import { PLATFORMS } from '../social-accounts-page/copy';
import type { SocialPlatform, SocialSeverity } from '../social-accounts-page/queries';
import type { SocialChatAttachmentKind, SocialChatLeadMatch, SocialChatPeriod } from './queries';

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

export const LEAD_TYPES: readonly SocialChatLeadType[] = ['VENUE_LEAD', 'HOST_LEAD', 'ECOMM_LEAD', 'CREATOR_LEAD', 'COMMUNITY_LEAD', 'WA_LEAD'];

export const LEAD_TYPE_LABEL: Record<SocialChatLeadType, string> = {
  VENUE_LEAD: 'marketing.chats.leadVenue',
  HOST_LEAD: 'marketing.chats.leadHost',
  ECOMM_LEAD: 'marketing.chats.leadEcomm',
  CREATOR_LEAD: 'marketing.chats.leadCreator',
  COMMUNITY_LEAD: 'marketing.chats.leadCommunity',
  WA_LEAD: 'marketing.chats.leadWhatsapp',
};

export const LEAD_MATCH_LABEL: Record<SocialChatLeadMatch, string> = {
  HANDLE: 'marketing.chats.matchHandle',
  PHONE: 'marketing.chats.matchPhone',
  EMAIL: 'marketing.chats.matchEmail',
  MARKETING_LEAD: 'marketing.chats.matchPipeline',
};

export const MOOD_LABEL: Record<SocialChatMood, string> = {
  POSITIVE: 'marketing.chats.moodPositive',
  NEUTRAL: 'marketing.chats.moodNeutral',
  NEGATIVE: 'marketing.chats.moodNegative',
  MIXED: 'marketing.chats.moodMixed',
};

export const MOOD_COLOR = { POSITIVE: 'success', NEUTRAL: 'info', NEGATIVE: 'error', MIXED: 'warning' } as const satisfies Record<SocialChatMood, string>;

export const TREND_LABEL: Record<SocialChatTrend, string> = {
  UP: 'marketing.chats.trendUp',
  STEADY: 'marketing.chats.trendSteady',
  DOWN: 'marketing.chats.trendDown',
};

export const URGENCY_LABEL: Record<SocialSeverity, string> = {
  LOW: 'marketing.chats.urgencyLow',
  MEDIUM: 'marketing.chats.urgencyMedium',
  HIGH: 'marketing.chats.urgencyHigh',
};

export const URGENCY_COLOR = { LOW: 'default', MEDIUM: 'warning', HIGH: 'error' } as const satisfies Record<SocialSeverity, string>;

export const EMOTION_LABEL: Record<SocialChatEmotion, string> = {
  HAPPY: 'marketing.chats.emotionHappy',
  EXCITED: 'marketing.chats.emotionExcited',
  CURIOUS: 'marketing.chats.emotionCurious',
  GRATEFUL: 'marketing.chats.emotionGrateful',
  CALM: 'marketing.chats.emotionCalm',
  CONFUSED: 'marketing.chats.emotionConfused',
  WORRIED: 'marketing.chats.emotionWorried',
  DISAPPOINTED: 'marketing.chats.emotionDisappointed',
  FRUSTRATED: 'marketing.chats.emotionFrustrated',
  ANGRY: 'marketing.chats.emotionAngry',
};

/** Why the AI stopped answering a chat. */
export const PAUSE_LABEL: Record<SocialAiPause, string> = {
  HUMAN_ASKED: 'marketing.chats.pauseHuman',
  INJECTION: 'marketing.chats.pauseInjection',
  SENSITIVE: 'marketing.chats.pauseSensitive',
  UNSURE: 'marketing.chats.pauseUnsure',
  UNSAFE_REPLY: 'marketing.chats.pauseUnsafe',
  LIMIT: 'marketing.chats.pauseLimit',
  FAILED: 'marketing.chats.pauseFailed',
};

/** The network a chat page's address names (`/dms/instagram`), or null for one it does not know. */
export const networkOf = (slug: string | undefined): SocialPlatform | null => PLATFORMS.find((platform) => platform.toLowerCase() === slug) ?? null;

/** The person's picture; their lead's where the network keeps its own to itself. */
export const avatarOf = ({ participant, mapped_lead: lead }: Pick<SocialConversation, 'participant' | 'mapped_lead'>): string | undefined =>
  participant.avatar_url || lead?.image_url || undefined;

/** Who a chat is with, however much the network told us. */
export const personOf = (participant: SocialConversation['participant'], t: Translate): string =>
  participant.name || participant.username || t('marketing.inbox.unknownAuthor');
