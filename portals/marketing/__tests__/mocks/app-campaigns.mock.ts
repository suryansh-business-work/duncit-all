import { UPLOAD_SETTINGS } from '@duncit/media-picker';
import {
  NOTIFICATION_CAMPAIGN,
  POPUP_CAMPAIGN,
  SAVE_APP_CAMPAIGN,
  SEND_APP_CAMPAIGN_TEST,
  STATUS_CAMPAIGN,
  type AppContent,
  type NotificationApp,
  type NotificationContent,
  type NotificationSource,
  type PopupApp,
  type PopupContent,
  type PopupSource,
  type StatusApp,
  type StatusContent,
  type StatusSource,
} from '../../src/pages/campaigns/app/queries';
import type { CampaignRow } from '../../src/pages/campaigns/queries';
import { answer, campaignActionMock, makeCampaign, typed, type CampaignMockOptions } from './campaigns.mock';

/** Notifications, popups and statuses, as their own pages read and write them. */

export const PICTURE = 'https://ik.imagekit.io/duncit/diwali.jpg';
export const VIDEO = 'https://ik.imagekit.io/duncit/diwali.mp4';

/* ── What the pages read ────────────────────────────────────────── */

export const makeNotification = (over: Partial<NotificationContent> = {}): NotificationContent => ({
  title: 'Pods this weekend',
  body: 'See what is on near you',
  image_url: PICTURE,
  link_url: '/pod-ideas',
  silent: false,
  ...over,
});

export const makePopup = (over: Partial<PopupContent> = {}): PopupContent => ({
  image_url: PICTURE,
  cta_label: 'See pods',
  cta_url: '/pod-ideas',
  close_button_enabled: true,
  ...over,
});

export const makeStatus = (over: Partial<StatusContent> = {}): StatusContent => ({
  media_url: VIDEO,
  media_type: 'VIDEO',
  caption: 'Happy Diwali',
  link_url: '/pod-ideas',
  ...over,
});

type Campaign = NotificationSource['campaign'];

const campaignOf = (name: string, over: Partial<Campaign>): Campaign => ({ id: 'c1', name, description: 'For members', state: 'DRAFT', scheduled_at: null, ...over });

const CONTENT: AppContent = { devices: ['ANDROID', 'IOS'], audience: { kind: 'LIST', list_id: 'l1', exclude_list_ids: ['l2'], removed: [], forced: [] } };

export const makeNotificationSource = (campaign: Partial<Campaign> = {}, app: Partial<NotificationApp> | null = {}): NotificationSource => ({
  campaign: campaignOf('Weekend pods', campaign),
  app: app && { ...CONTENT, ignore_quiet: true, push_delivered: 700, push_failed: 12, notification: makeNotification(), ...app },
});

export const makePopupSource = (campaign: Partial<Campaign> = {}, app: Partial<PopupApp> | null = {}): PopupSource => ({
  campaign: campaignOf('Diwali popup', campaign),
  app: app && { ...CONTENT, ends_at: null, open_ended: false, popup: makePopup(), ...app },
});

export const makeStatusSource = (campaign: Partial<Campaign> = {}, app: Partial<StatusApp> | null = {}): StatusSource => ({
  campaign: campaignOf('Diwali status', campaign),
  app: app && { ...CONTENT, ends_at: null, open_ended: false, status: makeStatus(), ...app },
});

/* ── As the server sends them ───────────────────────────────────── */

const typedApp = <A extends AppContent>(app: A | null) => app && { ...typed('AppCampaignContent', app), audience: typed('CampaignAudienceChoice', app.audience) };

const detail = (campaign: Campaign, app: object | null) => ({ campaignDetail: { __typename: 'CampaignDetail', campaign: typed('Campaign', campaign), app } });

export const notificationCampaignMock = ({ campaign, app }: NotificationSource = makeNotificationSource(), options?: CampaignMockOptions) =>
  answer(NOTIFICATION_CAMPAIGN, detail(campaign, app && { ...typedApp(app), notification: app.notification && typed('AppCampaignNotification', app.notification) }), options);

export const popupCampaignMock = ({ campaign, app }: PopupSource = makePopupSource(), options?: CampaignMockOptions) =>
  answer(POPUP_CAMPAIGN, detail(campaign, app && { ...typedApp(app), popup: app.popup && typed('AppCampaignPopup', app.popup) }), options);

export const statusCampaignMock = ({ campaign, app }: StatusSource = makeStatusSource(), options?: CampaignMockOptions) =>
  answer(STATUS_CAMPAIGN, detail(campaign, app && { ...typedApp(app), status: app.status && typed('AppCampaignStatus', app.status) }), options);

/* ── Answers ────────────────────────────────────────────────────── */

export const saveAppCampaignMock = (campaign: CampaignRow = makeCampaign({ id: 'c7', state: 'DRAFT' }), options?: CampaignMockOptions) =>
  campaignActionMock(SAVE_APP_CAMPAIGN, 'saveAppCampaign', campaign, options);

export const sendAppTestMock = (sent = true, options?: CampaignMockOptions) => answer(SEND_APP_CAMPAIGN_TEST, { sendAppCampaignTest: sent }, options);

/** How big a file may be, as Upload Settings say. */
export const uploadSettingsMock = (max_image_mb = 8, max_video_mb = 45) =>
  answer(UPLOAD_SETTINGS, {
    uploadSettings: typed('UploadSettings', {
      id: 'PORTALS',
      surface: 'PORTALS',
      max_image_mb,
      max_video_mb,
      allowed_image_formats: [],
      allowed_video_formats: [],
      image_compression_enabled: false,
      image_quality: 80,
      image_max_dimension: 0,
      video_compression_enabled: false,
      video_crf: 23,
      video_max_height: 0,
      ai_image_monitoring_enabled: false,
      default_crop_key: '',
      crop_presets: [],
    }),
  });
