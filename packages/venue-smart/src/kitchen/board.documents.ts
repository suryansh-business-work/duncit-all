import { gql, type TypedDocumentNode } from '@apollo/client';
import type { VenueFoodStation, VenueKotStatus, VenueOrdersBoardSource, VenuePosOrderType } from '@duncit/gql-types';

/** One card on the kitchen board: a counter ticket (moves here) or a guest's QR order (read only here). */
export interface BoardCard {
  id: string;
  source: VenueOrdersBoardSource;
  title: string;
  order_type: VenuePosOrderType | null;
  table_label: string | null;
  station: VenueFoodStation | null;
  status: VenueKotStatus;
  age_seconds: number;
  movable: boolean;
  /** For the kitchen, about the whole order; null for a guest's QR order. */
  note: string | null;
  lines: { name: string; size: string | null; modifiers: string[]; note: string | null; qty: number }[];
}

export interface OrdersBoard {
  cards: BoardCard[];
  counts: { active: number; ready: number; served: number };
  oldest_active_seconds: number | null;
}

/** The owner's board (venuePos.schema.ts venueOrdersBoard): owner calls leave deviceSession out. */
export const ORDERS_BOARD: TypedDocumentNode<{ venueOrdersBoard: OrdersBoard }, { venue_id: string }> = gql`
  query WebKitchenBoard($venue_id: ID!) {
    venueOrdersBoard(venue_id: $venue_id) {
      cards {
        id
        source
        title
        order_type
        table_label
        station
        status
        age_seconds
        movable
        note
        lines {
          name
          size
          modifiers
          note
          qty
        }
      }
      counts {
        active
        ready
        served
      }
      oldest_active_seconds
    }
  }
`;

/** A ticket one step forward: NEW, PREPARING, READY, SERVED — never back. */
export const SET_KOT_STATUS: TypedDocumentNode<
  { setVenueKotStatus: { id: string; status: VenueKotStatus } },
  { kot_id: string; status: VenueKotStatus }
> = gql`
  mutation WebKitchenSetKotStatus($kot_id: ID!, $status: VenueKotStatus!) {
    setVenueKotStatus(kot_id: $kot_id, status: $status) {
      id
      status
    }
  }
`;

/** The step after this one; none after Served. */
export const NEXT_STATUS: Readonly<Record<VenueKotStatus, VenueKotStatus | null>> = {
  NEW: 'PREPARING',
  PREPARING: 'READY',
  READY: 'SERVED',
  SERVED: null,
};

export type BoardTab = 'active' | 'ready' | 'served';

/** Which tab a card sits in: cooking (new and preparing), ready, served today. */
export const tabOf = (status: VenueKotStatus): BoardTab => {
  if (status === 'READY') return 'ready';
  if (status === 'SERVED') return 'served';
  return 'active';
};

export type StationFilter = 'ALL' | VenueFoodStation;

/** A ticket shows under its own station; a guest's QR order has none, so it shows under every one. */
export const onStation = (card: BoardCard, station: StationFilter): boolean =>
  station === 'ALL' || card.station === null || card.station === station;

/** Whole minutes a card has waited. */
export const minutesOf = (seconds: number): number => Math.floor(seconds / 60);
