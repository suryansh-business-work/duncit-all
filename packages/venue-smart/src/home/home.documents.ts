import { gql, type TypedDocumentNode } from '@apollo/client';
import type { VenueCameraSource, VenueOrdersBoardCounts, VenueTableCounts, VenueTodaySummary } from '@duncit/gql-types';

export type TodaySales = Pick<VenueTodaySummary, 'total_paise' | 'paid_orders' | 'average_order_paise' | 'vs_previous_pct'>;

export interface SmartHomeData {
  venueTodaySummary?: TodaySales | null;
  venueOrdersBoard?: { counts: Pick<VenueOrdersBoardCounts, 'active' | 'ready'> } | null;
  venueTables?: { counts: Pick<VenueTableCounts, 'cleaning'> } | null;
  venueCameraSources?: { sources: Pick<VenueCameraSource, 'id' | 'status'>[] } | null;
}

export interface SmartHomeVars {
  venue_id: string;
  sales: boolean;
  orders: boolean;
  tables: boolean;
  cameras: boolean;
}

/**
 * Venue Smart on the Venue Studio home, in one request, the native apps' own:
 * today's sales, orders in progress, tables to clean and the cameras. Each
 * part is asked for only while its feature is on.
 */
export const WEB_SMART_HOME: TypedDocumentNode<SmartHomeData, SmartHomeVars> = gql`
  query VenueSmartHome($venue_id: ID!, $sales: Boolean!, $orders: Boolean!, $tables: Boolean!, $cameras: Boolean!) {
    venueTodaySummary(venue_id: $venue_id) @include(if: $sales) {
      total_paise
      paid_orders
      average_order_paise
      vs_previous_pct
    }
    venueOrdersBoard(venue_id: $venue_id) @include(if: $orders) {
      counts {
        active
        ready
      }
    }
    venueTables(venue_id: $venue_id) @include(if: $tables) {
      counts {
        cleaning
      }
    }
    venueCameraSources(venue_id: $venue_id) @include(if: $cameras) {
      sources {
        id
        status
      }
    }
  }
`;
