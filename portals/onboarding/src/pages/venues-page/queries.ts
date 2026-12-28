import { gql, type TypedDocumentNode } from '@apollo/client';

export const VENUES = gql`
  query Venues($status: VenueStatus) {
    venues(status: $status) {
      id
      venue_name
      venue_type
      description
      amenities
      facilities
      security
      cover_image_url
      gallery
      location_id
      country
      country_code
      address_line1
      address_line2
      city
      state
      state_code
      locality
      postal_code
      capacity
      capacity_items {
        label
        capacity
        kind
        kind_other
      }
      venue_category {
        super_category_id
        category_id
        sub_category_id
        super_category_name
        category_name
        sub_category_name
      }
      venue_categories {
        super_category_id
        category_id
        sub_category_id
        super_category_name
        category_name
        sub_category_name
      }
      status
      is_active
      pod_count
      step_completed
      submitted_at
      reviewer_notes
      owner_name
      owner_email
      owner_phone
      owner_dob
      owner_address
      venue_share_pct
      venue_commission_pct
      venue_commission_override
      venue_gst_inclusive
      venue_commission_inclusive
      gstin
      pan
      bank_account {
        payout_method
        account_holder_name
        account_number
        ifsc_code
        upi_id
      }
      tags
      documents {
        type
        url
      }
    }
  }
`;

/** One Super → Category → Sub a venue hosts in, as the table names it. */
export interface VenueRowCategory {
  super_category_name?: string | null;
  category_name?: string | null;
  sub_category_name?: string | null;
}

/** Row shape used by the venues table columns; rows also carry the full
 * VenueRowFields selection so the Edit/Review dialogs can reuse the row object. */
export interface VenueRow {
  id: string;
  venue_no?: string | null;
  venue_name: string;
  venue_type?: string | null;
  city?: string | null;
  locality?: string | null;
  postal_code?: string | null;
  capacity?: number | null;
  status: string;
  is_active?: boolean | null;
  pod_count?: number | null;
  submitted_at?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  owner_phone?: string | null;
  venue_commission_pct?: number | null;
  /** The venue's own commission; null when it follows the default. */
  venue_commission_override?: number | null;
  /** The venue's own venue-offer pricing switches; null = follow Finance's default. */
  venue_gst_inclusive?: boolean | null;
  venue_commission_inclusive?: boolean | null;
  /** The primary category — `venue_categories[0]`. */
  venue_category?: VenueRowCategory | null;
  /** Every category the venue hosts in, primary first. */
  venue_categories?: VenueRowCategory[] | null;
}

/** Same selection as VENUES rows (+ created_at for the hidden Created filter
 * column) so table rows keep feeding the Edit/Review dialogs without refetch. */
const VENUE_ROW_FIELDS = gql`
  fragment VenueRowFields on Venue {
    id
    venue_no
    venue_name
    venue_type
    description
    amenities
    facilities
    security
    cover_image_url
    gallery
    location_id
    country
    country_code
    address_line1
    address_line2
    city
    state
    state_code
    locality
    postal_code
    capacity
    capacity_items {
      label
      capacity
      kind
      kind_other
    }
    venue_category {
      super_category_id
      category_id
      sub_category_id
      super_category_name
      category_name
      sub_category_name
    }
    venue_categories {
      super_category_id
      category_id
      sub_category_id
      super_category_name
      category_name
      sub_category_name
    }
    survey_category {
      super_category_id
      category_id
      sub_category_id
      super_category_name
      category_name
      sub_category_name
    }
    status
    is_active
    pod_count
    step_completed
    submitted_at
    created_at
    reviewer_notes
    owner_name
    owner_email
    owner_phone
    owner_dob
    owner_address
    venue_share_pct
    venue_commission_pct
    venue_commission_override
    venue_gst_inclusive
    venue_commission_inclusive
    host_requests_limit_override
    gstin
    pan
    bank_account {
      payout_method
      account_holder_name
      account_number
      ifsc_code
      upi_id
    }
    tags
    documents {
      type
      url
    }
    settings {
      cancellation {
        trigger_hours
        refund_tiers {
          hours_before
          refund_pct
        }
      }
    }
  }
`;

