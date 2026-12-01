import { gql } from '@apollo/client';
import type { AppChannel } from '../channels';
import { CAMPAIGN_FIELDS, type CampaignAudienceChoice, type CampaignAudienceInput, type CampaignDevice, type CampaignScheduleInput } from '../queries';
import type { CampaignSource } from '../wizard/CampaignWizardPage';

/** Notifications, popups and statuses: what each shows, and writing and trying one. */

export interface NotificationContent {
  title: string;
  body: string;
  image_url: string;
  link_url: string;
  /** In their notifications only, with no push. */
  silent: boolean;
}

export interface PopupContent {
  image_url: string;
  cta_label: string;
  cta_url: string;
  close_button_enabled: boolean;
}

export type StatusMediaType = 'IMAGE' | 'VIDEO';

export interface StatusContent {
  media_url: string;
  media_type: StatusMediaType;
  caption: string;
  link_url: string;
}

/** What every app campaign keeps, whatever it shows. */
export interface AppContent {
  devices: CampaignDevice[];
  audience: CampaignAudienceChoice;
}

/** A popup or a status is shown for a time: until a moment, or until somebody ends it. */
export interface ShownContent extends AppContent {
  ends_at: string | null;
  open_ended: boolean;
}

export interface NotificationApp extends AppContent {
  ignore_quiet: boolean;
  /** Devices that took the push, and that refused it. */
  push_delivered: number;
  push_failed: number;
  notification: NotificationContent | null;
}

export interface PopupApp extends ShownContent {
  popup: PopupContent | null;
}

export interface StatusApp extends ShownContent {
  status: StatusContent | null;
}

/** A campaign as its wizard opens it. */
export interface NotificationSource extends CampaignSource {
  app: NotificationApp | null;
}

export interface PopupSource extends CampaignSource {
  app: PopupApp | null;
}

export interface StatusSource extends CampaignSource {
  app: StatusApp | null;
}

/** What is written down of any of the three; only its own channel's content is sent. */
export interface AppCampaignInput {
  id?: string;
  channel: AppChannel;
  name: string;
  description: string;
  audience: CampaignAudienceInput;
  devices: CampaignDevice[];
  notification?: NotificationContent;
  popup?: PopupContent;
  status?: StatusContent;
  ends_at?: string | null;
  open_ended?: boolean;
  ignore_quiet: boolean;
  schedule: CampaignScheduleInput;
}

const SOURCE_FIELDS = gql`
  fragment AppCampaignSourceFields on CampaignDetail {
    campaign {
      id
      name
      description
      state
      scheduled_at
    }
    app {
      devices
      audience {
        kind
        list_id
        exclude_list_ids
        removed
        forced
      }
    }
  }
`;

// Each is read for its wizard and for its Content tab, and never cached: an edit opens on what is stored.

export const NOTIFICATION_CAMPAIGN = gql`
  query NotificationCampaign($id: ID!) {
    campaignDetail(channel: NOTIFICATION, id: $id) {
      ...AppCampaignSourceFields
      app {
        ignore_quiet
        push_delivered
        push_failed
        notification {
          title
          body
          image_url
          link_url
          silent
        }
      }
    }
  }
  ${SOURCE_FIELDS}
`;

export const POPUP_CAMPAIGN = gql`
  query PopupCampaign($id: ID!) {
    campaignDetail(channel: POPUP, id: $id) {
      ...AppCampaignSourceFields
      app {
        ends_at
        open_ended
        popup {
          image_url
          cta_label
          cta_url
          close_button_enabled
        }
      }
    }
  }
  ${SOURCE_FIELDS}
`;

export const STATUS_CAMPAIGN = gql`
  query StatusCampaign($id: ID!) {
    campaignDetail(channel: STATUS, id: $id) {
      ...AppCampaignSourceFields
      app {
        ends_at
        open_ended
        status {
          media_url
          media_type
          caption
          link_url
        }
      }
    }
  }
  ${SOURCE_FIELDS}
`;

export const SAVE_APP_CAMPAIGN = gql`
  mutation SaveAppCampaign($input: AppCampaignInput!) {
    saveAppCampaign(input: $input) {
      ...CampaignFields
    }
  }
  ${CAMPAIGN_FIELDS}
`;

/** To the caller's own account and devices only. */
export const SEND_APP_CAMPAIGN_TEST = gql`
  mutation SendAppCampaignTest($input: AppCampaignNotificationInput!) {
    sendAppCampaignTest(input: $input)
  }
`;
