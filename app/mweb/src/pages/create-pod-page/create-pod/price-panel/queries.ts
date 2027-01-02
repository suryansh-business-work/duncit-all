import { gql } from '@apollo/client';
import type { PodViabilityVerdict } from '@duncit/utils';

/** Server-side potential-earnings waterfall. The server bills payable spots
 * (total − 1, the host's own seat is free) — no money math happens here. A
 * venue offer also sends its money at the venue's minimum guests (`min_spots`,
 * `offerEarningsArgs`), and the answer carries the take-home there too; its
 * model and hours (`venue_offer_model`, `venue_hours`) hold it to the venue's
 * minimum business. `viable` is the create guard's own verdict, at every spot. */
export const POTENTIAL_POD_EARNINGS = gql`
  query PotentialPodEarnings(
    $pod_amount: Float!
    $no_of_spots: Int!
    $venue_id: ID
    $venue_amount: Float
    $venue_commission_on_top: Float
    $min_spots: Int
    $venue_amount_at_min: Float
    $venue_commission_on_top_at_min: Float
    $venue_offer_model: VenueOfferModel
    $venue_hours: Float
    $own_venue: Boolean
  ) {
    potentialPodEarnings(
      pod_amount: $pod_amount
      no_of_spots: $no_of_spots
      venue_id: $venue_id
      venue_amount: $venue_amount
      venue_commission_on_top: $venue_commission_on_top
      min_spots: $min_spots
      venue_amount_at_min: $venue_amount_at_min
      venue_commission_on_top_at_min: $venue_commission_on_top_at_min
      venue_offer_model: $venue_offer_model
      venue_hours: $venue_hours
      own_venue: $own_venue
    ) {
      total_spots
      payable_spots
      viable
      viability_reason
      minimum_viable_ticket_price
      venue_min_business
      commission_saving
      commission_offers {
        offer_id
        name
      }
      minimum {
        total_spots
        waterfall {
          host_receives
        }
      }
      waterfall {
        amount
        gst_pct
        gst_amount
        net_amount
        platform_fee_pct
        platform_fee_amount
        pool_amount
        club_admin_pct
        club_admin_amount
        venue_amount
        venue_commission_pct
        venue_commission_amount
        venue_receives
        host_amount
        host_commission_pct
        host_commission_amount
        host_receives
        host_earn_pct
      }
    }
  }
`;

/** ₹x99 ticket-price ladder for the Step-4 "Suggested Ticket Prices" modal.
 * Same inputs as the earnings projection minus the price the host is choosing —
 * the server returns only candidates that pay the host something. */
export const SUGGESTED_TICKET_PRICES = gql`
  query SuggestedTicketPrices($no_of_spots: Int!, $venue_id: ID, $venue_amount: Float, $own_venue: Boolean) {
    suggestedTicketPrices(no_of_spots: $no_of_spots, venue_id: $venue_id, venue_amount: $venue_amount, own_venue: $own_venue) {
      price
      host_receives
    }
  }
`;

/** The waterfall shape the shared statement builder consumes (server rupees). */
export type { EarningsWaterfall } from '@duncit/utils';

export interface EarningsProjection extends PodViabilityVerdict {
  total_spots: number;
  payable_spots: number;
  waterfall: import('@duncit/utils').EarningsWaterfall;
  /** The take-home at the venue's minimum guests; null when no minimum was asked. */
  minimum?: { total_spots: number; waterfall: { host_receives: number } } | null;
  /** The Loyalty commission offers the pod would be created with, and what the host gains by them. */
  commission_offers?: { offer_id: string; name: string }[] | null;
  commission_saving?: number | null;
}

export interface SuggestedTicketPrice {
  price: number;
  host_receives: number;
}
