import { gql, type TypedDocumentNode } from '@apollo/client';
import type { QueryVenueFloorStatsArgs, QueryVenueFootfallArgs, VenueFloorStats, VenueFootfall, VenueFootfallHour, VenueStreamGap } from '@duncit/gql-types';

/**
 * Venue Smart's report reads, the Venue Studio app's operations and fields:
 * people in and out by hour with the camera gaps that may make it short, and
 * how the tables were used. Owner calls send no device session.
 */

export type Footfall = Pick<VenueFootfall, 'total_in' | 'total_out' | 'inside_now' | 'stale'> & {
  hourly: Pick<VenueFootfallHour, 'local_hour' | 'in'>[];
  peak_hour?: Pick<VenueFootfallHour, 'hour' | 'in'> | null;
  gaps: Pick<VenueStreamGap, 'from' | 'to'>[];
};

export type FloorStats = Pick<VenueFloorStats, 'average_stay_minutes' | 'visits' | 'tables_in_use' | 'total_tables'>;

export const WEB_FOOTFALL: TypedDocumentNode<{ venueFootfall: Footfall }, Omit<QueryVenueFootfallArgs, 'deviceSession' | 'source_id'>> = gql`
  query VenueSmartFootfall($venue_id: ID!, $from: String!, $to: String!, $tz: String) {
    venueFootfall(venue_id: $venue_id, from: $from, to: $to, tz: $tz) {
      total_in
      total_out
      inside_now
      hourly {
        local_hour
        in
      }
      peak_hour {
        hour
        in
      }
      gaps {
        from
        to
      }
      stale
    }
  }
`;

export const WEB_FLOOR_STATS: TypedDocumentNode<{ venueFloorStats: FloorStats }, Omit<QueryVenueFloorStatsArgs, 'deviceSession'>> = gql`
  query VenueSmartFloorStats($venue_id: ID!, $from: String!, $to: String!) {
    venueFloorStats(venue_id: $venue_id, from: $from, to: $to) {
      average_stay_minutes
      visits
      tables_in_use
      total_tables
    }
  }
`;
