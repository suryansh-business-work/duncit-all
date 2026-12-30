import { Schema, model } from 'mongoose';
import { CAMPAIGN_DEVICES, type CampaignDevice } from './campaign.types';

/** How campaigns run, as the Campaign Settings page saves it. One document. */
export interface CampaignSettings {
  /** Hold marketing messages between these two times, in the admin's time zone. */
  quiet_enabled: boolean;
  quiet_from: string;
  quiet_to: string;
  /** How long after a click a booking, payment or sign-up still counts as the campaign's. */
  attribution_days: number;
  /** Send email and WhatsApp campaigns only to those who said yes. */
  require_consent: boolean;
  /** Tag links to Duncit pages with utm_source, utm_medium and utm_campaign. */
  utm_enabled: boolean;
  email_per_minute: number;
  /** At most this many campaign emails per address in email_cap_days; 0 is no limit. */
  email_cap_count: number;
  email_cap_days: number;
  email_reply_to: string;
  /** Where a test email goes when no address is typed. */
  email_test_to: string[];
  whatsapp_per_minute: number;
  /** Refuse to start a send the AiSensy wallet cannot pay for. */
  whatsapp_block_low_wallet: boolean;
  /** Warn when the wallet is at or below this. 0 is no warning. */
  whatsapp_low_wallet: number;
  app_per_minute: number;
  app_devices: CampaignDevice[];
  /** How long a popup or a status is shown unless the campaign says otherwise. */
  popup_days: number;
  social_sync_hours: number;
  /** How long after publishing a post's figures keep being read. */
  social_insight_days: number;
}

export const SETTINGS_DEFAULTS: Readonly<CampaignSettings> = {
  quiet_enabled: false,
  quiet_from: '21:00',
  quiet_to: '09:00',
  attribution_days: 7,
  require_consent: false,
  utm_enabled: true,
  email_per_minute: 120,
  email_cap_count: 0,
  email_cap_days: 7,
  email_reply_to: '',
  email_test_to: [],
  whatsapp_per_minute: 60,
  whatsapp_block_low_wallet: true,
  whatsapp_low_wallet: 500,
  app_per_minute: 3000,
  app_devices: [...CAMPAIGN_DEVICES],
  popup_days: 7,
  social_sync_hours: 6,
  social_insight_days: 60,
};

export type CampaignSettingsDoc = CampaignSettings & { singleton_key: string; updated_at?: Date };

const D = SETTINGS_DEFAULTS;
const schema = new Schema<CampaignSettingsDoc>(
  {
    singleton_key: { type: String, unique: true, default: 'campaigns' },
    quiet_enabled: { type: Boolean, default: D.quiet_enabled },
    quiet_from: { type: String, default: D.quiet_from },
    quiet_to: { type: String, default: D.quiet_to },
    attribution_days: { type: Number, default: D.attribution_days },
    require_consent: { type: Boolean, default: D.require_consent },
    utm_enabled: { type: Boolean, default: D.utm_enabled },
    email_per_minute: { type: Number, default: D.email_per_minute },
    email_cap_count: { type: Number, default: D.email_cap_count },
    email_cap_days: { type: Number, default: D.email_cap_days },
    email_reply_to: { type: String, default: D.email_reply_to, trim: true },
    email_test_to: { type: [String], default: D.email_test_to },
    whatsapp_per_minute: { type: Number, default: D.whatsapp_per_minute },
    whatsapp_block_low_wallet: { type: Boolean, default: D.whatsapp_block_low_wallet },
    whatsapp_low_wallet: { type: Number, default: D.whatsapp_low_wallet },
    app_per_minute: { type: Number, default: D.app_per_minute },
    app_devices: { type: [String], enum: CAMPAIGN_DEVICES, default: D.app_devices },
    popup_days: { type: Number, default: D.popup_days },
    social_sync_hours: { type: Number, default: D.social_sync_hours },
    social_insight_days: { type: Number, default: D.social_insight_days },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'campaign_settings' }
);

export const CampaignSettingsModel = model<CampaignSettingsDoc>('CampaignSettings', schema);
