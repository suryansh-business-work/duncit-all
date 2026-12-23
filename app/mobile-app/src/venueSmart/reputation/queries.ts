import { gql } from '@/generated/graphql';

/**
 * Reviews & ratings reads (venueReputation.schema.ts). Each declares
 * `$deviceSession`: the owner leaves it out and sends their own token; on a
 * paired Venue Studio manager device the studio client fills it in. Each asks
 * only for what its section shows.
 */
export const VenueSmartReputationDashboardDocument = gql(`
  query VenueSmartReputationDashboard(
    $venue_id: ID!
    $from: String!
    $to: String!
    $deviceSession: String
  ) {
    venueReputationDashboard(
      venue_id: $venue_id
      from: $from
      to: $to
      deviceSession: $deviceSession
    ) {
      feedback {
        count
        average
        distribution {
          stars
          count
        }
        categories {
          category
          average
          count
        }
        sentiment {
          positive_pct
          neutral_pct
          negative_pct
        }
        complaints {
          open
          in_progress
          resolved
        }
        improve_categories
      }
      links {
        scans
        google_clicks
        feedback_clicks
      }
      google {
        state
        google_rating
        google_review_count
        metrics_at
      }
      settings {
        ai_enabled
      }
      ai_insight {
        text
        at
        cached
      }
    }
  }
`);

export const VenueSmartReputationSettingsDocument = gql(`
  query VenueSmartReputationSettings($venue_id: ID!, $deviceSession: String) {
    venueReputationSettings(venue_id: $venue_id, deviceSession: $deviceSession) {
      google_place_id
      ai_enabled
      brand_voice
      reply_style
      complaints_enabled
    }
  }
`);

export const VenueSmartReputationGoogleStatusDocument = gql(`
  query VenueSmartReputationGoogleStatus($venue_id: ID!, $deviceSession: String) {
    venueGoogleStatus(venue_id: $venue_id, deviceSession: $deviceSession) {
      ...VenueSmartReputationGoogleStatus
    }
  }
`);

export const VenueSmartReputationGoogleLocationsDocument = gql(`
  query VenueSmartReputationGoogleLocations($venue_id: ID!, $deviceSession: String) {
    venueGoogleLocations(venue_id: $venue_id, deviceSession: $deviceSession) {
      location_name
      title
      verified
      address
    }
  }
`);

export const VenueSmartReputationGoogleReviewsDocument = gql(`
  query VenueSmartReputationGoogleReviews(
    $venue_id: ID!
    $page_token: String
    $unanswered_only: Boolean
    $rating: Int
    $deviceSession: String
  ) {
    venueGoogleReviews(
      venue_id: $venue_id
      page_token: $page_token
      unanswered_only: $unanswered_only
      rating: $rating
      deviceSession: $deviceSession
    ) {
      reviews {
        name
        reviewer
        rating
        comment
        created_at
        reply
        reply_at
        reply_pending
      }
      next_page_token
    }
  }
`);

export const VenueSmartReputationRepliesDocument = gql(`
  query VenueSmartReputationReplies(
    $venue_id: ID!
    $status: VenueReplyStatus
    $deviceSession: String
  ) {
    venueReviewReplies(venue_id: $venue_id, status: $status, deviceSession: $deviceSession) {
      ...VenueSmartReputationReply
    }
  }
`);

export const VenueSmartReputationFeedbackDocument = gql(`
  query VenueSmartReputationFeedback(
    $venue_id: ID!
    $rating: Int
    $complaint: VenueComplaintStatus
    $page: Int
    $deviceSession: String
  ) {
    venueOwnerFeedback(
      venue_id: $venue_id
      rating: $rating
      complaint: $complaint
      page: $page
      deviceSession: $deviceSession
    ) {
      items {
        ...VenueSmartReputationFeedbackItem
      }
      total
      page
      page_size
    }
  }
`);

export const VenueSmartReputationReviewLinkDocument = gql(`
  query VenueSmartReputationReviewLink(
    $venue_id: ID!
    $source: VenueReviewSource!
    $ref: String
    $deviceSession: String
  ) {
    venueReviewLink(venue_id: $venue_id, source: $source, ref: $ref, deviceSession: $deviceSession) {
      url
      qr_data_url
    }
  }
`);
