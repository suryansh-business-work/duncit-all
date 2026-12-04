import { gql } from '@/generated/graphql';

/**
 * A club's WhatsApp automation on the phone — the same root fields the MUI
 * `ClubWhatsappPanel` (`@duncit/whatsapp-groups`) reads in the Clubs console
 * and the Partners club admin (rule 27). The server checks on every call that
 * the caller writes the club or administers it. Selections are written out in
 * full: the mobile codegen reads these templates statically.
 */

/** The settings the form edits; `updated_at` remounts the form after a save. */
export const ClubWhatsappSettingsDocument = gql(`
  query MobileClubWhatsappSettings($clubId: ID!) {
    clubWhatsappSettings(club_id: $clubId) {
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
  }
`);

/** Saves the settings; the answer is what the server kept, so the form remounts on it without a second read. */
export const SaveClubWhatsappSettingsDocument = gql(`
  mutation MobileSaveClubWhatsappSettings($clubId: ID!, $input: ClubWhatsappSettingsInput!) {
    saveClubWhatsappSettings(club_id: $clubId, input: $input) {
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
  }
`);

/** The groups a linked account is in, that this club may post to. */
export const ClubWhatsappGroupChoicesDocument = gql(`
  query MobileClubWhatsappGroupChoices($clubId: ID!) {
    clubWhatsappGroupChoices(club_id: $clubId) {
      account_key
      account_phone
      group_jid
      name
      community_name
      can_post
    }
  }
`);

/** The announcement and the welcome as they would be posted now. */
export const ClubWhatsappPreviewDocument = gql(`
  query MobileClubWhatsappPreview($clubId: ID!) {
    clubWhatsappPreview(club_id: $clubId) {
      announcement
      banner_url
      welcome
    }
  }
`);

/** A test message into the primary group. */
export const SendClubWhatsappTestDocument = gql(`
  mutation MobileSendClubWhatsappTest($clubId: ID!) {
    sendClubWhatsappTest(club_id: $clubId) {
      id
      status
      error
    }
  }
`);

/** What is waiting, held back or failed, and when each group may speak again. */
export const ClubWhatsappStatusDocument = gql(`
  query MobileClubWhatsappAutomationStatus($clubId: ID!) {
    clubWhatsappAutomationStatus(club_id: $clubId) {
      global_paused
      pending
      suppressed
      failed {
        id
        trigger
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
`);

/** Sends a failed event again. */
export const RetryClubWhatsappEventDocument = gql(`
  mutation MobileRetryClubWhatsappEvent($clubId: ID!, $eventId: ID!) {
    retryClubWhatsappEvent(club_id: $clubId, event_id: $eventId)
  }
`);

/** One update to every follower, once a day. */
export const MessageClubWhatsappFollowersDocument = gql(`
  mutation MobileMessageClubWhatsappFollowers($clubId: ID!, $input: ClubWhatsappFollowerMessageInput!) {
    messageClubWhatsappFollowers(club_id: $clubId, input: $input) {
      followers
      next_allowed_at
    }
  }
`);

/** The club's communication log, newest first, a page at a time. */
export const ClubWhatsappCommunicationsDocument = gql(`
  query MobileClubWhatsappCommunications($clubId: ID!, $query: TableQueryInput) {
    clubWhatsappCommunications(club_id: $clubId, query: $query) {
      rows {
        id
        destination_name
        text
        trigger
        initiated_by_name
        status
        error
        event_count
        created_at
      }
      total
    }
  }
`);
