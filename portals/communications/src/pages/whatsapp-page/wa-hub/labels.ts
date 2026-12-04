/**
 * Every code the WhatsApp hub shows, with the key of its words. Spelled out so
 * the copy gates see each key used; a code the server adds later shows as itself.
 */

export const PROVIDER_LABEL: Readonly<Record<string, string>> = {
  OPENWA: 'marketing.waHub.provider.OPENWA',
  AISENSY: 'marketing.waHub.provider.AISENSY',
};

export const CHANNEL_LABEL: Readonly<Record<string, string>> = {
  CLUB_AUTOMATION: 'marketing.waHub.channel.CLUB_AUTOMATION',
  CRM_GROUP: 'marketing.waHub.channel.CRM_GROUP',
  CRM_CHAT: 'marketing.waHub.channel.CRM_CHAT',
  CRM_BROADCAST: 'marketing.waHub.channel.CRM_BROADCAST',
  TEST: 'marketing.waHub.channel.TEST',
  AISENSY_SCENARIO: 'marketing.waHub.channel.AISENSY_SCENARIO',
  AISENSY_CAMPAIGN: 'marketing.waHub.channel.AISENSY_CAMPAIGN',
};

export const RECIPIENT_LABEL: Readonly<Record<string, string>> = {
  INDIVIDUAL: 'marketing.waHub.recipient.INDIVIDUAL',
  GROUP: 'marketing.waHub.recipient.GROUP',
};

export const ACTION_LABEL: Readonly<Record<string, string>> = {
  CREATED: 'marketing.waHub.action.CREATED',
  MEMBERS_ADDED: 'marketing.waHub.action.MEMBERS_ADDED',
  MEMBERS_REMOVED: 'marketing.waHub.action.MEMBERS_REMOVED',
  ADMINS_PROMOTED: 'marketing.waHub.action.ADMINS_PROMOTED',
  ADMINS_DEMOTED: 'marketing.waHub.action.ADMINS_DEMOTED',
  RENAMED: 'marketing.waHub.action.RENAMED',
  DESCRIBED: 'marketing.waHub.action.DESCRIBED',
  PICTURE_SET: 'marketing.waHub.action.PICTURE_SET',
  INVITE_RESET: 'marketing.waHub.action.INVITE_RESET',
};

export const STATUS_LABEL: Readonly<Record<string, string>> = {
  CONNECTED: 'marketing.waHub.status.CONNECTED',
  CONNECTING: 'marketing.waHub.status.CONNECTING',
  DISCONNECTED: 'marketing.waHub.status.DISCONNECTED',
  ERROR: 'marketing.waHub.status.ERROR',
};

type Translate = (key: string) => string;

/** The words for a code, or the code itself when there are none yet. */
export const labelOf = (map: Readonly<Record<string, string>>, code: string, t: Translate): string => (map[code] ? t(map[code]) : code);
