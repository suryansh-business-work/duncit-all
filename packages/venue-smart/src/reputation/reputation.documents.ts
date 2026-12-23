import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationApproveVenueReviewReplyArgs,
  MutationChooseVenueGoogleLocationArgs,
  MutationDeleteVenueGoogleReplyArgs,
  MutationDisconnectVenueGoogleArgs,
  MutationDraftVenueReviewReplyArgs,
  MutationRejectVenueReviewReplyArgs,
  MutationSaveVenueReputationSettingsArgs,
  MutationSaveVenueReviewReplyArgs,
  MutationSuggestVenueComplaintResolutionArgs,
  MutationSuggestVenueImprovementsArgs,
  MutationUpdateVenueComplaintArgs,
  MutationVenueGoogleConnectUrlArgs,
  QueryVenueGoogleLocationsArgs,
  QueryVenueGoogleReviewsArgs,
  QueryVenueGoogleStatusArgs,
  QueryVenueOwnerFeedbackArgs,
  QueryVenueReputationDashboardArgs,
  QueryVenueReputationSettingsArgs,
  QueryVenueReviewLinkArgs,
  QueryVenueReviewRepliesArgs,
  VenueAiText,
  VenueComplaint,
  VenueComplaintNote,
  VenueFeedbackCategoryRating,
  VenueFeedbackStats,
  VenueGoogleLocation,
  VenueGoogleReview,
  VenueGoogleReviewPage,
  VenueGoogleStatus,
  VenueOwnerFeedback,
  VenueOwnerFeedbackPage,
  VenueReputationSettings,
  VenueReviewLink,
  VenueReviewLinkStats,
  VenueReviewReply,
} from '@duncit/gql-types';

/**
 * Reviews & ratings for the venue owner, the Venue Studio app's operations:
 * the dashboard, Google Business Profile, replies waiting for approval, Duncit
 * feedback and complaints, review QR codes and the settings. Owner calls send
 * no device session.
 */

type Owner<A> = Omit<A, 'deviceSession'>;

export type ReputationSettings = Pick<VenueReputationSettings, 'venue_id' | 'google_place_id' | 'ai_enabled' | 'brand_voice' | 'reply_style' | 'complaints_enabled'>;
export type GoogleStatus = Pick<VenueGoogleStatus, 'state' | 'oauth_ready' | 'google_email' | 'location_chosen' | 'location_title' | 'last_sync_at'>;
export type GoogleLocation = Pick<VenueGoogleLocation, 'location_name' | 'title' | 'verified' | 'address'>;
export type GoogleReview = Pick<VenueGoogleReview, 'name' | 'reviewer' | 'rating' | 'comment' | 'created_at' | 'reply' | 'reply_pending'>;
export type ReviewReply = Pick<VenueReviewReply, 'id' | 'review_name' | 'text' | 'ai_drafted' | 'status' | 'publish_error' | 'created_at'>;
export type AiText = Pick<VenueAiText, 'text' | 'at' | 'cached'>;
export type ReviewLink = Pick<VenueReviewLink, 'source' | 'ref' | 'url' | 'qr_data_url'>;

export type Dashboard = {
  feedback: Pick<VenueFeedbackStats, 'count' | 'average' | 'distribution' | 'categories' | 'sentiment' | 'positive_themes' | 'issues' | 'trend' | 'complaints' | 'improve_categories'>;
  links: Pick<VenueReviewLinkStats, 'scans' | 'google_clicks' | 'feedback_clicks' | 'sources'>;
  google: Pick<VenueGoogleStatus, 'state' | 'google_rating' | 'google_review_count' | 'metrics_at'>;
  ai_insight?: AiText | null;
};

export type OwnerFeedback = Pick<VenueOwnerFeedback, 'id' | 'overall' | 'comment' | 'tags' | 'follow_up_consent' | 'customer_name' | 'created_at'> & {
  categories: Pick<VenueFeedbackCategoryRating, 'category' | 'rating'>[];
  complaint?: (Pick<VenueComplaint, 'status' | 'assignee'> & { notes: Pick<VenueComplaintNote, 'text' | 'by' | 'at'>[] }) | null;
};

export type GoogleReviewPage = Pick<VenueGoogleReviewPage, 'next_page_token'> & { reviews: GoogleReview[] };

const SETTINGS_FIELDS = `
  venue_id
  google_place_id
  ai_enabled
  brand_voice
  reply_style
  complaints_enabled
`;

const STATUS_FIELDS = `
  state
  oauth_ready
  google_email
  location_chosen
  location_title
  last_sync_at
`;

const REPLY_FIELDS = `
  id
  review_name
  text
  ai_drafted
  status
  publish_error
  created_at
`;

