import type { Translator } from '@duncit/app-settings';
import {
  campaignAudienceKey,
  campaignChannelKey,
  campaignDeviceKey,
  campaignPersonKey,
  campaignReasonKey,
  campaignRecipientStatusView,
  campaignStateView,
  type CampaignAudienceKind,
  type CampaignChannel,
  type CampaignDevice,
  type CampaignPersonType,
  type CampaignRecipientStatus,
  type CampaignSkipReason,
  type CampaignState,
} from '@duncit/utils';
import { isShownChannel } from './channels';
import type { AudienceListKind, CampaignAction, CampaignRecipientFilter } from './queries';

export type T = Translator['t'];

// What the server's codes are called is shared with a person's campaign history;
// what this console adds is below. Every key is written out: the translation gate
// greps for the literal, and a composed one reads as shipped but never rendered.

export const channelLabel = (t: T, channel: CampaignChannel): string => t(campaignChannelKey(channel));
export const stateLabel = (t: T, state: CampaignState): string => t(campaignStateView(state).labelKey);
export const audienceKindLabel = (t: T, kind: CampaignAudienceKind): string => t(campaignAudienceKey(kind));
export const statusLabel = (t: T, status: CampaignRecipientStatus): string => t(campaignRecipientStatusView(status).labelKey);
export const personLabel = (t: T, type: CampaignPersonType): string => t(campaignPersonKey(type));

/** A code the server added since this build shows as it came. */
const orCode = (t: T, key: string | null, code: string): string => (key ? t(key) : code);
export const skipReasonLabel = (t: T, reason: CampaignSkipReason): string => orCode(t, campaignReasonKey(reason), reason);
export const deviceLabel = (t: T, device: CampaignDevice): string => orCode(t, campaignDeviceKey(device), device);

/** What a channel's campaigns page is called. */
export const channelTitle = (t: T, channel: CampaignChannel): string =>
  ({
    EMAIL: t('shell.nav.emailsCampaign'),
    WHATSAPP: t('shell.nav.whatsappCampaign'),
    NOTIFICATION: t('marketing.campaigns.title.notification'),
    POPUP: t('marketing.campaigns.title.popup'),
    STATUS: t('marketing.campaigns.title.status'),
    INSTAGRAM: t('marketing.campaigns.title.instagram'),
    FACEBOOK: t('marketing.campaigns.title.facebook'),
    THREADS: t('marketing.campaigns.title.threads'),
    YOUTUBE: t('marketing.campaigns.title.youtube'),
    LINKEDIN: t('marketing.campaigns.title.linkedin'),
    X: t('marketing.campaigns.title.x'),
  })[channel];

/** What a channel's campaigns are for, in a line. */
export const channelSummary = (t: T, channel: CampaignChannel): string => {
  const social = t('marketing.campaigns.summary.social', { vars: { network: channelLabel(t, channel) } });
  return {
    EMAIL: t('marketing.campaigns.summary.email'),
    WHATSAPP: t('marketing.campaigns.summary.whatsapp'),
    NOTIFICATION: t('marketing.campaigns.summary.notification'),
    POPUP: t('marketing.campaigns.summary.popup'),
    STATUS: t('marketing.campaigns.summary.status'),
    INSTAGRAM: social,
    FACEBOOK: social,
    THREADS: social,
    YOUTUBE: social,
    LINKEDIN: social,
    X: social,
  }[channel];
};

/** A list of Duncit accounts, or of CRM leads. */
export const listKindLabel = (t: T, kind: AudienceListKind): string =>
  kind === 'CRM' ? t('marketing.audiences.crmTitle') : t('marketing.audiences.inAppTitle');

/** What an action is called. Starting what is shown has a name of its own. */
export const actionLabel = (t: T, action: CampaignAction, channel?: CampaignChannel): string =>
  ({
    EDIT: t('marketing.campaigns.action.edit'),
    LAUNCH: isShownChannel(channel) ? t('marketing.campaigns.app.show.now') : t('marketing.campaigns.action.launch'),
    PAUSE: t('marketing.campaigns.action.pause'),
    RESUME: t('marketing.campaigns.action.resume'),
    CANCEL: t('marketing.campaigns.action.cancel'),
    RETRY: t('marketing.campaigns.action.retry'),
    END: t('marketing.campaigns.action.end'),
    DELETE: t('marketing.campaigns.action.delete'),
    DUPLICATE: t('marketing.campaigns.action.duplicate'),
  })[action];

export const recipientFilterLabel = (t: T, which: CampaignRecipientFilter): string =>
  ({
    ALL: t('marketing.campaigns.which.all'),
    PENDING: t('marketing.campaigns.which.pending'),
    SENT: t('marketing.campaigns.which.sent'),
    DELIVERED: t('marketing.campaigns.which.delivered'),
    OPENED: t('marketing.campaigns.which.opened'),
    NOT_OPENED: t('marketing.campaigns.which.notOpened'),
    CLICKED: t('marketing.campaigns.which.clicked'),
    NOT_CLICKED: t('marketing.campaigns.which.notClicked'),
    REPLIED: t('marketing.campaigns.which.replied'),
    UNSUBSCRIBED: t('marketing.campaigns.which.unsubscribed'),
    DISMISSED: t('marketing.campaigns.which.dismissed'),
    CONVERTED: t('marketing.campaigns.which.converted'),
    SKIPPED: t('marketing.campaigns.which.skipped'),
    FAILED: t('marketing.campaigns.which.failed'),
  })[which];

const LINK_KINDS = (t: T): Readonly<Record<string, string>> => ({
  LINK: t('marketing.campaigns.linkKind.link'),
  CTA: t('marketing.campaigns.linkKind.cta'),
  UNSUBSCRIBE: t('marketing.campaigns.linkKind.unsubscribe'),
  BUTTON: t('marketing.campaigns.linkKind.button'),
  TEXT: t('marketing.campaigns.linkKind.text'),
});

/** What kind of link it is; a kind this console does not know yet stays as it is. */
export const linkKindLabel = (t: T, kind: string): string => LINK_KINDS(t)[kind] ?? kind;
