import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  ClubWaDestination as WhatsappDestination,
  ClubWaSettingsInput as WhatsappSettingsInput,
  ClubWaSettingsSource as WhatsappSettings,
  ClubWaTrigger as ClubWhatsappTrigger,
} from '@duncit/forms/schemas';
type ByClub = { clubId: string };

/** The answers this panel reads, as the server schema (clubWa.schema.ts) gives them. The settings shapes live with their form rules in @duncit/forms/schemas. */
export type { ClubWhatsappTrigger, WhatsappDestination, WhatsappSettings, WhatsappSettingsInput };

export interface GroupChoice {
  account_key: string;
  account_phone: string;
  group_jid: string;
  name: string;
  community_name: string;
  members_count: number;
  can_post: boolean;
}

export interface WhatsappPreview {
  pod_id: string | null;
  announcement: string | null;
  banner_url: string;
  welcome: string;
}

export interface AutomationStatus {
  global_paused: boolean;
  pending: number;
  suppressed: number;
  failed: { id: string; trigger: ClubWhatsappTrigger; reason: string; created_at: string }[];
  destinations: { destination_id: string; group_name: string; account_problem: string | null; last_sent_at: string | null; next_eligible_at: string | null; last_error: string }[];
}

export interface CommunicationRow {
  id: string;
  destination_name: string;
  text: string;
  source: string;
  trigger: string;
  initiated_by_name: string;
  status: string;
  error: string;
  event_count: number;
  created_at: string;
}

/** A club's WhatsApp automation: its settings, the groups it may map to, a live preview, its status and its log. */

const SETTINGS_FIELDS = gql`
  fragment ClubWhatsappSettingsFields on ClubWhatsappSettings {
    club_id
    enabled
    paused
    group_provider
    individual_provider
    destinations {
      id
      account_key
      account_phone
      group_jid
      community_jid
      group_name
      primary
      enabled
      batch_minutes
      min_interval_minutes
    }
    triggers {
      trigger
      enabled
    }
    announcement_template
    welcome_template
    follower_update_mode
    follower_update_every
    last_follower_message_at
    updated_at
  }
`;

export const CLUB_WHATSAPP_SETTINGS: TypedDocumentNode<{ clubWhatsappSettings: WhatsappSettings }, ByClub> = gql`
  ${SETTINGS_FIELDS}
  query ClubWhatsappSettings($clubId: ID!) {
    clubWhatsappSettings(club_id: $clubId) {
      ...ClubWhatsappSettingsFields
    }
  }
`;

export const SAVE_CLUB_WHATSAPP_SETTINGS: TypedDocumentNode<{ saveClubWhatsappSettings: WhatsappSettings }, ByClub & { input: WhatsappSettingsInput }> = gql`
  ${SETTINGS_FIELDS}
  mutation SaveClubWhatsappSettings($clubId: ID!, $input: ClubWhatsappSettingsInput!) {
    saveClubWhatsappSettings(club_id: $clubId, input: $input) {
      ...ClubWhatsappSettingsFields
    }
  }
`;

export const CLUB_WHATSAPP_GROUP_CHOICES: TypedDocumentNode<{ clubWhatsappGroupChoices: GroupChoice[] }, ByClub> = gql`
  query ClubWhatsappGroupChoices($clubId: ID!) {
    clubWhatsappGroupChoices(club_id: $clubId) {
      account_key
      account_phone
      group_jid
      name
      community_name
      members_count
      can_post
    }
  }
`;

export const CLUB_WHATSAPP_PREVIEW: TypedDocumentNode<{ clubWhatsappPreview: WhatsappPreview }, ByClub> = gql`
  query ClubWhatsappPreview($clubId: ID!) {
    clubWhatsappPreview(club_id: $clubId) {
      pod_id
      announcement
      banner_url
      welcome
    }
  }
`;

export const CLUB_WHATSAPP_STATUS: TypedDocumentNode<{ clubWhatsappAutomationStatus: AutomationStatus }, ByClub> = gql`
  query ClubWhatsappAutomationStatus($clubId: ID!) {
    clubWhatsappAutomationStatus(club_id: $clubId) {
      global_paused
      pending
      suppressed
      failed {
        id
        trigger
        reason
        created_at
      }
      destinations {
        destination_id
        group_name
        account_problem
        last_sent_at
        next_eligible_at
        last_error
      }
    }
  }
`;

export const SEND_CLUB_WHATSAPP_TEST: TypedDocumentNode<{ sendClubWhatsappTest: { id: string; status: string; error: string } | null }, ByClub & { destinationId?: string | null }> = gql`
  mutation SendClubWhatsappTest($clubId: ID!, $destinationId: ID) {
    sendClubWhatsappTest(club_id: $clubId, destination_id: $destinationId) {
      id
      status
      error
    }
  }
`;

export const RETRY_CLUB_WHATSAPP_EVENT: TypedDocumentNode<{ retryClubWhatsappEvent: boolean }, ByClub & { eventId: string }> = gql`
  mutation RetryClubWhatsappEvent($clubId: ID!, $eventId: ID!) {
    retryClubWhatsappEvent(club_id: $clubId, event_id: $eventId)
  }
`;

export const CLUB_WHATSAPP_COMMUNICATIONS = gql`
  query ClubWhatsappCommunications($clubId: ID!, $query: TableQueryInput) {
    clubWhatsappCommunications(club_id: $clubId, query: $query) {
      rows {
        id
        destination_name
        text
        source
        trigger
        initiated_by_name
        status
        error
        event_count
        created_at
      }
      total
      page
      page_size
    }
  }
`;


/** How many messages the log holds, for the hub's row: one row is read, only its total is used. */
export const CLUB_WHATSAPP_LOG_TOTAL: TypedDocumentNode<{ clubWhatsappCommunications: { total: number } }, ByClub & { query: { page: number; page_size: number } }> = gql`
  query ClubWhatsappLogTotal($clubId: ID!, $query: TableQueryInput) {
    clubWhatsappCommunications(club_id: $clubId, query: $query) {
      total
    }
  }
`;

export interface FollowerMessageResult {
  followers: number;
  next_allowed_at: string;
}

export const MESSAGE_CLUB_WHATSAPP_FOLLOWERS: TypedDocumentNode<{ messageClubWhatsappFollowers: FollowerMessageResult }, ByClub & { input: { update: string; link?: string } }> = gql`
  mutation MessageClubWhatsappFollowers($clubId: ID!, $input: ClubWhatsappFollowerMessageInput!) {
    messageClubWhatsappFollowers(club_id: $clubId, input: $input) {
      followers
      next_allowed_at
    }
  }
`;
