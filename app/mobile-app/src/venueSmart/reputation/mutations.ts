import { gql } from '@/generated/graphql';

/**
 * Reviews & ratings changes (venueReputation.schema.ts), each answering with
 * what its section redraws. Those a manager device may run declare
 * `$deviceSession` (see queries.ts); connecting, choosing the location and
 * disconnecting Google are the owner's own and do not.
 */
export const VenueSmartReputationSaveSettingsDocument = gql(`
  mutation VenueSmartReputationSaveSettings(
    $venue_id: ID!
    $input: VenueReputationSettingsInput!
    $deviceSession: String
  ) {
    saveVenueReputationSettings(venue_id: $venue_id, input: $input, deviceSession: $deviceSession) {
      google_place_id
      ai_enabled
      brand_voice
      reply_style
      complaints_enabled
    }
  }
`);

export const VenueSmartReputationConnectUrlDocument = gql(`
  mutation VenueSmartReputationConnectUrl($venue_id: ID!) {
    venueGoogleConnectUrl(venue_id: $venue_id)
  }
`);

export const VenueSmartReputationChooseLocationDocument = gql(`
  mutation VenueSmartReputationChooseLocation($venue_id: ID!, $location_name: String!) {
    chooseVenueGoogleLocation(venue_id: $venue_id, location_name: $location_name) {
      ...VenueSmartReputationGoogleStatus
    }
  }
`);

export const VenueSmartReputationDisconnectDocument = gql(`
  mutation VenueSmartReputationDisconnect($venue_id: ID!) {
    disconnectVenueGoogle(venue_id: $venue_id) {
      ...VenueSmartReputationGoogleStatus
    }
  }
`);

export const VenueSmartReputationDraftReplyDocument = gql(`
  mutation VenueSmartReputationDraftReply(
    $venue_id: ID!
    $review_name: String!
    $style: VenueReplyStyle
    $deviceSession: String
  ) {
    draftVenueReviewReply(
      venue_id: $venue_id
      review_name: $review_name
      style: $style
      deviceSession: $deviceSession
    ) {
      id
      text
    }
  }
`);

export const VenueSmartReputationSaveReplyDocument = gql(`
  mutation VenueSmartReputationSaveReply(
    $venue_id: ID!
    $review_name: String!
    $text: String!
    $deviceSession: String
  ) {
    saveVenueReviewReply(
      venue_id: $venue_id
      review_name: $review_name
      text: $text
      deviceSession: $deviceSession
    ) {
      id
    }
  }
`);

export const VenueSmartReputationApproveReplyDocument = gql(`
  mutation VenueSmartReputationApproveReply($venue_id: ID!, $reply_id: ID!, $deviceSession: String) {
    approveVenueReviewReply(venue_id: $venue_id, reply_id: $reply_id, deviceSession: $deviceSession) {
      id
    }
  }
`);

export const VenueSmartReputationRejectReplyDocument = gql(`
  mutation VenueSmartReputationRejectReply($venue_id: ID!, $reply_id: ID!, $deviceSession: String) {
    rejectVenueReviewReply(venue_id: $venue_id, reply_id: $reply_id, deviceSession: $deviceSession) {
      id
    }
  }
`);

export const VenueSmartReputationDeleteReplyDocument = gql(`
  mutation VenueSmartReputationDeleteReply(
    $venue_id: ID!
    $review_name: String!
    $deviceSession: String
  ) {
    deleteVenueGoogleReply(
      venue_id: $venue_id
      review_name: $review_name
      deviceSession: $deviceSession
    )
  }
`);

export const VenueSmartReputationUpdateComplaintDocument = gql(`
  mutation VenueSmartReputationUpdateComplaint(
    $venue_id: ID!
    $feedback_id: ID!
    $input: VenueComplaintInput!
    $deviceSession: String
  ) {
    updateVenueComplaint(
      venue_id: $venue_id
      feedback_id: $feedback_id
      input: $input
      deviceSession: $deviceSession
    ) {
      ...VenueSmartReputationFeedbackItem
    }
  }
`);

export const VenueSmartReputationSuggestResolutionDocument = gql(`
  mutation VenueSmartReputationSuggestResolution(
    $venue_id: ID!
    $feedback_id: ID!
    $deviceSession: String
  ) {
    suggestVenueComplaintResolution(
      venue_id: $venue_id
      feedback_id: $feedback_id
      deviceSession: $deviceSession
    )
  }
`);

export const VenueSmartReputationSuggestImprovementsDocument = gql(`
  mutation VenueSmartReputationSuggestImprovements($venue_id: ID!, $deviceSession: String) {
    suggestVenueImprovements(venue_id: $venue_id, deviceSession: $deviceSession) {
      text
      at
      cached
    }
  }
`);
