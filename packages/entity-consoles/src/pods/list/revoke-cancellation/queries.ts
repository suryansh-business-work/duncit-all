import { gql } from '@apollo/client';

/** What reopening would cost and whether it may go ahead — the same checks the
 * mutation refuses on. `$slot` is the replacement the admin picked, checked live. */
export const POD_REVOKE_PREVIEW = gql`
  query AdminPodRevokePreview($id: ID!, $slot: ID) {
    podRevokePreview(pod_doc_id: $id, venue_slot_id: $slot) {
      pod_id
      pod_title
      pod_date_time
      pod_end_date_time
      is_cancelled
      can_revoke
      blocked_reason
      blocked_reasons
      cancel_reason
      cancelled_at
      loss_total
      held_total
      currency_symbol
      refunds {
        payment_id
        user_id
        user_name
        user_email
        amount
        currency_symbol
        state
      }
      slot_state
      requires_replacement_slot
      replacement_error
      replacement_options {
        id
        start_at
        end_at
        price
        space_label
      }
      needs_venue_approval
      voided_booking_count
      paid_guests
      min_paid_guests
      next_cutoff_at
      auto_cancel_risk
      inventory_shortfalls {
        product_id
        product_name
      }
    }
  }
`;

export const REVOKE_POD_CANCELLATION = gql`
  mutation AdminRevokePodCancellation($id: ID!, $slot: ID) {
    revokePodCancellation(pod_doc_id: $id, venue_slot_id: $slot) {
      id
      is_active
      is_deleted
      deleted_at
      venue_approval_status
    }
  }
`;

/** One payer's cancellation refund, as the panel lists it. */
export interface PodRevokeRefund {
  payment_id: string;
  user_id: string | null;
  user_name: string;
  user_email: string;
  amount: number;
  currency_symbol: string;
  state: 'PAID' | 'HELD';
}

export type PodRevokeBlockedReason =
  | 'NOT_CANCELLED'
  | 'POD_DATE_PASSED'
  | 'REPLACEMENT_SLOT_REQUIRED'
  | 'REPLACEMENT_SLOT_INVALID'
  | 'INVENTORY_SHORT'
  | 'BELOW_MINIMUM_AFTER_CUTOFF';

export interface PodRevokeSlot {
  id: string;
  start_at: string;
  end_at: string;
  price: number;
  space_label: string;
}

export interface PodRevokePreview {
  pod_id: string;
  pod_title: string;
  pod_date_time: string | null;
  pod_end_date_time: string | null;
  is_cancelled: boolean;
  can_revoke: boolean;
  blocked_reason: PodRevokeBlockedReason | null;
  blocked_reasons: PodRevokeBlockedReason[];
  cancel_reason: string;
  cancelled_at: string | null;
  loss_total: number;
  held_total: number;
  currency_symbol: string;
  refunds: PodRevokeRefund[];
  slot_state: 'NONE' | 'HELD' | 'RECLAIMABLE' | 'TAKEN' | 'MISSING';
  requires_replacement_slot: boolean;
  replacement_error: string | null;
  replacement_options: PodRevokeSlot[];
  needs_venue_approval: boolean;
  voided_booking_count: number;
  paid_guests: number;
  min_paid_guests: number;
  next_cutoff_at: string | null;
  auto_cancel_risk: boolean;
  inventory_shortfalls: Array<{ product_id: string; product_name: string }>;
}
