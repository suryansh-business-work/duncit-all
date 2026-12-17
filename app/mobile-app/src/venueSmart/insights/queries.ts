import { gql } from '@/generated/graphql';

/** People in and out over a range, by hour, with the camera gaps that may make it short. */
export const VenueSmartFootfallDocument = gql(`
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
`);

/** How the tables were used over a range. */
export const VenueSmartFloorStatsDocument = gql(`
  query VenueSmartFloorStats($venue_id: ID!, $from: String!, $to: String!) {
    venueFloorStats(venue_id: $venue_id, from: $from, to: $to) {
      average_stay_minutes
      visits
      tables_in_use
      total_tables
    }
  }
`);
