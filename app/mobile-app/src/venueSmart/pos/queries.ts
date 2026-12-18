import { gql } from '@/generated/graphql';

/**
 * Venue Smart POS reads (venuePos.schema.ts). Each asks only for what its
 * screen shows. Every call goes through usePosRequest, which is the one place
 * a paired device's session will be added later.
 */

/** The tills and whether each has a shift open. */
export const VsPosRegistersDocument = gql(`
  query VsPosRegisters($venue_id: ID!) {
    venueRegisters(venue_id: $venue_id) {
      ...VsPosRegister
    }
  }

  fragment VsPosRegister on VenueRegister {
    id
    name
    location
    active
    open_shift_id
    settings {
      manager_approval
      barcode_scanner
      print_receipt_after_payment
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
`);

/** One shift with its takings, for the shift bar and Close shift. */
export const VsPosShiftDocument = gql(`
  query VsPosShift($id: ID!) {
    venueShift(id: $id) {
      ...VsPosShift
    }
  }

  fragment VsPosShift on VenueShift {
    id
    register_id
    register_name
    cashier_name
    status
    opening_cash_paise
    opened_at
    closed_at
    order_count
    pending_upi
    expected_cash_paise
    counted_cash_paise
    difference_paise
    unsynced_offline_at_close
    totals {
      upi_paise
      cash_paise
      card_paise
      total_paise
      cash_refunds_paise
    }
  }
`);

/** One tab of the bills list. Open and held bills are all listed; paid and cancelled ones from `since` (today when left out). */
export const VsPosBillsDocument = gql(`
  query VsPosBills(
    $venue_id: ID!
    $status: VenuePosOrderStatus
    $search: String
    $since: String
    $page_size: Int
  ) {
    venuePosOrders(
      venue_id: $venue_id
      status: $status
      search: $search
      since: $since
      page_size: $page_size
    ) {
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
`);

/** The menu a bill rings from. */
export const VsPosMenuDocument = gql(`
  query VsPosMenu($venue_id: ID!) {
    venuePosMenu(venue_id: $venue_id) {
      tax_mode
      gst_pct
      currency_symbol
      dishes {
        id
        name
        category
        image_url
        barcode
        price_paise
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
`);

/** One bill with what its screens show, and what its receipt prints. */
export const VsPosBillDocument = gql(`
  query VsPosBill($id: ID!) {
    venuePosOrder(id: $id) {
      ...VsPosBill
      paid_at
      receipt {
        venue_name
        venue_area
        register_name
        currency_symbol
      }
    }
  }
`);

/** The venue's counter and kitchen people (a PIN is never sent back). */
export const VsPosStaffDocument = gql(`
  query VsPosStaff($venue_id: ID!) {
    venueStaffMembers(venue_id: $venue_id) {
      ...VsPosStaffMember
    }
  }

  fragment VsPosStaffMember on VenueStaffMember {
    id
    name
    role
    active
    pin_set
    pin_locked_until
  }
`);

/** The tables a bill can sit at (only while Tables is on). */
export const VsPosTablesDocument = gql(`
  query VsPosTables($venue_id: ID!) {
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
`);

/** The bill every write answers with. */
export const VsPosBillFragment = gql(`
  fragment VsPosBill on VenuePosOrder {
    id
    order_no
    type
    table_id
    table_label
    register_id
    status
    version
    guests
    note
    lines {
      id
      dish_id
      name
      size
      modifiers {
        group
        name
      }
      note
      qty
      line_paise
      sent
      voided
      kot_id
    }
    subtotal_paise
    discount {
      kind
      value
      coupon_code
      reason
    }
    discount_paise
    tax_mode
    gst_pct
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
      tendered_paise
      change_paise
      qr_image_url
      failed_reason
      line_ids
    }
    refunds {
      id
      amount_paise
      reason
      method
      status
    }
    void_reason
  }
`);
