import { lazy, type ComponentType } from 'react';
import type { CampaignChannel, SocialChannel } from './channels';
import type { CampaignDetail } from './queries';

/** What a channel's Content tab is given: the campaign it belongs to, and what the page has already read. */
export interface ContentPanelProps {
  campaignId: string;
  detail: CampaignDetail;
}

/**
 * The screens a channel has of its own. Everything else — its list, one
 * campaign's page, its figures, its people — is shared. A channel is added
 * here and nowhere else: naming a Wizard turns on "New campaign", Edit and
 * Duplicate for it and mounts its /new and /:id/edit addresses.
 */
export interface ChannelScreens {
  /** Writes a campaign. Reads `:id` (edit) and `?from=` (duplicate) off the address itself. */
  Wizard?: ComponentType;
  /** What was sent, on the Content tab. A channel without one has no Content tab. */
  Content?: ComponentType<ContentPanelProps>;
  /** What the channel adds at the top of the Overview tab. */
  Overview?: ComponentType<ContentPanelProps>;
  /** What this console has from before campaigns, on an "Earlier" tab of the channel's list. */
  Earlier?: ComponentType;
  /** What has to be put right before the channel works as it should, at the top of its list. */
  Notice?: ComponentType<NoticeProps>;
}

export interface NoticeProps {
  channel: CampaignChannel;
}

/** The six networks are one wizard, one page and one set of figures, but for which of them it is. */
const socialScreens = (channel: SocialChannel): ChannelScreens => ({
  Wizard: lazy(async () => ({ default: (await import('./social/SocialWizardPage')).socialWizard(channel) })),
  Content: lazy(() => import('./social/SocialContentPanel')),
  Overview: lazy(() => import('./social/SocialOverview')),
  Notice: lazy(() => import('./social/SocialNotice')),
});

// Each is fetched when it is opened: an editor is larger than the rest of this area.
export const CHANNEL_SCREENS: Readonly<Record<CampaignChannel, ChannelScreens>> = {
  EMAIL: {
    Wizard: lazy(() => import('./email/EmailWizardPage')),
    Content: lazy(() => import('./email/EmailContentPanel')),
  },
  WHATSAPP: {
    Wizard: lazy(() => import('./whatsapp/WhatsappWizardPage')),
    Content: lazy(() => import('./whatsapp/WhatsappContentPanel')),
    Overview: lazy(() => import('./whatsapp/WhatsappOverview')),
  },
  NOTIFICATION: {
    Wizard: lazy(() => import('./app/notification/NotificationWizardPage')),
    Content: lazy(() => import('./app/notification/NotificationContentPanel')),
    Overview: lazy(() => import('./app/overview/NotificationOverview')),
    Earlier: lazy(() => import('../notifications-page/NotificationsPage')),
  },
  POPUP: {
    Wizard: lazy(() => import('./app/popup/PopupWizardPage')),
    Content: lazy(() => import('./app/popup/PopupContentPanel')),
    Overview: lazy(() => import('./app/overview/ShownOverview')),
    Earlier: lazy(() => import('../app-popups-page/AppPopupsPage')),
  },
  STATUS: {
    Wizard: lazy(() => import('./app/status/StatusWizardPage')),
    Content: lazy(() => import('./app/status/StatusContentPanel')),
    Overview: lazy(() => import('./app/overview/ShownOverview')),
    Earlier: lazy(() => import('../status-page/StatusPage')),
  },
  INSTAGRAM: socialScreens('INSTAGRAM'),
  FACEBOOK: socialScreens('FACEBOOK'),
  THREADS: socialScreens('THREADS'),
  YOUTUBE: socialScreens('YOUTUBE'),
  LINKEDIN: socialScreens('LINKEDIN'),
  X: socialScreens('X'),
};

export const screensOf = (channel: CampaignChannel): ChannelScreens => CHANNEL_SCREENS[channel];

export const hasWizard = (channel: CampaignChannel): boolean => Boolean(screensOf(channel).Wizard);
