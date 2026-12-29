import type { CampaignChannel } from '@duncit/utils';

export type { CampaignChannel } from '@duncit/utils';

/** Every way a campaign goes out, where each lives in this console, and who works with it. */
export const APP_CHANNELS = ['NOTIFICATION', 'POPUP', 'STATUS'] as const satisfies readonly CampaignChannel[];
export const SOCIAL_CHANNELS = ['INSTAGRAM', 'FACEBOOK', 'THREADS', 'YOUTUBE', 'LINKEDIN', 'X'] as const satisfies readonly CampaignChannel[];

export type AppChannel = (typeof APP_CHANNELS)[number];
export type SocialChannel = (typeof SOCIAL_CHANNELS)[number];

const APP: ReadonlySet<string> = new Set(APP_CHANNELS);
const SOCIAL: ReadonlySet<string> = new Set(SOCIAL_CHANNELS);

export const isAppChannel = (channel: CampaignChannel): channel is AppChannel => APP.has(channel);
export const isSocialChannel = (channel: CampaignChannel): channel is SocialChannel => SOCIAL.has(channel);

/** Shown for a time, where the others are sent. */
export const isShownChannel = (channel: CampaignChannel | undefined): boolean => channel === 'POPUP' || channel === 'STATUS';

export const CAMPAIGNS_PATH = '/campaigns';
export const CAMPAIGN_SETTINGS_PATH = '/campaigns/settings';
export const CONSENT_PATH = '/campaigns/consent';

/** Each channel's list of campaigns. One campaign, and the wizard, are below it. */
export const CHANNEL_PATH: Readonly<Record<CampaignChannel, string>> = {
  EMAIL: '/campaigns/email',
  WHATSAPP: '/campaigns/whatsapp',
  NOTIFICATION: '/campaigns/app/notifications',
  POPUP: '/campaigns/app/popups',
  STATUS: '/campaigns/app/status',
  INSTAGRAM: '/campaigns/social/instagram',
  FACEBOOK: '/campaigns/social/facebook',
  THREADS: '/campaigns/social/threads',
  YOUTUBE: '/campaigns/social/youtube',
  LINKEDIN: '/campaigns/social/linkedin',
  X: '/campaigns/social/x',
};

export const campaignPath = (channel: CampaignChannel, id: string): string => `${CHANNEL_PATH[channel]}/${id}`;
export const editCampaignPath = (channel: CampaignChannel, id: string): string => `${CHANNEL_PATH[channel]}/${id}/edit`;

/** On a social channel's campaign list, keeps only the campaigns with a post deleted on the network that nobody has marked as seen. */
export const ONLY_DELETED_PARAM = 'deleted';

/** The wizard, blank or filled from another campaign. */
export function newCampaignPath(channel: CampaignChannel, copyOf?: string): string {
  const path = `${CHANNEL_PATH[channel]}/new`;
  return copyOf ? `${path}?from=${encodeURIComponent(copyOf)}` : path;
}

/** What a channel is drawn in: one colour for messages to an address, one for the app, one for the networks. */
export type ChannelColor = 'primary' | 'success' | 'info' | 'secondary';

export function channelColor(channel: CampaignChannel): ChannelColor {
  if (isAppChannel(channel)) return 'info';
  if (isSocialChannel(channel)) return 'secondary';
  return channel === 'WHATSAPP' ? 'success' : 'primary';
}

type Roles = readonly string[] | null | undefined;

const CAMPAIGN_ROLES: readonly string[] = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];
const MANAGER_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER']);

/** The seats the server lets work with a channel. It decides; this only shapes the pages. */
function rolesFor(channel: CampaignChannel): readonly string[] {
  if (channel === 'WHATSAPP') return [...CAMPAIGN_ROLES, 'COMMUNICATIONS_MANAGER'];
  return isSocialChannel(channel) ? [...CAMPAIGN_ROLES, 'MARKETING_EDITOR'] : CAMPAIGN_ROLES;
}

export const mayUseChannel = (roles: Roles, channel: CampaignChannel): boolean => rolesFor(channel).some((role) => (roles ?? []).includes(role));

/** Who sends posts out without anybody else's yes; an editor's wait for one. */
export const mayPublishPosts = (roles: Roles): boolean => CAMPAIGN_ROLES.some((role) => (roles ?? []).includes(role));

const isManager = (roles: Roles): boolean => (roles ?? []).some((role) => MANAGER_ROLES.has(role));

/** Who changes how campaigns run. */
export const mayEditCampaignSettings = isManager;

/** Who says yes to an editor's posts. */
export const mayApprovePosts = isManager;