const FEEDBACK_FIELDS = `
  id
  overall
  categories {
    category
    rating
  }
  comment
  tags
  follow_up_consent
  customer_name
  created_at
  complaint {
    status
    assignee
    notes {
      text
      by
      at
    }
  }
`;

/** `from` and `to` are ISO date-times. */
export const REPUTATION_DASHBOARD: TypedDocumentNode<{ venueReputationDashboard: Dashboard }, Owner<QueryVenueReputationDashboardArgs>> = gql`
  query VenueReputationDashboard($venue_id: ID!, $from: String!, $to: String!) {
    venueReputationDashboard(venue_id: $venue_id, from: $from, to: $to) {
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
        positive_themes {
          tag
          count
        }
        issues {
          tag
          count
        }
        trend {
          week_start
          average
          count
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
        sources {
          source
          scans
          google_clicks
          feedback_clicks
        }
      }
      google {
        state
        google_rating
        google_review_count
        metrics_at
      }
      ai_insight {
        text
        at
        cached
      }
    }
  }
`;

export const REPUTATION_SETTINGS: TypedDocumentNode<{ venueReputationSettings: ReputationSettings }, Owner<QueryVenueReputationSettingsArgs>> = gql`
  query VenueReputationSettings($venue_id: ID!) {
    venueReputationSettings(venue_id: $venue_id) {
      ${SETTINGS_FIELDS}
    }
  }
`;

export const SAVE_REPUTATION_SETTINGS: TypedDocumentNode<{ saveVenueReputationSettings: ReputationSettings }, Owner<MutationSaveVenueReputationSettingsArgs>> = gql`
  mutation VenueReputationSaveSettings($venue_id: ID!, $input: VenueReputationSettingsInput!) {
    saveVenueReputationSettings(venue_id: $venue_id, input: $input) {
      ${SETTINGS_FIELDS}
    }
  }
`;

export const GOOGLE_STATUS: TypedDocumentNode<{ venueGoogleStatus: GoogleStatus }, Owner<QueryVenueGoogleStatusArgs>> = gql`
  query VenueReputationGoogleStatus($venue_id: ID!) {
    venueGoogleStatus(venue_id: $venue_id) {
      ${STATUS_FIELDS}
    }
  }
`;

export const GOOGLE_LOCATIONS: TypedDocumentNode<{ venueGoogleLocations: GoogleLocation[] }, Owner<QueryVenueGoogleLocationsArgs>> = gql`
  query VenueReputationGoogleLocations($venue_id: ID!) {
    venueGoogleLocations(venue_id: $venue_id) {
      location_name
      title
      verified
      address
    }
  }
`;

export const GOOGLE_CONNECT_URL: TypedDocumentNode<{ venueGoogleConnectUrl: string }, MutationVenueGoogleConnectUrlArgs> = gql`
  mutation VenueReputationConnectGoogle($venue_id: ID!) {
    venueGoogleConnectUrl(venue_id: $venue_id)
  }
`;

export const CHOOSE_GOOGLE_LOCATION: TypedDocumentNode<{ chooseVenueGoogleLocation: GoogleStatus }, MutationChooseVenueGoogleLocationArgs> = gql`
  mutation VenueReputationChooseLocation($venue_id: ID!, $location_name: String!) {
    chooseVenueGoogleLocation(venue_id: $venue_id, location_name: $location_name) {
      ${STATUS_FIELDS}
    }
  }
`;

export const DISCONNECT_GOOGLE: TypedDocumentNode<{ disconnectVenueGoogle: GoogleStatus }, MutationDisconnectVenueGoogleArgs> = gql`
  mutation VenueReputationDisconnectGoogle($venue_id: ID!) {
    disconnectVenueGoogle(venue_id: $venue_id) {
      ${STATUS_FIELDS}
    }
  }
`;

export const GOOGLE_REVIEWS: TypedDocumentNode<{ venueGoogleReviews: GoogleReviewPage }, Owner<QueryVenueGoogleReviewsArgs>> = gql`
  query VenueReputationGoogleReviews($venue_id: ID!, $page_token: String, $unanswered_only: Boolean, $rating: Int) {
    venueGoogleReviews(venue_id: $venue_id, page_token: $page_token, unanswered_only: $unanswered_only, rating: $rating) {
      reviews {
        name
        reviewer
        rating
        comment
        created_at
        reply
        reply_pending
      }
      next_page_token
    }
  }
`;

export const DRAFT_REPLY: TypedDocumentNode<{ draftVenueReviewReply: ReviewReply }, Owner<MutationDraftVenueReviewReplyArgs>> = gql`
  mutation VenueReputationDraftReply($venue_id: ID!, $review_name: String!, $style: VenueReplyStyle) {
    draftVenueReviewReply(venue_id: $venue_id, review_name: $review_name, style: $style) {
      ${REPLY_FIELDS}
    }
  }
`;

