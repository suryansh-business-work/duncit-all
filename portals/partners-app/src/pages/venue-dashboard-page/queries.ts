import { gql, type TypedDocumentNode } from '@apollo/client';

/** Answers the `VenueOwnerStats` shape in @duncit/utils, which also decides the tiles. */
export const VENUE_OWNER_STATS = gql`
  query VenueOwnerStats($venue_id: ID) {
    venueOwnerStats(venue_id: $venue_id) {
      total_venues
      approved_venues
      total_capacity
      potential_earning
      booked_earning
      upcoming_slots
      booked_slots
      pending_requests
    }
  }
`;

/** What the event cards print: the same server roll-up Venue Studio reads. */
export interface VenueEventFigures {
  events_conducted: number;
  upcoming: number;
  ongoing: number;
}

export const VENUE_EVENT_FIGURES: TypedDocumentNode<
  { venuePodsSummary: VenueEventFigures },
  { venue_id: string | null }
> = gql`
  query VenueEventFigures($venue_id: ID) {
    venuePodsSummary(venue_id: $venue_id) {
      events_conducted
      upcoming
      ongoing
    }
  }
`;
