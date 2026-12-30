import type { CrmTone } from './crm-quality-labels';

/**
 * Marketing campaigns: the words and tones of every code the server answers
 * (server/src/modules/crm/marketing/campaigns/campaign.types.ts). Keys are literal, so the
 * localization gate sees each one. Shared by the portals (@duncit/campaign-history) and the
 * Duncit CRM app, so a code reads the same wherever it is shown.
 */
export interface CampaignCodeView {
  labelKey: string;
  tone: CrmTone;
}

type Code = string | null | undefined;
type View = readonly [labelKey: string, tone: CrmTone];
type Views = Readonly<Record<string, View>>;

const UNKNOWN_KEY = 'campaignHistory.unknown';
const UNKNOWN_VIEW: View = [UNKNOWN_KEY, 'default'];

const codesOf = <C extends string>(words: Readonly<Record<C, unknown>>): readonly C[] => Object.keys(words) as C[];

/** The key of a code's words; "Unknown" for one this build has not heard of. */
const keyer = (keys: Readonly<Record<string, string>>) => {
  const known = new Map(Object.entries(keys));
  return (code: Code): string => known.get(code ?? '') ?? UNKNOWN_KEY;
};

/** The same, for a code that says nothing when it is not known. */
const optionalKeyer = (keys: Readonly<Record<string, string>>) => {
  const known = new Map(Object.entries(keys));
  return (code: Code): string | null => known.get(code ?? '') ?? null;
};

const viewer = (views: Views) => {
  const known = new Map(Object.entries(views));
  return (code: Code): CampaignCodeView => {
    const [labelKey, tone] = known.get(code ?? '') ?? UNKNOWN_VIEW;
    return { labelKey, tone };
  };
};

/** How a campaign goes out. */
const CHANNEL_KEYS = {
  EMAIL: 'campaignHistory.channel.email',
  WHATSAPP: 'campaignHistory.channel.whatsapp',
  NOTIFICATION: 'campaignHistory.channel.notification',
  POPUP: 'campaignHistory.channel.popup',
  STATUS: 'campaignHistory.channel.status',
  INSTAGRAM: 'campaignHistory.channel.instagram',
  FACEBOOK: 'campaignHistory.channel.facebook',
  THREADS: 'campaignHistory.channel.threads',
  YOUTUBE: 'campaignHistory.channel.youtube',
  LINKEDIN: 'campaignHistory.channel.linkedin',
  X: 'campaignHistory.channel.x',
} as const;
export type CampaignChannel = keyof typeof CHANNEL_KEYS;
export const CAMPAIGN_CHANNELS = codesOf(CHANNEL_KEYS);
export const campaignChannelKey = keyer(CHANNEL_KEYS);

/** Where a campaign is. */
const STATE_VIEWS = {
  DRAFT: ['campaignHistory.state.draft', 'default'],
  SCHEDULED: ['campaignHistory.state.scheduled', 'info'],
  SENDING: ['campaignHistory.state.sending', 'warning'],
  PAUSED: ['campaignHistory.state.paused', 'warning'],
  SENT: ['campaignHistory.state.sent', 'success'],
  PARTIAL: ['campaignHistory.state.partial', 'warning'],
  FAILED: ['campaignHistory.state.failed', 'error'],
  CANCELLED: ['campaignHistory.state.cancelled', 'default'],
  LIVE: ['campaignHistory.state.live', 'success'],
  ENDED: ['campaignHistory.state.ended', 'default'],
} as const satisfies Views;
export type CampaignState = keyof typeof STATE_VIEWS;
export const CAMPAIGN_STATES = codesOf(STATE_VIEWS);
export const campaignStateView = viewer(STATE_VIEWS);

