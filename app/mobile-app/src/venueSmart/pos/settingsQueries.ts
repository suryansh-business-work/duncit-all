import { gql } from '@/generated/graphql';

/** POS settings reads: the same ones the web counter's POS settings make. */

/** The venue's latest shifts, newest first. */
export const VsPosShiftsDocument = gql(`
  query VsPosShifts($venue_id: ID!, $limit: Int) {
    venueShifts(venue_id: $venue_id, limit: $limit) {
      ...VsPosShift
    }
  }
`);

/** Today's sales so far, with the bills still open and the refunds waiting. */
export const VsPosTodayDocument = gql(`
  query VsPosToday($venue_id: ID!) {
    venueTodaySummary(venue_id: $venue_id) {
      total_paise
      paid_orders
      average_order_paise
      vs_previous_pct
      by_method {
        method
        paise
        count
      }
      open_bills
      held_bills
      refunds_waiting
    }
  }
`);

/** The counter's activity log, newest first. */
export const VsPosEventsDocument = gql(`
  query VsPosEvents($venue_id: ID!, $limit: Int) {
    venuePosEvents(venue_id: $venue_id, limit: $limit) {
      id
      type
      actor
      approved_by
      order_no
      amount_paise
      created_at
    }
  }
`);

/** How the venue taxes its counter bills (set in its food menu). */
export const VsPosTaxDocument = gql(`
  query VsPosTax($venue_id: ID!) {
    venuePosMenu(venue_id: $venue_id) {
      tax_mode
      gst_pct
    }
  }
`);
