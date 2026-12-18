import { gql } from '@/generated/graphql';

/**
 * Venue Smart's Orders board (venuePos.schema.ts): the guests' QR food orders
 * and the counter's kitchen tickets on one board, and a ticket's next step.
 * Each asks only for what the board shows. The deviceSession argument is left
 * out here: ordersApi.ts is the one place that decides it.
 */
export const VenueSmartOrdersBoardDocument = gql(`
  query VenueSmartOrdersBoard($venue_id: ID!, $deviceSession: String) {
    venueOrdersBoard(venue_id: $venue_id, deviceSession: $deviceSession) {
      cards {
        id
        source
        title
        order_type
        table_label
        station
        status
        placed_at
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
    }
  }
`);

export const SetVenueSmartKotStatusDocument = gql(`
  mutation SetVenueSmartKotStatus($kot_id: ID!, $status: VenueKotStatus!, $deviceSession: String) {
    setVenueKotStatus(kot_id: $kot_id, status: $status, deviceSession: $deviceSession) {
      id
      status
    }
  }
`);