/** Where one person of a campaign is. */
const STATUS_VIEWS = {
  PENDING: ['campaignHistory.status.pending', 'default'],
  SENDING: ['campaignHistory.status.sending', 'warning'],
  SENT: ['campaignHistory.status.sent', 'success'],
  SKIPPED: ['campaignHistory.status.skipped', 'warning'],
  FAILED: ['campaignHistory.status.failed', 'error'],
} as const satisfies Views;
export type CampaignRecipientStatus = keyof typeof STATUS_VIEWS;
export const CAMPAIGN_RECIPIENT_STATUSES = codesOf(STATUS_VIEWS);
export const campaignRecipientStatusView = viewer(STATUS_VIEWS);

/** Why somebody in the audience is left out. */
const REASON_KEYS = {
  NO_EMAIL: 'campaignHistory.reason.noEmail',
  INVALID_EMAIL: 'campaignHistory.reason.invalidEmail',
  NO_NUMBER: 'campaignHistory.reason.noNumber',
  INVALID_NUMBER: 'campaignHistory.reason.invalidNumber',
  NOT_ON_WHATSAPP: 'campaignHistory.reason.notOnWhatsapp',
  NO_NAME: 'campaignHistory.reason.noName',
  MISSING_VARIABLE: 'campaignHistory.reason.missingVariable',
  DUPLICATE: 'campaignHistory.reason.duplicate',
  OPTED_OUT: 'campaignHistory.reason.optedOut',
  NO_CONSENT: 'campaignHistory.reason.noConsent',
  DO_NOT_CAMPAIGN: 'campaignHistory.reason.doNotCampaign',
  WEEKLY_CAP: 'campaignHistory.reason.weeklyCap',
  RECENTLY_MESSAGED: 'campaignHistory.reason.recentlyMessaged',
  EARLIER_RUN: 'campaignHistory.reason.earlierRun',
  NO_ACCOUNT: 'campaignHistory.reason.noAccount',
  ACCOUNT_INACTIVE: 'campaignHistory.reason.accountInactive',
  NO_DEVICE: 'campaignHistory.reason.noDevice',
  EXCLUDED: 'campaignHistory.reason.excluded',
  REMOVED: 'campaignHistory.reason.removed',
  CANCELLED: 'campaignHistory.reason.cancelled',
} as const;
export type CampaignSkipReason = keyof typeof REASON_KEYS;
export const CAMPAIGN_SKIP_REASONS = codesOf(REASON_KEYS);
/** The sentence of a skip reason; null for none. */
export const campaignReasonKey = optionalKeyer(REASON_KEYS);

/** What a person did with a campaign. */
const EVENT_VIEWS = {
  DELIVERED: ['campaignHistory.event.delivered', 'default'],
  OPENED: ['campaignHistory.event.opened', 'info'],
  VIEWED: ['campaignHistory.event.seen', 'info'],
  CLICKED: ['campaignHistory.event.clicked', 'success'],
  DISMISSED: ['campaignHistory.event.dismissed', 'default'],
  REPLIED: ['campaignHistory.event.replied', 'success'],
  UNSUBSCRIBED: ['campaignHistory.event.unsubscribed', 'warning'],
} as const satisfies Views;
export type CampaignEventKind = keyof typeof EVENT_VIEWS;
export const CAMPAIGN_EVENT_KINDS = codesOf(EVENT_VIEWS);
const eventView = viewer(EVENT_VIEWS);

/** Opening an email, reading a WhatsApp message and seeing a popup are the same step, each in its own words. */
const OPEN_WORDS = {
  opened: {
    event: 'campaignHistory.event.opened',
    first: 'campaignHistory.fact.opened',
    count: 'campaignHistory.fact.opens',
    times: 'campaignHistory.openedTimes',
  },
  read: {
    event: 'campaignHistory.event.read',
    first: 'campaignHistory.fact.read',
    count: 'campaignHistory.fact.reads',
    times: 'campaignHistory.readTimes',
  },
  seen: {
    event: 'campaignHistory.event.seen',
    first: 'campaignHistory.fact.seen',
    count: 'campaignHistory.fact.views',
    times: 'campaignHistory.seenTimes',
  },
} as const;
const OPEN_WORD_OF = new Map<string, keyof typeof OPEN_WORDS>([
  ['WHATSAPP', 'read'],
  ['POPUP', 'seen'],
  ['STATUS', 'seen'],
]);

