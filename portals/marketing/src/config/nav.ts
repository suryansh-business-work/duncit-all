import type { AppNavItem } from '@duncit/shell';
import { APPROVALS_PATH, COMMENTS_PATH, DM_AUTOMATION_PATH, DM_PATH, FOLLOWERS_PATH, INTEGRATIONS_PATH, SOCIAL_ACCOUNTS_PATH, VIDEO_GENERATION_PATH, dmPath } from '../lib/routes';
import { CAMPAIGNS_PATH, CAMPAIGN_SETTINGS_PATH, CHANNEL_PATH, CONSENT_PATH, mayUseChannel, type SocialChannel } from '../pages/campaigns/channels';
import type { SocialCampaignDeleted } from '../pages/campaigns/social/queries';
import { APP_OCCASIONS_PATH } from '../pages/occasions-page/paths';
import { COMPETITORS_ANALYSIS_PATH, COMPETITORS_LIST_PATH, COMPETITORS_PATH, COMPETITORS_SETTINGS_PATH, COMPETITORS_SUGGESTIONS_PATH } from '../pages/competitors/paths';
import type { SocialChatNavChannel } from '../pages/direct-messages/queries';
import { WEBSITE_CAMPAIGNS_PATH, WEBSITE_OCCASIONS_PATH, mayWorkOnWebsites } from '../pages/website-experience/paths';
import { chatMenu, deletedMenu, type NavMenuHandlers } from './nav-menus';

/**
 * The sidebar, grouped by what a marketer is doing: answering people,
 * planning what goes out, reaching leads, running campaigns and their channels,
 * ads, the link tools, reading results, the accounts and keys it all runs on,
 * and the occasion looks at the bottom.
 *
 * Every label is the shared catalogue's key; the shell always renders
 * `labelKey`, so the key stands in for the required `label` rather than
 * pinning English here. Sections are added as their pages land — nothing is
 * listed that does not exist yet.
 */
const leaf = (key: string, to: string, icon: string): AppNavItem => ({ label: key, labelKey: key, to, icon });
const group = (key: string, icon: string, children: AppNavItem[]): AppNavItem => ({ label: key, labelKey: key, icon, children });

// The dashboard, then what is waiting on a person, then the record of every run.
const OVERVIEW = group('shell.nav.overview', 'dashboard', [
  leaf('shell.nav.dashboard', '/', 'dashboard'),
  leaf('shell.nav.myTasks', '/tasks', 'survey'),
  leaf('shell.nav.approvals', APPROVALS_PATH, 'rule'),
  leaf('shell.nav.activity', '/activity', 'timeline'),
]);

/** The networks whose API gives Duncit direct messages, in the order the sidebar lists them. */
const DM_LEAVES: readonly { platform: SocialChatNavChannel['platform']; item: AppNavItem }[] = [
  { platform: 'INSTAGRAM', item: leaf('shell.nav.dmInstagram', dmPath('INSTAGRAM'), 'forum') },
  { platform: 'FACEBOOK', item: leaf('shell.nav.dmFacebook', dmPath('FACEBOOK'), 'forum') },
  { platform: 'X', item: leaf('shell.nav.dmX', dmPath('X'), 'forum') },
];

/** Every network's messages, one chat page per network, then the comments on posts and who follows. */
const directMessages = (networks: readonly AppNavItem[]): AppNavItem =>
  group('shell.nav.directMessages', 'forum', [
    leaf('shell.nav.dmAll', DM_PATH, 'hub'),
    ...networks,
    leaf('shell.nav.dmComments', COMMENTS_PATH, 'forum'),
    leaf('shell.nav.dmFollowers', FOLLOWERS_PATH, 'personSearch'),
    leaf('shell.nav.dmAutomation', DM_AUTOMATION_PATH, 'ai'),
  ]);

const DIRECT_MESSAGES = directMessages(DM_LEAVES.map(({ item }) => item));

/** The chats this team can open: a network is listed only once an account on it is connected and may message. Its unread count has a menu. */
function openNetworks(channels: readonly SocialChatNavChannel[], handlers?: NavMenuHandlers): AppNavItem[] {
  return DM_LEAVES.flatMap(({ platform, item }) => {
    const channel = channels.find((one) => one.platform === platform);
    if (!channel?.enabled) return [];
    const badge = { count: channel.unread, label: 'marketing.chats.navUnread', labelKey: 'marketing.chats.navUnread' };
    return [{ ...item, badge, menu: chatMenu(platform, handlers) }];
  });
}

// The calendar of every post, then the pods promoted on it automatically.
const PUBLISHING = group('shell.nav.publishing', 'calendar', [
  leaf('shell.nav.calendar', '/publish/calendar', 'calendar'),
  leaf('shell.nav.podPromos', '/publish/pod-promos', 'campaign'),
]);

