import { gql } from '@apollo/client';
import { POD_PICKER_PRODUCT_FIELDS } from '@duncit/pod-product-picker';
import type { PodVisibilityFields } from '../../shared/visibility/queries';

export const PODS = gql`
  query Pods($filter: PodFilterInput) {
    pods(filter: $filter) {
      id
      pod_id
      pod_title
      pod_hosts_id
      location_id
      venue_id
      club_id
      pod_mode
      meeting_platform
      meeting_url
      meeting_notes
      pod_hashtag
      pod_images_and_videos {
        url
        type
      }
      reel_url
      pod_hits
      pod_attendees
      seats_taken
      min_people
      min_people_source
      attendance { attended_seats booked_seats recorded }
      pod_description
      pod_date_time
      pod_end_date_time
      pod_type
      pod_amount
      pod_occurrence
      no_of_spots
      pod_info
      what_this_pod_offers
      available_perks
      payment_terms
      place_charges {
        label
        amount
        note
        is_mandatory
      }
      products_enabled
      product_requests {
        product_id
        product_name
        unit_cost
        quantity
        total_cost
      }
      product_cost_total
      is_active
      completed_at
      zone_name
    }
  }
`;
/** Row shape used by the pods table and the deep-link edit fetch. */
export interface PodRow extends PodVisibilityFields {
  id: string;
  pod_id: string;
  pod_title: string;
  club_id: string;
  venue_id?: string | null;
  location_id?: string | null;
  pod_mode: string;
  meeting_platform?: string | null;
  pod_images_and_videos?: { url: string; type: string }[] | null;
  pod_hits: number;
  pod_attendees?: string[] | null;
  /** Seats held — attendees plus every extra seat a multi-seat booking bought. */
  seats_taken?: number | null;
  /** The fewest people this pod needs: the highest of its activity's, its venue's
   * and its own paid-guest floor (host included). 0 = none. Server-computed. */
  min_people?: number | null;
  /** Which of the three set `min_people`. */
  min_people_source?: 'ACTIVITY' | 'VENUE' | 'POD' | null;
  /** Seats scanned in at the door — what a completed pod settles on. */
  attendance?: { attended_seats: number; booked_seats: number; recorded: boolean } | null;
  pod_date_time?: string | null;
  pod_type: string;
  pod_amount: number;
  no_of_spots?: number | null;
  product_requests?: { product_id: string; product_name: string; quantity: number }[] | null;
  product_cost_total?: number | null;
  is_active: boolean;
  completed_at?: string | null;
  created_at?: string | null;
  /** Cancelled (soft-deleted) — only listed when "Include cancelled" is on. */
  is_deleted?: boolean | null;
  venue_approval_status?: string | null;
  venue_slot_id?: string | null;
  /** Set when the pod is at the host's own venue, reviewed by Duncit rather than a venue. */
  host_venue?: { name: string } | null;
  /** The auto-cancel sweep's standing verdict; null is "no risk". Tints the row red. */
  cancellation_risk?: { at_risk: boolean; shortfall: number; spots_needed?: number | null } | null;
}

/** Same selection as PODS rows (+ created_at for the table's Created filter),
 * so table rows can feed the edit dialogs without a second fetch. */
const POD_ROW_FIELDS = gql`
  fragment PodRowFields on Pod {
    id
    pod_id
    pod_title
    pod_hosts_id
    location_id
    venue_id
    venue_slot_id
    venue_approval_status
    host_venue { name }
    is_deleted
    is_hidden
    hidden_by_club
    hidden_reason
    club_hidden_reason
    cancellation_risk { at_risk shortfall spots_needed }
    club_id
    pod_mode
    meeting_platform
    meeting_url
    meeting_notes
    pod_hashtag
    pod_images_and_videos {
      url
      type
    }
    reel_url
    pod_hits
    pod_attendees
    seats_taken
    min_people
    min_people_source
    attendance { attended_seats booked_seats recorded }
    pod_description
    pod_date_time
    pod_end_date_time
    pod_type
    pod_amount
    pod_occurrence
    no_of_spots
    pod_info
    what_this_pod_offers
    available_perks
    payment_terms
    place_charges {
      label
      amount
      note
      is_mandatory
    }
    products_enabled
    product_requests {
      product_id
      product_name
      unit_cost
      quantity
      total_cost
    }
    product_cost_total
    is_active
    completed_at
    created_at
    zone_name
  }
`;

