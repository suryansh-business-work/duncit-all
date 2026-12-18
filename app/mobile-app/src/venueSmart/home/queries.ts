import { gql } from '@/generated/graphql';

/**
 * Venue Smart on the Venue Studio home, in one request: today's sales, orders
 * in progress, tables to clean and the cameras. Each part is asked for only
 * while its feature is on.
 */
export const VenueSmartHomeDocument = gql(`
  query VenueSmartHome(
    $venue_id: ID!
    $sales: Boolean!
    $orders: Boolean!
    $tables: Boolean!
    $cameras: Boolean!
  ) {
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
`);
