import { gql, type TypedDocumentNode } from '@apollo/client';
import type { StudioEarningBar } from '@duncit/utils';

/*
  The studio dashboard's reads: the native studio apps' own operations and
  fields, so the same figures arrive here.
*/

type Bar = Pick<StudioEarningBar, 'start' | 'unit' | 'earning'>;
interface Section {
  total_earning: number;
  number_of_pods: number;
  trend: (Bar & { pods: number })[];
}
interface Currency {
  publicFinanceSettings: { currency_symbol: string };
}

export interface StudioEarningsVars {
  from: string;
  to: string;
  venue_id: string | null;
  venue: boolean;
  host: boolean;
  club: boolean;
}

/** One section of the partner dashboard: the venue (the picked one), the host or the club admin. */
export const STUDIO_EARNINGS: TypedDocumentNode<
  Currency & { partnerDashboard: Partial<Record<'venue' | 'host' | 'club', Section>> },
  StudioEarningsVars
> = gql`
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
  query StudioEarnings($from: String!, $to: String!, $venue_id: ID, $venue: Boolean!, $host: Boolean!, $club: Boolean!) {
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
`;

interface Range {
  from: string;
  to: string;
}

/** A brand's sales: what it keeps, what shoppers paid, orders and items. */
export const STUDIO_BRAND_EARNINGS: TypedDocumentNode<
  Currency & {
    partnerEcommStats: {
      net_earnings: number;
      gross_revenue: number;
      total_orders: number;
      total_items_sold: number;
      trend: (Bar & { orders: number })[];
    };
  },
  Range
> = gql`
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
`;

/** A venue's events: really conducted, still to start, and running now. */
export const STUDIO_VENUE_EVENTS: TypedDocumentNode<
  { venuePodsSummary: { events_conducted: number; upcoming: number; ongoing: number } },
  { venue_id: string }
> = gql`
  query StudioVenueEvents($venue_id: ID!) {
    venuePodsSummary(venue_id: $venue_id) {
      events_conducted
      upcoming
      ongoing
    }
  }
`;

/** A club admin's clubs over a period: only the four figures the dashboard shows. */
export const STUDIO_CLUB_KPIS: TypedDocumentNode<
  { clubAdminDashboard: { kpis: { total_pods: number; total_bookings: number; fill_rate: number; new_followers: number } } },
  Range
> = gql`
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
`;

/** How many of the brand's products there are, and how many are in stock now. */
export const STUDIO_BRAND_STOCK: TypedDocumentNode<{ availablePodProducts: { id: string; available_count: number }[] }> = gql`
  query StudioBrandStock {
    availablePodProducts {
      id
      available_count
    }
  }
`;
