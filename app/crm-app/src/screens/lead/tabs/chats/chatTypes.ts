import type { ResultOf, VariablesOf } from '@graphql-typed-document-node/core';
import type { CrmTone } from '@duncit/utils';

import type { IconName } from '@/components/mobile/EmptyState';
import type {
  CrmAppSocialChatThreadDocument,
  CrmAppSocialChatsDocument,
} from '@/graphql/socialChats';

export type ChatSubject = VariablesOf<typeof CrmAppSocialChatsDocument>['subject'];
export type Chat = ResultOf<typeof CrmAppSocialChatsDocument>['socialChatHistory'][number];
export type ChatMessage = ResultOf<
  typeof CrmAppSocialChatThreadDocument
>['socialChatHistoryThread'][number];

/**
 * The chats' server values as the portal words and colours them (the keys are
 * written out in full so the translation gate sees each one is used).
 */
export const NETWORK: Record<Chat['platform'], { key: string; icon: IconName }> = {
  INSTAGRAM: { key: 'socialChats.networkInstagram', icon: 'photo-camera' },
  FACEBOOK: { key: 'socialChats.networkFacebook', icon: 'facebook' },
  THREADS: { key: 'socialChats.networkThreads', icon: 'alternate-email' },
  YOUTUBE: { key: 'socialChats.networkYoutube', icon: 'smart-display' },
  LINKEDIN: { key: 'socialChats.networkLinkedin', icon: 'business' },
  X: { key: 'socialChats.networkX', icon: 'close' },
};

export const LABEL_VIEW: Record<NonNullable<Chat['chat_label']>, { key: string; tone: CrmTone }> = {
  HOT_LEAD: { key: 'socialChats.labelHotLead', tone: 'success' },
  INTERESTED: { key: 'socialChats.labelInterested', tone: 'info' },
  SUPPORT: { key: 'socialChats.labelSupport', tone: 'warning' },
  COMPLAINT: { key: 'socialChats.labelComplaint', tone: 'error' },
  GENERAL: { key: 'socialChats.labelGeneral', tone: 'default' },
  SPAM: { key: 'socialChats.labelSpam', tone: 'default' },
};

export const MATCH_KEY: Record<Chat['matched_on'][number], string> = {
  HANDLE: 'socialChats.matchHandle',
  PHONE: 'socialChats.matchPhone',
  EMAIL: 'socialChats.matchEmail',
  MARKETING_LEAD: 'socialChats.matchMarketingLead',
};

/** The person's name, however much the network told us; '' when it told us nothing. */
export const personOf = ({ participant }: Pick<Chat, 'participant'>): string =>
  participant.name || participant.username;

const IMAGE_TYPES = new Set(['image', 'sticker']);

/** The preview of a file. Networks name a type ("image", "sticker") or send a MIME type ("image/jpeg"). */
export function previewKindOf(type: string): 'IMAGE' | 'VIDEO' | 'AUDIO' | null {
  const family = type.toLowerCase().split('/', 1).join('');
  if (IMAGE_TYPES.has(family)) return 'IMAGE';
  if (family === 'video') return 'VIDEO';
  return family === 'audio' ? 'AUDIO' : null;
}

/** The place on a map. */
export const mapHref = (latitude: number, longitude: number): string =>
  `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
