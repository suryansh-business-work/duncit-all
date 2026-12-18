import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  MutationRemoveVenueStaffMemberArgs,
  MutationSaveVenueRegisterArgs,
  MutationSaveVenueStaffMemberArgs,
  MutationSetVenueStaffPinArgs,
  FoodTaxMode,
  VenuePosEventType,
  VenueSalesMethod,
} from '@duncit/gql-types';
import type { PosRegister, PosStaff } from '../pos/pos.types';

/** POS settings' own reads and writes (venuePos.schema.ts). Owner calls leave deviceSession out. */

const STAFF_FIELDS = gql`
  fragment WebPosStaffFields on VenueStaffMember {
    id
    name
    role
    active
    pin_set
    pin_locked_until
  }
`;

export const SAVE_STAFF: TypedDocumentNode<{ saveVenueStaffMember: PosStaff }, MutationSaveVenueStaffMemberArgs> = gql`
  mutation WebPosSaveStaff($venue_id: ID!, $input: SaveVenueStaffMemberInput!) {
    saveVenueStaffMember(venue_id: $venue_id, input: $input) {
      ...WebPosStaffFields
    }
  }
  ${STAFF_FIELDS}
`;

export const SET_STAFF_PIN: TypedDocumentNode<{ setVenueStaffPin: PosStaff }, MutationSetVenueStaffPinArgs> = gql`
  mutation WebPosSetStaffPin($venue_id: ID!, $input: SetVenueStaffPinInput!) {
    setVenueStaffPin(venue_id: $venue_id, input: $input) {
      ...WebPosStaffFields
    }
  }
  ${STAFF_FIELDS}
`;

export const REMOVE_STAFF: TypedDocumentNode<{ removeVenueStaffMember: PosStaff }, MutationRemoveVenueStaffMemberArgs> = gql`
  mutation WebPosRemoveStaff($venue_id: ID!, $staff_id: ID!) {
    removeVenueStaffMember(venue_id: $venue_id, staff_id: $staff_id) {
      ...WebPosStaffFields
    }
  }
  ${STAFF_FIELDS}
`;

/** Without open_shift_id: the server's answer after a save leaves it out, so the till's open state in the cache is kept. */
export const SAVE_REGISTER: TypedDocumentNode<{ saveVenueRegister: Omit<PosRegister, 'open_shift_id'> }, MutationSaveVenueRegisterArgs> = gql`
  mutation WebPosSaveRegister($venue_id: ID!, $input: SaveVenueRegisterInput!) {
    saveVenueRegister(venue_id: $venue_id, input: $input) {
      id
      name
      location
      active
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

export interface TodaySummary {
  total_paise: number;
  paid_orders: number;
  average_order_paise: number | null;
  vs_previous_pct: number | null;
  by_method: { method: VenueSalesMethod; paise: number; count: number }[];
  open_bills: number;
  held_bills: number;
  refunds_waiting: number;
}

export const TODAY_SUMMARY: TypedDocumentNode<{ venueTodaySummary: TodaySummary }, { venue_id: string }> = gql`
  query WebPosTodaySummary($venue_id: ID!) {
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
`;

/** One thing done at the counter (VenuePosEvent). */
export interface PosEvent {
  id: string;
  type: VenuePosEventType;
  actor: string;
  approved_by: string | null;
  order_no: string | null;
  amount_paise: number | null;
  created_at: string;
}

/** The counter's activity log, newest first. */
export const POS_EVENTS: TypedDocumentNode<{ venuePosEvents: PosEvent[] }, { venue_id: string; limit: number }> = gql`
  query WebPosEvents($venue_id: ID!, $limit: Int) {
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
`;

export interface PosMoneyRules {
  venue_id: string;
  currency_symbol: string;
  tax_mode: FoodTaxMode;
  gst_pct: number;
}

/** The venue's currency symbol, for the money these tabs show, and the GST its bills are priced with. */
export const POS_CURRENCY: TypedDocumentNode<{ venuePosMenu: PosMoneyRules }, { venue_id: string }> = gql`
  query WebPosCurrency($venue_id: ID!) {
    venuePosMenu(venue_id: $venue_id) {
      venue_id
      currency_symbol
      tax_mode
      gst_pct
    }
  }
`;