// What is made here before it is published: reels cut by chat from Drive footage,
// pod banners, the Media Library of logos, backgrounds, photos and stickers they use,
// and the Google Drive all of it is cut from.
const CREATE = group('shell.nav.create', 'movie', [
  leaf('shell.nav.reelStudio', '/studio/reels', 'movie'),
  leaf('shell.nav.videoGeneration', VIDEO_GENERATION_PATH, 'videoSparkle'),
  leaf('shell.nav.banners', '/studio/banners', 'image'),
  leaf('shell.nav.mediaLibrary', '/studio/media', 'upload'),
  leaf('shell.nav.googleDrive', '/studio/google-drive', 'backup'),
]);

// Reaching the leads: sequences of emails, WhatsApp messages and hand-sent DMs.
const OUTREACH = group('shell.nav.outreach', 'forum', [leaf('shell.nav.sequences', '/outreach/sequences', 'forum')]);

// What runs on its own: the agents that plan with Claude and act through code.
const AUTOMATION = group('shell.nav.automation', 'ai', [leaf('shell.nav.agents', '/automation/agents', 'ai')]);

const SOCIAL_LEAVES: readonly { channel: SocialChannel; item: AppNavItem }[] = [
  { channel: 'INSTAGRAM', item: leaf('shell.nav.instagram', CHANNEL_PATH.INSTAGRAM, 'instagram') },
  { channel: 'FACEBOOK', item: leaf('shell.nav.facebook', CHANNEL_PATH.FACEBOOK, 'facebook') },
  { channel: 'THREADS', item: leaf('shell.nav.threads', CHANNEL_PATH.THREADS, 'threads') },
  { channel: 'YOUTUBE', item: leaf('shell.nav.youtube', CHANNEL_PATH.YOUTUBE, 'youtube') },
  { channel: 'LINKEDIN', item: leaf('shell.nav.linkedin', CHANNEL_PATH.LINKEDIN, 'linkedin') },
  { channel: 'X', item: leaf('shell.nav.x', CHANNEL_PATH.X, 'x') },
];

/** The networks' campaigns, each with how many of its posts were taken down there and nobody has looked at, and a menu for them. */
const socialsCampaign = (deleted: readonly SocialCampaignDeleted[], handlers?: NavMenuHandlers): AppNavItem =>
  group(
    'shell.nav.socialsCampaign',
    'hub',
    SOCIAL_LEAVES.map(({ channel, item }) => {
      const gone = deleted.find((one) => one.channel === channel);
      if (!gone) return item;
      const badge = { count: gone.count, label: 'marketing.campaigns.social.deleted.nav', labelKey: 'marketing.campaigns.social.deleted.nav' };
      return { ...item, badge, menu: deletedMenu(channel, handlers) };
    }),
  );

const SOCIALS_CAMPAIGN = socialsCampaign([]);

/** Promotions on the Duncit websites: their own records, beside the campaigns that are sent. */
const WEBSITE_CAMPAIGNS = leaf('shell.nav.websiteCampaigns', WEBSITE_CAMPAIGNS_PATH, 'language');

// Everything that is sent or published, the audiences it goes to, and how it runs.
const CAMPAIGNS = group('shell.nav.campaigns', 'campaign', [
  leaf('shell.nav.dashboard', CAMPAIGNS_PATH, 'dashboard'),
  leaf('shell.nav.audiences', '/audience', 'personSearch'),
  leaf('shell.nav.marketingConsent', CONSENT_PATH, 'rule'),
  leaf('shell.nav.emailsCampaign', CHANNEL_PATH.EMAIL, 'email'),
  leaf('shell.nav.whatsappCampaign', CHANNEL_PATH.WHATSAPP, 'whatsapp'),
  group('shell.nav.appCampaign', 'installMobile', [
    leaf('shell.nav.notifications', CHANNEL_PATH.NOTIFICATION, 'notifications'),
    leaf('shell.nav.appPopups', CHANNEL_PATH.POPUP, 'image'),
    leaf('shell.nav.customStatus', CHANNEL_PATH.STATUS, 'newspaper'),
  ]),
  SOCIALS_CAMPAIGN,
  WEBSITE_CAMPAIGNS,
  leaf('shell.nav.campaignSettings', CAMPAIGN_SETTINGS_PATH, 'settings'),
]);

/** Campaigns for one person: an editor writes posts and website campaigns, and may not read the rest. */
function campaignsFor(roles: readonly string[], deleted: readonly SocialCampaignDeleted[], handlers?: NavMenuHandlers): AppNavItem {
  const socials = socialsCampaign(deleted, handlers);
  const website = mayWorkOnWebsites(roles) ? [WEBSITE_CAMPAIGNS] : [];
  const children = mayUseChannel(roles, 'EMAIL') ? CAMPAIGNS.children?.map((child) => (child === SOCIALS_CAMPAIGN ? socials : child)) : [socials, ...website];
  return { ...CAMPAIGNS, children };
}

