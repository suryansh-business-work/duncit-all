import { gql } from '@apollo/client';
import type {
  MutationRecordVenueReviewClickArgs,
  MutationSubmitVenueFeedbackArgs,
  MyVenueFeedback,
  QueryMyVenueFeedbackArgs,
  QueryVenueDuncitRatingArgs,
  QueryVenueReviewLandingArgs,
  VenueDuncitRating,
  VenueFeedbackCategoryRating,
  VenueFeedbackEligible,
  VenueFeedbackGiven,
  VenueFeedbackPublic,
  VenueReviewLanding,
  VenueStarCount,
} from '@duncit/gql-types';

/*
 * Reviews & ratings, the guest's side: the page a review QR opens, the
 * feedback form, the venue's Duncit rating and the guest's own history. The
 * variables keep the server's argument names, so the generated *Args types
 * describe them as they are sent.
 */

/** Public. Counts the scan on the server, so the page asks once. */
export const VENUE_REVIEW_LANDING = gql`
  query VenueReviewLanding($venue_id: ID!, $src: String, $ref: String) {
    venueReviewLanding(venue_id: $venue_id, src: $src, ref: $ref) {
      venue_id
      venue_name
      cover_image_url
      google_review_url
    }
  }
`;

/** Public: which of the two buttons a scanner pressed. */
export const RECORD_VENUE_REVIEW_CLICK = gql`
  mutation RecordVenueReviewClick($venue_id: ID!, $target: VenueReviewTarget!, $src: String) {
    recordVenueReviewClick(venue_id: $venue_id, target: $target, src: $src)
  }
`;

export const MY_VENUE_FEEDBACK = gql`
  query MyVenueFeedback($venue_id: ID!) {
    myVenueFeedback(venue_id: $venue_id) {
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
        experience
        experience_id
        overall
        categories {
          category
          rating
        }
        comment
        tags
        follow_up_consent
        created_at
        updated_at
      }
    }
  }
`;

export const SUBMIT_VENUE_FEEDBACK = gql`
  mutation SubmitVenueFeedback($input: VenueFeedbackInput!) {
    submitVenueFeedback(input: $input) {
      id
      experience_id
    }
  }
`;

export const MY_VENUE_FEEDBACK_HISTORY = gql`
  query MyVenueFeedbackHistory {
    myVenueFeedbackHistory {
      id
      venue_id
      overall
      comment
      created_at
    }
  }
`;

/** Public: Duncit feedback and food-order ratings only. Google's rating is never part of it. */
export const VENUE_DUNCIT_RATING = gql`
  query VenueDuncitRating($venue_id: ID!) {
    venueDuncitRating(venue_id: $venue_id) {
      venue_id
      average
      count
      distribution {
        stars
        count
      }
      recent {
        id
        overall
        comment
        tags
        created_at
      }
    }
  }
`;

export type ReviewLanding = Pick<VenueReviewLanding, 'venue_id' | 'venue_name' | 'cover_image_url' | 'google_review_url'>;
export interface VenueReviewLandingData {
  venueReviewLanding: ReviewLanding;
}
export type VenueReviewLandingVars = QueryVenueReviewLandingArgs;

export type RecordVenueReviewClickVars = MutationRecordVenueReviewClickArgs;

export type FeedbackVisit = Pick<VenueFeedbackEligible, 'experience' | 'experience_id' | 'title' | 'at'>;
export type GivenFeedback = Pick<
  VenueFeedbackGiven,
  'id' | 'experience' | 'experience_id' | 'overall' | 'comment' | 'tags' | 'follow_up_consent' | 'created_at' | 'updated_at'
> & { categories: Pick<VenueFeedbackCategoryRating, 'category' | 'rating'>[] };
export interface MyVenueFeedbackData {
  myVenueFeedback: Pick<MyVenueFeedback, 'venue_id' | 'categories'> & { eligible: FeedbackVisit[]; given: GivenFeedback[] };
}
export type MyVenueFeedbackVars = QueryMyVenueFeedbackArgs;

export interface SubmitVenueFeedbackData {
  submitVenueFeedback: Pick<VenueFeedbackGiven, 'id' | 'experience_id'>;
}
export type SubmitVenueFeedbackVars = MutationSubmitVenueFeedbackArgs;

export type FeedbackHistoryRow = Pick<VenueFeedbackGiven, 'id' | 'venue_id' | 'overall' | 'comment' | 'created_at'>;
export interface MyVenueFeedbackHistoryData {
  myVenueFeedbackHistory: FeedbackHistoryRow[];
}

export type DuncitRating = Pick<VenueDuncitRating, 'venue_id' | 'average' | 'count'> & {
  distribution: Pick<VenueStarCount, 'stars' | 'count'>[];
  recent: Pick<VenueFeedbackPublic, 'id' | 'overall' | 'comment' | 'tags' | 'created_at'>[];
};
export interface VenueDuncitRatingData {
  venueDuncitRating: DuncitRating;
}
export type VenueDuncitRatingVars = QueryVenueDuncitRatingArgs;
