import { gql, type TypedDocumentNode } from '@apollo/client';
import type { VenuePosOrderStatus } from '@duncit/gql-types';
import type { PosMenu, PosOrder, PosOrderList, PosRegister, PosShift, PosStaff, PosTable } from './pos.types';

/**
 * The counter's reads (venuePos.schema.ts). Owner calls leave `deviceSession`
 * out. Each asks only for what the pages show; the bill's fields are one
 * fragment every write answers with, so the screen always shows the server's
 * totals after a change.
 */

export const POS_ORDER_FIELDS = gql`
  fragment WebPosOrderFields on VenuePosOrder {
    id
    order_no
    type
    table_id
    table_label
    guests
    note
    status
    register_id
    lines {
      id
      dish_id
      name
      size
      modifiers {
        group
        name
        price_paise
      }
      note
      qty
      line_paise
      station
      kot_id
      sent
      voided
    }
    subtotal_paise
    discount {
      kind
      value
      coupon_code
      reason
    }
    discount_paise
    tax_paise
    total_paise
    paid_paise
    pending_paise
    due_paise
    refunded_paise
    refund_requested_paise
    payments {
      id
      method
      amount_paise
      status
      qr_image_url
      qr_close_by
      change_paise
      line_ids
    }
    refunds {
      id
      amount_paise
      reason
      method
      status
      requested_at
      reject_reason
    }
    version
    created_at
  }
`;

export const SHIFT_FIELDS = gql`
  fragment WebPosShiftFields on VenueShift {
    id
    register_id
    register_name
    cashier_name
    status
    opening_cash_paise
    opened_at
    closed_at
    order_count
    totals {
      upi_paise
      cash_paise
      card_paise
      total_paise
      cash_refunds_paise
    }
    pending_upi
    expected_cash_paise
    counted_cash_paise
    difference_paise
  }
`;

export const POS_REGISTERS: TypedDocumentNode<{ venueRegisters: PosRegister[] }, { venue_id: string }> = gql`
  query WebPosRegisters($venue_id: ID!) {
    venueRegisters(venue_id: $venue_id) {
      id
      name
      location
      active
      open_shift_id
      settings {
        manager_approval
        print_receipt_after_payment
        barcode_scanner
        receipt_printer {
          type
          width
          name
        }
        card_terminal {
          label
          paired
        }
      }
    }
  }
`;

export const POS_MENU: TypedDocumentNode<{ venuePosMenu: PosMenu }, { venue_id: string }> = gql`
  query WebPosMenu($venue_id: ID!) {
    venuePosMenu(venue_id: $venue_id) {
      venue_id
      currency_symbol
      dishes {
        id
        name
        category
        image_url
        barcode
        price_paise
        station
        available
        sold_out
        sizes {
          name
          price_paise
        }
        modifier_groups {
          name
          required
          choose
          options {
            name
            price_paise
          }
        }
      }
    }
  }
`;

export const POS_ORDERS: TypedDocumentNode<
  { venuePosOrders: PosOrderList },
  { venue_id: string; status: VenuePosOrderStatus; page_size: number; since?: string | null; search?: string }
> = gql`
  query WebPosOrders($venue_id: ID!, $status: VenuePosOrderStatus, $since: String, $search: String, $page_size: Int) {
    venuePosOrders(venue_id: $venue_id, status: $status, since: $since, search: $search, page_size: $page_size) {
      items {
        id
        order_no
        type
        table_label
        status
        total_paise
        due_paise
        created_at
      }
      total
      counts {
        open
        held
        paid
        void
      }
    }
  }
`;

export const POS_ORDER: TypedDocumentNode<{ venuePosOrder: PosOrder }, { id: string }> = gql`
  query WebPosOrder($id: ID!) {
    venuePosOrder(id: $id) {
      ...WebPosOrderFields
      paid_at
      receipt {
        venue_name
        venue_area
        register_name
        currency_symbol
      }
    }
  }
  ${POS_ORDER_FIELDS}
`;

export const POS_SHIFT: TypedDocumentNode<{ venueShift: PosShift }, { id: string }> = gql`
  query WebPosShift($id: ID!) {
    venueShift(id: $id) {
      ...WebPosShiftFields
    }
  }
  ${SHIFT_FIELDS}
`;

export const POS_SHIFTS: TypedDocumentNode<{ venueShifts: PosShift[] }, { venue_id: string; limit: number }> = gql`
  query WebPosShifts($venue_id: ID!, $limit: Int) {
    venueShifts(venue_id: $venue_id, limit: $limit) {
      ...WebPosShiftFields
    }
  }
  ${SHIFT_FIELDS}
`;

export const POS_STAFF: TypedDocumentNode<{ venueStaffMembers: PosStaff[] }, { venue_id: string }> = gql`
  query WebPosStaff($venue_id: ID!) {
    venueStaffMembers(venue_id: $venue_id) {
      id
      name
      role
      active
      pin_set
      pin_locked_until
    }
  }
`;

export const POS_TABLES: TypedDocumentNode<{ venueTables: { tables: PosTable[] } }, { venue_id: string }> = gql`
  query WebPosTables($venue_id: ID!) {
    venueTables(venue_id: $venue_id) {
      tables {
        id
        label
        floor
        seats
        status
        active
      }
    }
  }
`;