export const PODS_TABLE = gql`
  query PodsTable(
    $query: TableQueryInput
    $include_deleted: Boolean
    $lifecycle: PodLifecycle
  ) {
    podsTable(query: $query, include_deleted: $include_deleted, lifecycle: $lifecycle) {
      total
      rows {
        ...PodRowFields
      }
    }
  }
  ${POD_ROW_FIELDS}
`;

/** Single-pod fetch for the /pods/<id>/edit page (rows are paged now).
 * include_deleted so a cancelled pod stays editable from its details page. */
export const POD_FOR_EDIT = gql`
  query PodForEdit($id: ID!) {
    pod(pod_doc_id: $id, include_deleted: true) {
      ...PodRowFields
    }
  }
  ${POD_ROW_FIELDS}
`;

export const CLUBS = gql`
  query AllClubs {
    clubs {
      id
      club_id
      club_name
      super_category_id
      category_id
      # The Club filter names each club with where it runs (locality, city).
      location_id
      locality
      matched_venues {
        id
      }
    }
  }
`;
export const FINANCE_FOR_PODS = gql`
  query FinanceForPods {
    publicFinanceSettings {
      platform_fee_pct
      gst_pct
      currency_symbol
    }
  }
`;
export const LOCATIONS = gql`
  query AllLocations {
    locations {
      id
      location_id
      location_name
      city
      state
      location_zones {
        zone_name
      }
    }
  }
`;
export const APPROVED_VENUES = gql`
  query ApprovedVenuesForPods {
    venues(status: APPROVED) {
      id
      venue_name
      address_line1
      address_line2
      country
      city
      state
      locality
      postal_code
      lat
      lng
    }
  }
`;
export const INVENTORY_PRODUCTS = gql`
  query InventoryProductsForPods {
    inventoryProducts(activeOnly: true) {
      ...PodPickerProductFields
      inventory_count
      requested_count
      is_active
      listing_review_status
      listing_submitted_by_name
    }
  }
  ${POD_PICKER_PRODUCT_FIELDS}
`;
export const USERS = gql`
  query AllUsersForPods {
    users {
      user_id
      full_name
      email
    }
  }
`;
/** Host-column options. Only an approved host may be assigned to a pod — the
 * same population `clubAdminHostSearch` serves the Club Admin pod form. */
export const APPROVED_HOSTS = gql`
  query ApprovedHostsForPods {
    hosts(status: APPROVED) {
      user_id
      full_name
      email
    }
  }
`;
export const CREATE = gql`
  mutation CreatePod($input: CreatePodInput!) {
    createPod(input: $input) {
      id
    }
  }
`;
export const UPDATE = gql`
  mutation UpdatePod($id: ID!, $input: UpdatePodInput!) {
    updatePod(pod_doc_id: $id, input: $input) {
      id
    }
  }
`;
export const DELETE = gql`
  mutation DeletePod($id: ID!) {
    deletePod(pod_doc_id: $id)
  }
`;
export const COMPLETE_POD_SETTLEMENT = gql`
  mutation AdminCompletePodSettlement($input: CompletePodInput!) {
    completePodSettlement(input: $input) {
      settlement {
        is_free
        currency_symbol
      }
      releases {
        id
        release_id
        kind
        status
        amount_requested
      }
    }
  }
`;

export const POD_SETTLEMENT_PREVIEW = gql`
  query AdminPodSettlementPreview(
    $pod_id: ID!
    $venue_bill_amount: Float!
    $host_user_id: ID
    $venue_extra_amount: Float
    $venue_pax: Int
    $overtime_hours: Float
  ) {
    podSettlementPreview(
      pod_id: $pod_id
      venue_bill_amount: $venue_bill_amount
      host_user_id: $host_user_id
      venue_extra_amount: $venue_extra_amount
      venue_pax: $venue_pax
      overtime_hours: $overtime_hours
    ) {
      is_free
      currency_symbol
      collected_total
      has_venue
      attended_seats
      booked_seats
      venue_bill
      venue_slot_price
      include_slot_price
      venue_extra_amount
      venue_min_guests
      venue_pax
      venue_agreed_model
      venue_agreed_rate
      venue_commission_inclusive
      waterfall {
        version
        amount
        gst_pct
        gst_amount
        net_amount
        platform_fee_pct
        platform_fee_amount
        pool_amount
        club_admin_pct
        club_admin_amount
        venue_amount
        venue_commission_pct
        venue_commission_amount
        venue_receives
        host_amount
        host_commission_pct
        host_commission_amount
        host_receives
        duncit_revenue
        host_earn_pct
      }
    }
  }
`;
