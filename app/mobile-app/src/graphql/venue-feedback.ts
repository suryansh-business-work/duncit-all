import { gql } from '@/generated/graphql';

/**
 * Reviews & ratings, the guest's side: the page a review QR opens, the
 * feedback form, the venue's Duncit rating and the guest's own history. The
 * same fields mWeb's pages/venue-feedback/queries.ts asks for. A Google rating
 * is never read here: customers are never shown one.
 */

/** Public. Counts the scan on the server, so the screen asks once. */
export const VenueReviewLandingScreenDocument = gql(`
  query VenueReviewLandingScreen($venueId: ID!, $src: String, $ref: String) {
    venueReviewLanding(venue_id: $venueId, src: $src, ref: $ref) {
      venue_id
      venue_name
      cover_image_url
      source
      google_review_url
    }
  }
`);

/** Public: which of the two buttons the guest pressed. */
export const VenueFeedbackRecordClickDocument = gql(`
  mutation VenueFeedbackRecordClick($venueId: ID!, $target: VenueReviewTarget!, $src: String) {
    recordVenueReviewClick(venue_id: $venueId, target: $target, src: $src)
  }
`);

/** Signed in: the visits the person may rate here and what they already said. */
export const VenueFeedbackFormDocument = gql(`
  query VenueFeedbackForm($venueId: ID!) {
    myVenueFeedback(venue_id: $venueId) {
      venue_id
      categories
      eligible {
        experience
        experience_id
        title
        at
      }
      given {
        id
        experience_id
        overall
        categories {
          category
          rating
        }
        comment
        tags
        follow_up_consent
      }
    }
  }
`);

export const VenueFeedbackSubmitDocument = gql(`
  mutation VenueFeedbackSubmit($input: VenueFeedbackInput!) {
    submitVenueFeedback(input: $input) {
      id
      experience_id
    }
  }
`);

/** Signed in: every venue feedback the person gave. */
export const VenueFeedbackHistoryDocument = gql(`
  query VenueFeedbackHistory {
    myVenueFeedbackHistory {
      id
      venue_id
      overall
      comment
      created_at
    }
  }
`);

/** Public: Duncit feedback and food-order ratings only. Google's rating is never part of it. */
export const VenueDuncitRatingCardDocument = gql(`
  query VenueDuncitRatingCard($venueId: ID!) {
    venueDuncitRating(venue_id: $venueId) {
      venue_id
      average
      count
      recent {
        id
        overall
        comment
        created_at
      }
    }
  }
`);
