import { AUDIENCE_LEAD_TYPES } from '../crmAudience/crmAudience.types';

/** Every way a campaign goes out. Each keeps its own document; this module reads and acts on all of them. */
export const APP_CHANNELS = ['NOTIFICATION', 'POPUP', 'STATUS'] as const;
export type AppChannel = (typeof APP_CHANNELS)[number];
export const SOCIAL_CHANNELS = ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'] as const;
export type SocialChannel = (typeof SOCIAL_CHANNELS)[number];
export const CAMPAIGN_CHANNELS = ['EMAIL', 'WHATSAPP', ...APP_CHANNELS, ...SOCIAL_CHANNELS] as const;
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number];

export const isAppChannel = (channel: string): channel is AppChannel => APP_CHANNELS.some((one) => one === channel);
export const isSocialChannel = (channel: string): channel is SocialChannel => SOCIAL_CHANNELS.some((one) => one === channel);

/**
 * Where a campaign is.
 *  - DRAFT      saved, not launched
 *  - SCHEDULED  waiting for its time
 *  - SENDING    going out (a post: being published)
 *  - PAUSED     stopped part-way; whoever is left can still be reached
 *  - SENT       done
 *  - PARTIAL    a post that went out on some accounts only
 *  - FAILED     reached nobody
 *  - CANCELLED  called off
 *  - LIVE/ENDED a popup or a status that is being shown, or no longer is
 */
export const CAMPAIGN_STATES = ['DRAFT', 'SCHEDULED', 'SENDING', 'PAUSED', 'SENT', 'PARTIAL', 'FAILED', 'CANCELLED', 'LIVE', 'ENDED'] as const;
export type CampaignState = (typeof CAMPAIGN_STATES)[number];

/** Who a recipient is: an account, a newsletter address, a typed number, or a lead. */
export const CAMPAIGN_PERSON_TYPES = ['USER', 'SUBSCRIBER', 'CONTACT', ...AUDIENCE_LEAD_TYPES] as const;
export type CampaignPersonType = (typeof CAMPAIGN_PERSON_TYPES)[number];

/** SENDING is a claim, written before the send, so nobody is ever written to twice. */
export const RECIPIENT_STATUSES = ['PENDING', 'SENDING', 'SENT', 'SKIPPED', 'FAILED'] as const;
export type RecipientStatus = (typeof RECIPIENT_STATUSES)[number];

/** Why a person in the audience is left out. */
export const SKIP_REASONS = [
  'NO_EMAIL',
  'INVALID_EMAIL',
  'NO_NUMBER',
  'INVALID_NUMBER',
  'NOT_ON_WHATSAPP',
  'NO_NAME',
  'MISSING_VARIABLE',
  'DUPLICATE',
  'OPTED_OUT',
  'DO_NOT_CAMPAIGN',
  'WEEKLY_CAP',
  'RECENTLY_MESSAGED',
  'EARLIER_RUN',
  'NO_ACCOUNT',
  'ACCOUNT_INACTIVE',
  'NO_DEVICE',
  'EXCLUDED',
  'CANCELLED',
] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];

/** What a person did with a campaign after it reached them. */
export const CAMPAIGN_EVENT_KINDS = ['DELIVERED', 'OPENED', 'VIEWED', 'CLICKED', 'DISMISSED', 'REPLIED', 'UNSUBSCRIBED'] as const;
export type CampaignEventKind = (typeof CAMPAIGN_EVENT_KINDS)[number];

/** Who a campaign goes to: a saved list, or one of the ready-made audiences. */
export const CAMPAIGN_AUDIENCE_KINDS = ['LIST', 'ALL_USERS', 'SUBSCRIBERS', 'PEOPLE', 'NUMBERS', 'FOLLOWERS'] as const;
export type CampaignAudienceKind = (typeof CAMPAIGN_AUDIENCE_KINDS)[number];

/** The devices an app campaign is shown on; WEB is mWeb. */
export const CAMPAIGN_DEVICES = ['WEB', 'ANDROID', 'IOS'] as const;
export type CampaignDevice = (typeof CAMPAIGN_DEVICES)[number];

/** A campaign sent by the engine in this module; documents without it were sent by what came before. */
export const CAMPAIGN_ENGINE = 2;

export const MINUTE_MS = 60_000;
export const DAY_MS = 24 * 60 * MINUTE_MS;