export const SAVE_REPLY: TypedDocumentNode<{ saveVenueReviewReply: ReviewReply }, Owner<MutationSaveVenueReviewReplyArgs>> = gql`
  mutation VenueReputationSaveReply($venue_id: ID!, $review_name: String!, $text: String!) {
    saveVenueReviewReply(venue_id: $venue_id, review_name: $review_name, text: $text) {
      ${REPLY_FIELDS}
    }
  }
`;

export const DELETE_GOOGLE_REPLY: TypedDocumentNode<{ deleteVenueGoogleReply: boolean }, Owner<MutationDeleteVenueGoogleReplyArgs>> = gql`
  mutation VenueReputationDeleteGoogleReply($venue_id: ID!, $review_name: String!) {
    deleteVenueGoogleReply(venue_id: $venue_id, review_name: $review_name)
  }
`;

export const REVIEW_REPLIES: TypedDocumentNode<{ venueReviewReplies: ReviewReply[] }, Owner<QueryVenueReviewRepliesArgs>> = gql`
  query VenueReputationReplies($venue_id: ID!, $status: VenueReplyStatus) {
    venueReviewReplies(venue_id: $venue_id, status: $status) {
      ${REPLY_FIELDS}
    }
  }
`;

export const APPROVE_REPLY: TypedDocumentNode<{ approveVenueReviewReply: ReviewReply }, Owner<MutationApproveVenueReviewReplyArgs>> = gql`
  mutation VenueReputationApproveReply($venue_id: ID!, $reply_id: ID!) {
    approveVenueReviewReply(venue_id: $venue_id, reply_id: $reply_id) {
      ${REPLY_FIELDS}
    }
  }
`;

export const REJECT_REPLY: TypedDocumentNode<{ rejectVenueReviewReply: ReviewReply }, Owner<MutationRejectVenueReviewReplyArgs>> = gql`
  mutation VenueReputationRejectReply($venue_id: ID!, $reply_id: ID!) {
    rejectVenueReviewReply(venue_id: $venue_id, reply_id: $reply_id) {
      ${REPLY_FIELDS}
    }
  }
`;

export const OWNER_FEEDBACK: TypedDocumentNode<
  { venueOwnerFeedback: Pick<VenueOwnerFeedbackPage, 'total' | 'page' | 'page_size'> & { items: OwnerFeedback[] } },
  Owner<QueryVenueOwnerFeedbackArgs>
> = gql`
  query VenueReputationOwnerFeedback($venue_id: ID!, $rating: Int, $complaint: VenueComplaintStatus, $page: Int) {
    venueOwnerFeedback(venue_id: $venue_id, rating: $rating, complaint: $complaint, page: $page) {
      items {
        ${FEEDBACK_FIELDS}
      }
      total
      page
      page_size
    }
  }
`;

export const UPDATE_COMPLAINT: TypedDocumentNode<{ updateVenueComplaint: OwnerFeedback }, Owner<MutationUpdateVenueComplaintArgs>> = gql`
  mutation VenueReputationUpdateComplaint($venue_id: ID!, $feedback_id: ID!, $input: VenueComplaintInput!) {
    updateVenueComplaint(venue_id: $venue_id, feedback_id: $feedback_id, input: $input) {
      ${FEEDBACK_FIELDS}
    }
  }
`;

export const SUGGEST_RESOLUTION: TypedDocumentNode<{ suggestVenueComplaintResolution: string }, Owner<MutationSuggestVenueComplaintResolutionArgs>> = gql`
  mutation VenueReputationSuggestResolution($venue_id: ID!, $feedback_id: ID!) {
    suggestVenueComplaintResolution(venue_id: $venue_id, feedback_id: $feedback_id)
  }
`;

export const SUGGEST_IMPROVEMENTS: TypedDocumentNode<{ suggestVenueImprovements: AiText }, Owner<MutationSuggestVenueImprovementsArgs>> = gql`
  mutation VenueReputationSuggestImprovements($venue_id: ID!) {
    suggestVenueImprovements(venue_id: $venue_id) {
      text
      at
      cached
    }
  }
`;

export const REVIEW_LINK: TypedDocumentNode<{ venueReviewLink: ReviewLink }, Owner<QueryVenueReviewLinkArgs>> = gql`
  query VenueReputationReviewLink($venue_id: ID!, $source: VenueReviewSource!, $ref: String) {
    venueReviewLink(venue_id: $venue_id, source: $source, ref: $ref) {
      source
      ref
      url
      qr_data_url
    }
  }
`;