/** The words of "opened" on a channel: the event, the first time, how often, and "Opened 3 times" (by count). */
export const campaignOpenKeys = (channel: Code) => OPEN_WORDS[OPEN_WORD_OF.get(channel ?? '') ?? 'opened'];

/** What somebody did, in the words of the channel it was on. */
export const campaignEventView = (kind: Code, channel?: Code): CampaignCodeView => {
  const view = eventView(kind);
  return kind === 'OPENED' ? { ...view, labelKey: campaignOpenKeys(channel).event } : view;
};

/** Where an event was learned from; null for one this build has not heard of. */
const SOURCE_KEYS = {
  PIXEL: 'campaignHistory.source.pixel',
  IMAGE: 'campaignHistory.source.image',
  LINK: 'campaignHistory.source.link',
  APP: 'campaignHistory.source.app',
  AISENSY: 'campaignHistory.source.aisensy',
  MAIL_APP: 'campaignHistory.source.mailApp',
  PAGE: 'campaignHistory.source.page',
} as const;
export const CAMPAIGN_EVENT_SOURCES = codesOf(SOURCE_KEYS);
export const campaignEventSourceKey = optionalKeyer(SOURCE_KEYS);

/** A device an app campaign is shown on; WEB is the mobile website. */
const DEVICE_KEYS = {
  WEB: 'campaignHistory.device.web',
  ANDROID: 'campaignHistory.device.android',
  IOS: 'campaignHistory.device.ios',
} as const;
export type CampaignDevice = keyof typeof DEVICE_KEYS;
export const CAMPAIGN_DEVICES = codesOf(DEVICE_KEYS);
export const campaignDeviceKey = optionalKeyer(DEVICE_KEYS);

/** The kind of device a message was opened or clicked on. An unknown one says nothing. */
export const campaignDeviceTypeKey = optionalKeyer({
  MOBILE: 'campaignHistory.device.phone',
  TABLET: 'campaignHistory.device.tablet',
  DESKTOP: 'campaignHistory.device.computer',
});

/** Who a recipient is. */
const PERSON_KEYS = {
  USER: 'campaignHistory.person.user',
  SUBSCRIBER: 'campaignHistory.person.subscriber',
  CONTACT: 'campaignHistory.person.contact',
  VENUE_LEAD: 'campaignHistory.person.venueLead',
  HOST_LEAD: 'campaignHistory.person.hostLead',
  ECOMM_LEAD: 'campaignHistory.person.ecommLead',
  CREATOR_LEAD: 'campaignHistory.person.creatorLead',
  COMMUNITY_LEAD: 'campaignHistory.person.communityLead',
  WA_USER_LEAD: 'campaignHistory.person.waUserLead',
} as const;
export type CampaignPersonType = keyof typeof PERSON_KEYS;
export const CAMPAIGN_PERSON_TYPES = codesOf(PERSON_KEYS);
export const campaignPersonKey = keyer(PERSON_KEYS);

/** A kind of lead an audience can hold. */
export type CampaignLeadType = Exclude<CampaignPersonType, 'USER' | 'SUBSCRIBER' | 'CONTACT'>;

/** Who a campaign goes to. */
const AUDIENCE_KEYS = {
  LIST: 'campaignHistory.audience.list',
  ALL_USERS: 'campaignHistory.audience.allUsers',
  SUBSCRIBERS: 'campaignHistory.audience.subscribers',
  PEOPLE: 'campaignHistory.audience.people',
  NUMBERS: 'campaignHistory.audience.numbers',
  FOLLOWERS: 'campaignHistory.audience.followers',
} as const;
export type CampaignAudienceKind = keyof typeof AUDIENCE_KEYS;
export const CAMPAIGN_AUDIENCE_KINDS = codesOf(AUDIENCE_KEYS);
export const campaignAudienceKey = keyer(AUDIENCE_KEYS);
