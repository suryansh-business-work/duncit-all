import { gql } from '@/generated/graphql';

/** Where the Google Business Profile link stands: every Google read and change answers with it. */
export const VenueSmartReputationGoogleStatusFragment = gql(`
  fragment VenueSmartReputationGoogleStatus on VenueGoogleStatus {
    state
    oauth_ready
    google_email
    location_chosen
    location_title
    last_sync_at
  }
`);

/** One reply in the approval queue. */
export const VenueSmartReputationReplyFragment = gql(`
  fragment VenueSmartReputationReply on VenueReviewReply {
    id
    review_name
    text
    ai_drafted
    status
    publish_error
    created_at
  }
`);

/** One Duncit feedback as the venue sees it, with its complaint. */
export const VenueSmartReputationFeedbackItemFragment = gql(`
  fragment VenueSmartReputationFeedbackItem on VenueOwnerFeedback {
    id
    overall
    categories {
      category
      rating
    }
    comment
    follow_up_consent
    customer_name
    created_at
    complaint {
      status
      assignee
      notes {
        text
        at
      }
    }
  }
`);
