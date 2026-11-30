import type { SocialChatLabel, SocialChatMatch, SocialChatMatchField, SocialPlatform } from '@duncit/gql-types';

/**
 * The chats' server values as their Localization keys (written out in full so
 * the translation gate sees each one is used), and what a file in a message is.
 */
export const NETWORK_KEY: Record<SocialPlatform, string> = {
  INSTAGRAM: 'socialChats.networkInstagram',
  FACEBOOK: 'socialChats.networkFacebook',
  THREADS: 'socialChats.networkThreads',
  YOUTUBE: 'socialChats.networkYoutube',
  LINKEDIN: 'socialChats.networkLinkedin',
  X: 'socialChats.networkX',
};

interface LabelView {
  key: string;
  color: 'success' | 'info' | 'warning' | 'error' | 'default';
}

export const LABEL_VIEW: Record<SocialChatLabel, LabelView> = {
  HOT_LEAD: { key: 'socialChats.labelHotLead', color: 'success' },
  INTERESTED: { key: 'socialChats.labelInterested', color: 'info' },
  SUPPORT: { key: 'socialChats.labelSupport', color: 'warning' },
  COMPLAINT: { key: 'socialChats.labelComplaint', color: 'error' },
  GENERAL: { key: 'socialChats.labelGeneral', color: 'default' },
  SPAM: { key: 'socialChats.labelSpam', color: 'default' },
};

export const MATCH_KEY: Record<SocialChatMatchField, string> = {
  HANDLE: 'socialChats.matchHandle',
  PHONE: 'socialChats.matchPhone',
  EMAIL: 'socialChats.matchEmail',
  MARKETING_LEAD: 'socialChats.matchMarketingLead',
};

/** The person's name, however much the network told us; '' when it told us nothing. */
export const personOf = ({ participant }: Pick<SocialChatMatch, 'participant'>): string => participant.name || participant.username;

export type AttachmentKind = 'image' | 'video' | 'audio' | 'file';
const IMAGE_TYPES = new Set(['image', 'sticker']);

/** How a file shows. Networks name a type ("image", "sticker") or send a MIME type ("image/jpeg"). */
export function attachmentKindOf(type: string): AttachmentKind {
  const [family] = type.toLowerCase().split('/');
  if (IMAGE_TYPES.has(family)) return 'image';
  return family === 'video' || family === 'audio' ? family : 'file';
}

/** The place on a map. */
export const mapHref = (latitude: number, longitude: number): string => `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
