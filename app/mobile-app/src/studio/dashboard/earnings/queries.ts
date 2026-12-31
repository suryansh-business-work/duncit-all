import { gql } from '@/generated/graphql';

/**
 * A studio's earnings over a period, one section of the Partner console's
 * dashboard (partnerDashboard): the venue (narrowed to the picked venue), the
 * host or the club admin. Each app asks for its own section only.
 */
export const StudioEarningsDocument = gql(`
  query StudioEarnings(
    $from: String!
    $to: String!
    $venue_id: ID
    $venue: Boolean!
    $host: Boolean!
    $club: Boolean!
  ) {
    publicFinanceSettings {
      currency_symbol
    }
    partnerDashboard(from: $from, to: $to, venue_id: $venue_id) {
      venue @include(if: $venue) {
        ...StudioEarningSection
      }
      host @include(if: $host) {
        ...StudioEarningSection
      }
      club @include(if: $club) {
        ...StudioEarningSection
      }
    }
  }

  fragment StudioEarningSection on PartnerDashboardMetrics {
    total_earning
    number_of_pods
    trend {
      start
      unit
      earning
      pods
    }
  }
`);

/**
 * A venue's events: really conducted, still to start, and running now. The one
 * server roll-up the mobile site, the member app and the Partner console read.
 */
export const StudioVenueEventsDocument = gql(`
  query StudioVenueEvents($venue_id: ID!) {
    venuePodsSummary(venue_id: $venue_id) {
      events_conducted
      upcoming
      ongoing
    }
  }
`);

/** A brand's sales over a period: what it keeps (net), what shoppers paid, orders and items. */
export const StudioBrandEarningsDocument = gql(`
  query StudioBrandEarnings($from: String!, $to: String!) {
    publicFinanceSettings {
      currency_symbol
    }
    partnerEcommStats(from: $from, to: $to) {
      net_earnings
      gross_revenue
      total_orders
      total_items_sold
      trend {
        start
        unit
        earning
        orders
      }
    }
  }
`);

/** A club admin's clubs over a period: only the four figures the dashboard shows. */
export const StudioClubKpisDocument = gql(`
  query StudioClubKpis($from: String, $to: String) {
    clubAdminDashboard(from: $from, to: $to) {
      kpis {
        total_pods
        total_bookings
        fill_rate
        new_followers
      }
    }
  }
`);