export const VENUES_TABLE = gql`
  query VenuesTable($query: TableQueryInput) {
    venuesTable(query: $query) {
      total
      rows {
        ...VenueRowFields
      }
    }
  }
  ${VENUE_ROW_FIELDS}
`;

export const APPROVE = gql`
  mutation ApproveVenue($id: ID!, $notes: String, $tags: [String!]) {
    approveVenue(venue_doc_id: $id, notes: $notes, tags: $tags) {
      id
    }
  }
`;

export const REJECT = gql`
  mutation RejectVenue($id: ID!, $notes: String!) {
    rejectVenue(venue_doc_id: $id, notes: $notes) {
      id
    }
  }
`;

export const UPDATE_VENUE = gql`
  mutation UpdateVenue(
    $id: ID!
    $step1: VenueStep1Input!
    $step2: VenueStep2Input!
    $step3: VenueStep3Input!
    $status: VenueStatus
  ) {
    adminUpdateVenue(
      venue_doc_id: $id
      step1: $step1
      step2: $step2
      step3: $step3
      status: $status
    ) {
      id
    }
  }
`;

/** Global default from Finance → Default Deductions. The Review dialog's
 * commission field seeds from this whenever the venue has no override, so the
 * number a reviewer sees is the one settlement will actually apply. */
export const DEFAULT_VENUE_COMMISSION = gql`
  query DefaultVenueCommission {
    defaultVenueCommissionPct
  }
`;

export const SET_VENUE_DEDUCTIONS = gql`
  mutation SetVenueDeductions($id: ID!, $venue_share_pct: Float!, $venue_commission_pct: Float, $exact: Boolean) {
    setVenueDeductions(venue_doc_id: $id, venue_share_pct: $venue_share_pct, venue_commission_pct: $venue_commission_pct, exact: $exact) {
      id
      venue_share_pct
      venue_commission_pct
      venue_commission_override
    }
  }
`;

/** The admin-only monthly limit on Pod Requests this venue may send to hosts
 * (null = the default of 10). Partners never see or change it. */
export const SET_VENUE_HOST_REQUEST_LIMIT: TypedDocumentNode<
  { setVenueHostRequestLimit: { id: string; host_requests_limit_override: number | null } },
  { id: string; limit: number | null }
> = gql`
  mutation OnboardingVenueHostRequestLimit($id: ID!, $limit: Int) {
    setVenueHostRequestLimit(venue_doc_id: $id, limit: $limit) {
      id
      host_requests_limit_override
    }
  }
`;

/** The review's cancellation-trigger panel. Answers with the stored trigger so
 * the dialog re-seeds from what the server actually kept. */
export const SET_VENUE_CANCELLATION_TRIGGER = gql`
  mutation SetVenueCancellationTrigger(
    $id: ID!
    $trigger_hours: Int!
    $refund_tiers: [VenueCancellationRefundTierInput!]!
  ) {
    setVenueCancellationTrigger(
      venue_doc_id: $id
      trigger_hours: $trigger_hours
      refund_tiers: $refund_tiers
    ) {
      id
      settings {
        cancellation {
          trigger_hours
          refund_tiers {
            hours_before
            refund_pct
          }
        }
      }
    }
  }
`;

export const SET_VENUE_ACTIVE = gql`
  mutation SetVenueActive($id: ID!, $active: Boolean!) {
    setVenueActive(venue_doc_id: $id, active: $active) {
      id
      is_active
    }
  }
`;

export const DELETE_VENUE = gql`
  mutation DeleteVenue($id: ID!, $email: String!, $password: String!) {
    deleteVenue(venue_doc_id: $id, email: $email, password: $password)
  }
`;

export const STATUSES = ['', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'];

/** Status options for the table's select filter ('' All entry excluded). */
export const STATUS_OPTIONS = STATUSES.filter(Boolean).map((s) => ({ value: s, label: s }));
