import { gql } from '@apollo/client';
import type { HostVenueRejectReason } from './reasons';

export type HostVenueReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type HostVenueGoogleStatus = 'FOUND' | 'NOT_FOUND' | 'UNAVAILABLE';

export interface HostVenueReviewRow {
  id: string;
  pod_code: string;
  pod_title: string;
  host_name: string;
  venue_name: string;
  venue_address: string;
  city_name: string;
  pod_date_time: string;
  submitted_at: string;
  review_status: HostVenueReviewStatus;
  ai_confidence: number | null;
  google_status: HostVenueGoogleStatus | null;
}

export interface HostVenuePlacePhoto {
  url: string;
  author_name: string;
  author_url: string | null;
}

/** One earlier decision on this pod's venue. */
export interface HostVenueReviewRound {
  status: HostVenueReviewStatus;
  decided_at: string;
  decided_by_name: string;
  reason_codes: HostVenueRejectReason[];
  note: string;
  venue_name: string;
  venue_address: string;
}

/** Google's current record of the place, read live and never stored. */
export interface HostVenueGooglePlace {
  place_id: string;
  name: string;
  address: string;
  maps_url: string | null;
  is_business: boolean;
  business_status: string | null;
  photos: HostVenuePlacePhoto[];
}

export interface HostVenueReview {
  row: HostVenueReviewRow;
  landmark: string;
  google_place_id: string | null;
  image_urls: string[];
  maps_url: string;
  commission_pct: number;
  ai_summary: string;
  ai_checked_at: string | null;
  google_checked_at: string | null;
  rejection_reason: string;
  rounds: HostVenueReviewRound[];
  decided_at: string | null;
  decided_by_name: string;
  google_place: HostVenueGooglePlace | null;
}

const ROW_FIELDS = gql`
  fragment HostVenueReviewRowFields on HostVenueReviewRow {
    id
    pod_code
    pod_title
    host_name
    venue_name
    venue_address
    city_name
    pod_date_time
    submitted_at
    review_status
    ai_confidence
    google_status
  }
`;

const REVIEW_FIELDS = gql`
  fragment HostVenueReviewFields on HostVenueReview {
    row {
      ...HostVenueReviewRowFields
    }
    landmark
    google_place_id
    image_urls
    maps_url
    commission_pct
    ai_summary
    ai_checked_at
    google_checked_at
    rejection_reason
    decided_at
    decided_by_name
    rounds {
      status
      decided_at
      decided_by_name
      reason_codes
      note
      venue_name
      venue_address
    }
    google_place {
      place_id
      name
      address
      maps_url
      is_business
      business_status
      photos {
        url
        author_name
        author_url
      }
    }
  }
  ${ROW_FIELDS}
`;

export const HOST_VENUE_REVIEWS_TABLE = gql`
  query HostVenueReviewsTable($query: TableQueryInput) {
    hostVenueReviewsTable(query: $query) {
      rows {
        ...HostVenueReviewRowFields
      }
      total
      page
      page_size
    }
  }
  ${ROW_FIELDS}
`;

export const HOST_VENUE_REVIEW = gql`
  query HostVenueReview($pod_doc_id: ID!) {
    hostVenueReview(pod_doc_id: $pod_doc_id) {
      ...HostVenueReviewFields
    }
  }
  ${REVIEW_FIELDS}
`;

export const DECIDE_HOST_VENUE_REVIEW = gql`
  mutation DecideHostVenueReview($pod_doc_id: ID!, $approve: Boolean!, $reasons: [HostVenueRejectReason!], $reason: String) {
    decideHostVenueReview(pod_doc_id: $pod_doc_id, approve: $approve, reasons: $reasons, reason: $reason) {
      ...HostVenueReviewFields
    }
  }
  ${REVIEW_FIELDS}
`;

export const RECHECK_HOST_VENUE_REVIEW = gql`
  mutation RecheckHostVenueReview($pod_doc_id: ID!) {
    recheckHostVenueReview(pod_doc_id: $pod_doc_id) {
      ...HostVenueReviewFields
    }
  }
  ${REVIEW_FIELDS}
`;
