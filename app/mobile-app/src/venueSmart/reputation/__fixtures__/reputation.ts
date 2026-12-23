import {
  VenueComplaintStatus,
  VenueFeedbackCategory,
  VenueGoogleState,
  VenueReplyStatus,
  VenueReplyStyle,
} from '@/generated/graphql/graphql';

import type {
  FeedbackItem,
  FeedbackPage,
  GoogleReview,
  GoogleStatus,
  ReputationDashboard,
  ReputationSettings,
  ReviewReply,
} from '../useReputation';

export const SETTINGS: ReputationSettings = {
  google_place_id: 'ChIJN1t_tDeuEmsRUsoyG83frY4',
  ai_enabled: true,
  brand_voice: 'Warm and brief',
  reply_style: VenueReplyStyle.Friendly,
  complaints_enabled: true,
};

/** A month of Duncit feedback, with Google connected and a saved AI idea. */
export const DASHBOARD: ReputationDashboard = {
  feedback: {
    count: 12,
    average: 4.4,
    distribution: [
      { stars: 4, count: 3 },
      { stars: 5, count: 6 },
      { stars: 1, count: 1 },
    ],
    categories: [
      { category: VenueFeedbackCategory.Service, average: 4.5, count: 10 },
      { category: VenueFeedbackCategory.Value, average: 3.2, count: 4 },
    ],
    sentiment: { positive_pct: 75, neutral_pct: 16.6, negative_pct: 8.4 },
    complaints: { open: 2, in_progress: 1, resolved: 4 },
    improve_categories: [VenueFeedbackCategory.Value],
  },
  links: { scans: 40, google_clicks: 18, feedback_clicks: 9 },
  google: {
    state: VenueGoogleState.Connected,
    google_rating: 4.6,
    google_review_count: 210,
    metrics_at: '2026-12-20T10:00:00Z',
  },
  settings: { ai_enabled: true },
  ai_insight: {
    text: 'train the evening team on billing.',
    at: '2026-12-21T09:00:00Z',
    cached: true,
  },
};

export const GOOGLE_CONNECTED: GoogleStatus = {
  state: VenueGoogleState.Connected,
  oauth_ready: true,
  google_email: 'owner@cafeblue.in',
  location_chosen: true,
  location_title: 'Cafe Blue, Hazratganj',
  last_sync_at: '2026-12-22T08:00:00Z',
};

export const GOOGLE_NOT_CONNECTED: GoogleStatus = {
  state: VenueGoogleState.NotConnected,
  oauth_ready: true,
  google_email: '',
  location_chosen: false,
  location_title: '',
  last_sync_at: null,
};

export const REVIEW_ANSWERED: GoogleReview = {
  name: 'accounts/1/locations/2/reviews/a',
  reviewer: 'Asha',
  rating: 5,
  comment: 'Lovely coffee',
  created_at: '2026-12-18T10:00:00Z',
  reply: 'Thank you, Asha!',
  reply_at: '2026-12-18T12:00:00Z',
  reply_pending: false,
};

export const REVIEW_UNANSWERED: GoogleReview = {
  name: 'accounts/1/locations/2/reviews/b',
  reviewer: '',
  rating: 2,
  comment: '',
  created_at: '2026-12-19T10:00:00Z',
  reply: '',
  reply_at: null,
  reply_pending: null,
};

export const REPLY_PENDING: ReviewReply = {
  id: 'r1',
  review_name: REVIEW_UNANSWERED.name,
  text: 'sorry about the wait, we are on it.',
  ai_drafted: true,
  status: VenueReplyStatus.PendingApproval,
  publish_error: '',
  created_at: '2026-12-20T10:00:00Z',
};

export const REPLY_FAILED: ReviewReply = {
  id: 'r2',
  review_name: REVIEW_ANSWERED.name,
  text: 'thanks for coming!',
  ai_drafted: false,
  status: VenueReplyStatus.PendingApproval,
  publish_error: 'Quota exceeded',
  created_at: null,
};

export const COMPLAINT_ITEM: FeedbackItem = {
  id: 'f1',
  overall: 2,
  categories: [{ category: VenueFeedbackCategory.Service, rating: 1 }],
  comment: 'We waited 40 minutes',
  follow_up_consent: true,
  customer_name: 'Ravi',
  created_at: '2026-12-15T19:00:00Z',
  complaint: {
    status: VenueComplaintStatus.Open,
    assignee: 'Meera',
    notes: [
      { text: 'called the guest', at: '2026-12-16T10:00:00Z' },
      { text: 'refund offered', at: null },
    ],
  },
};

export const PLAIN_ITEM: FeedbackItem = {
  id: 'f2',
  overall: 5,
  categories: [],
  comment: '',
  follow_up_consent: false,
  customer_name: '',
  created_at: null,
  complaint: null,
};

/** A complaint already handled, with nobody on it and no notes. */
export const RESOLVED_ITEM: FeedbackItem = {
  ...PLAIN_ITEM,
  id: 'f3',
  overall: 1,
  complaint: { status: VenueComplaintStatus.Resolved, assignee: '', notes: [] },
};

export const FEEDBACK_PAGE: FeedbackPage = {
  items: [COMPLAINT_ITEM, PLAIN_ITEM, RESOLVED_ITEM],
  total: 45,
  page: 1,
  page_size: 20,
};
