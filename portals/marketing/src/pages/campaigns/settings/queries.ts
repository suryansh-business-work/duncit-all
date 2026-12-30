import { gql } from '@apollo/client';
import type { CampaignDevice } from '../queries';

/** How campaigns run. One set for the whole console. */
export interface CampaignSettings {
  quiet_enabled: boolean;
  quiet_from: string;
  quiet_to: string;
  attribution_days: number;
  utm_enabled: boolean;
  require_consent: boolean;
  email_per_minute: number;
  email_cap_count: number;
  email_cap_days: number;
  email_reply_to: string;
  email_test_to: string[];
  whatsapp_per_minute: number;
  whatsapp_block_low_wallet: boolean;
  whatsapp_low_wallet: number;
  app_per_minute: number;
  app_devices: CampaignDevice[];
  popup_days: number;
  social_sync_hours: number;
  social_insight_days: number;
}

const SETTINGS_FIELDS = gql`
  fragment CampaignSettingsFields on CampaignSettings {
    quiet_enabled
    quiet_from
    quiet_to
    attribution_days
    utm_enabled
    require_consent
    email_per_minute
    email_cap_count
    email_cap_days
    email_reply_to
    email_test_to
    whatsapp_per_minute
    whatsapp_block_low_wallet
    whatsapp_low_wallet
    app_per_minute
    app_devices
    popup_days
    social_sync_hours
    social_insight_days
  }
`;

export const CAMPAIGN_SETTINGS = gql`
  query CampaignSettings {
    campaignSettings {
      ...CampaignSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_CAMPAIGN_SETTINGS = gql`
  mutation UpdateCampaignSettings($input: CampaignSettingsInput!) {
    updateCampaignSettings(input: $input) {
      ...CampaignSettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;
