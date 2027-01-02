import { gql } from '@apollo/client';
import type { PodParticipationFields } from '@duncit/utils';

export const MY_POD_MEMBERSHIPS = gql`
  query MyPodMembershipsForHistory {
    myPodMemberships {
      id
      status
      seats
      joined_at
      backed_out_at
      payment_id
      refund_status
      refund_payment_id
      referral_token
      source
      participation {
        joined_at
        attended
        attended_at
        attendance_recorded
        pod_cancelled_by
        pod_cancelled_at
        cancel_refund_status
        spot_cancelled_at
        backouts {
          backout_no
          status
          attempt_no
          seats
          seats_before
          refund_amount
          coins_refunded
          refund_status
          deduction_pct
          refund_processed_at
          created_at
          events {
            status
            at
          }
        }
      }
      pod {
        id
        pod_id
        club_slug
        pod_title
        pod_date_time
        pod_end_date_time
        pod_amount
        pod_type
        is_deleted
        no_of_spots
        locality
        zone_name
        pod_images_and_videos {
          url
          type
        }
        club {
          id
          category_id
          super_category_id
        }
      }
    }
  }
`;

/** Super + Category tree for the Pod History filter (For You / For Your Pet → Sports …). */
export const POD_HISTORY_CATEGORIES = gql`
  query PodHistoryCategories {
    categories {
      id
      name
      level
      parent_id
    }
  }
`;

/**
 * How many Backout attempts this booking has left, from the same membership
 * state the backout mutation itself guards on.
 *
 * Asked here rather than counted from `participation.backouts`: the server
 * counts every request this user raised on this POD, and re-booking a pod after
 * a replacement took the seat starts a fresh membership whose own list is empty.
 */
export const POD_HISTORY_BACKOUT_STATE = gql`
  query PodHistoryBackoutState($pod_doc_id: ID!) {
    podMembershipState(pod_doc_id: $pod_doc_id) {
      pod_id
      backout_attempts_used
      backout_attempts_max
      spot_cancels_used
      spot_cancels_max
    }
  }
`;

export const BACKOUT_POD_HISTORY = gql`
  mutation BackoutPodFromHistory($pod_doc_id: ID!, $seats: Int) {
    backoutPod(pod_doc_id: $pod_doc_id, seats: $seats) {
      id
      status
      seats
      backed_out_at
      refund_status
      refund_payment_id
      referral_token
    }
  }
`;

/** Cancel the spot — a FREE pod's only way out (no backout, no refund). */
export const CANCEL_FREE_SPOT_HISTORY = gql`
  mutation CancelFreeSpotFromHistory($pod_doc_id: ID!) {
    cancelFreeSpot(pod_doc_id: $pod_doc_id) {
      id
      status
      seats
    }
  }
`;

export const REJOIN_POD = gql`
  mutation RejoinPodFromHistory($pod_doc_id: ID!) {
    rejoinPod(pod_doc_id: $pod_doc_id) {
      id
      status
      seats
      backed_out_at
      refund_status
      refund_payment_id
      referral_token
    }
  }
`;

export const POD_HISTORY_INVOICE_PDF = gql`
  query PodHistoryInvoicePdf($id: ID!) {
    paymentInvoicePdfBase64(payment_doc_id: $id)
  }
`;

export const POD_HISTORY_TICKET_FOR_POD = gql`
  query PodHistoryTicketForPod($podId: ID!) {
    myEventTicketForPod(pod_doc_id: $podId) {
      id
      ticket_code
    }
  }
`;

export const POD_HISTORY_TICKET_PDF = gql`
  query PodHistoryTicketPdf($id: ID!) {
    eventTicketPdfBase64(ticket_doc_id: $id)
  }
`;

/** The door ticket as the booking page draws it: where to go and the code to show. */
export const POD_HISTORY_BOOKING_TICKET = gql`
  query PodHistoryBookingTicket($podId: ID!) {
    myEventTicketForPod(pod_doc_id: $podId) {
      id
      seats
      venue_name
      venue_address
      qr_token_image
    }
  }
`;

/** What was actually paid for a booking, as the server recorded it. */
export const POD_HISTORY_PAYMENT = gql`
  query PodHistoryPayment($id: ID!) {
    myPayment(payment_doc_id: $id) {
      id
      total
      coupon_discount
      coins_redeemed
      currency_symbol
    }
  }
`;

export interface BookingTicket {
  id: string;
  seats: number;
  venue_name?: string | null;
  venue_address?: string | null;
  qr_token_image: string;
}

export interface BookingPayment {
  id: string;
  total: number;
  coupon_discount: number;
  coins_redeemed: number;
  currency_symbol: string;
}

export interface PodHistoryItem {
  id: string;
  pod_id?: string | null;
  status: 'JOINED' | 'BACKOUT_IN_PROCESS' | 'BACKED_OUT';
  /** Seats this booking holds — one ticket admits this many. */
  seats: number;
  joined_at: string;
  backed_out_at?: string | null;
  payment_id?: string | null;
  refund_status: 'NONE' | 'PENDING' | 'PROCESSED' | 'NOT_ELIGIBLE';
  refund_payment_id?: string | null;
  /**
   * Backouts, attendance and cancellation in one object — the timeline and the
   * action gates both read it, and nothing else does.
   */
  participation?: PodParticipationFields | null;
  referral_token?: string | null;
  source: string;
  pod?: {
    id: string;
    pod_id: string;
    club_slug?: string | null;
    pod_title: string;
    pod_date_time: string;
    pod_end_date_time?: string | null;
    pod_amount: number;
    pod_type: string;
    is_deleted?: boolean | null;
    no_of_spots?: number | null;
    locality?: string | null;
    zone_name?: string;
    pod_images_and_videos: Array<{ url: string; type: string }>;
    club?: {
      id: string;
      category_id?: string | null;
      super_category_id?: string | null;
    } | null;
  } | null;
}

export type CategoryLevel = 'SUPER' | 'CATEGORY' | 'SUB';

export interface PodHistoryCategory {
  id: string;
  name: string;
  level: CategoryLevel;
  parent_id?: string | null;
}