// Who competes with each Duncit business, how both sides score, and what to do about it.
const COMPETITORS = group('shell.nav.competitors', 'insights', [
  leaf('shell.nav.dashboard', COMPETITORS_PATH, 'dashboard'),
  leaf('shell.nav.allCompetitors', COMPETITORS_LIST_PATH, 'personSearch'),
  leaf('shell.nav.competitorsVsDuncit', COMPETITORS_ANALYSIS_PATH, 'analytics'),
  leaf('shell.nav.competitorSuggestions', COMPETITORS_SUGGESTIONS_PATH, 'rule'),
  leaf('shell.nav.settings', COMPETITORS_SETTINGS_PATH, 'settings'),
]);

// Ads other people book, and what they cost.
const ADS = group('shell.nav.ads', 'campaign', [
  leaf('shell.nav.adsApproval', '/ads-approvals', 'campaign'),
  leaf('shell.nav.liveAds', '/live-ads', 'insights'),
  leaf('shell.nav.boostedPosts', '/boosts', 'campaign'),
  leaf('shell.nav.adsSettings', '/ads-settings', 'settings'),
]);

const TOOLS = group('shell.nav.tools', 'tools', [
  group('shell.nav.links', 'link', [
    leaf('shell.nav.shortLinks', '/short-links', 'link'),
    leaf('shell.nav.externalLinks', '/external-links', 'language'),
  ]),
]);

const ANALYTICS = group('shell.nav.analytics', 'analytics', [
  // Windowed reads of what marketing did: the headline, then each area.
  leaf('shell.nav.analyticsOverview', '/analytics/overview', 'analytics'),
  leaf('shell.nav.analyticsSocial', '/analytics/social', 'hub'),
  leaf('shell.nav.analyticsContent', '/analytics/content', 'movie'),
  leaf('shell.nav.analyticsFunnel', '/analytics/funnel', 'handshake'),
  leaf('shell.nav.analyticsAutomation', '/analytics/automation', 'ai'),
  // Members' phone-book syncs and the invites sent from them — counts only.
  leaf('shell.nav.memberContacts', '/analytics/contacts', 'contacts'),
]);

const INTEGRATIONS = leaf('shell.nav.integrations', INTEGRATIONS_PATH, 'tune');
const SETTINGS = group('shell.nav.settings', 'settings', [leaf('shell.nav.socialAccounts', SOCIAL_ACCOUNTS_PATH, 'hub'), INTEGRATIONS]);

// The festive looks: what every Duncit app wears, and what the websites do.
const OCCASIONS = group('shell.nav.occasions', 'celebration', [
  leaf('shell.nav.appOccasions', APP_OCCASIONS_PATH, 'installMobile'),
  leaf('shell.nav.websiteOccasions', WEBSITE_OCCASIONS_PATH, 'language'),
]);

/** The roles that reach Integrations and Approvals — keys, app credentials and decisions are a manager's. */
const MANAGER_ROLES = new Set(['SUPER_ADMIN', 'MARKETING_MANAGER']);

/** The full sidebar, as a marketing manager sees it. */
export const MARKETING_NAV: readonly AppNavItem[] = [
  OVERVIEW,
  DIRECT_MESSAGES,
  PUBLISHING,
  CREATE,
  OUTREACH,
  AUTOMATION,
  CAMPAIGNS,
  COMPETITORS,
  ADS,
  TOOLS,
  ANALYTICS,
  SETTINGS,
  OCCASIONS,
];

const without = (item: AppNavItem, path: string): AppNavItem => ({ ...item, children: item.children?.filter((child) => child.to !== path) });

/** One section as an editor sees it: their sends wait on a manager, and the keys are a manager's. */
function forEditor(item: AppNavItem): AppNavItem {
  if (item === OVERVIEW) return without(item, APPROVALS_PATH);
  return item === SETTINGS ? without(item, INTEGRATIONS_PATH) : item;
}

/**
 * The sidebar for one person: what their roles cannot act on is left out, not
 * greyed, and a network's chat is listed only while it can be opened
 * (`channels`, none until they are read). A network's campaigns say how many of
 * their posts were taken down there (`deleted`). Each count has a three-dot
 * menu: its list filtered to it, and what `handlers` do about it.
 */
export function buildNav(roles: readonly string[], channels: readonly SocialChatNavChannel[] = [], deleted: readonly SocialCampaignDeleted[] = [], handlers?: NavMenuHandlers): AppNavItem[] {
  const manager = roles.some((role) => MANAGER_ROLES.has(role));
  const chats = directMessages(openNetworks(channels, handlers));
  return MARKETING_NAV.map((item) => {
    if (item === DIRECT_MESSAGES) return chats;
    if (item === CAMPAIGNS) return campaignsFor(roles, deleted, handlers);
    return manager ? item : forEditor(item);
  });
}
