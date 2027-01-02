/**
 * What a guest is told before paying for a pod or a pod shop order: who hosts
 * and supplies, through whom they book, and what they get back when plans
 * change. mWeb and the app read the same document and word it with
 * `bookingTermsCopy` from @duncit/i18n; the server keeps the same terms on the
 * payment, so what was shown can be proven later.
 */
export interface BookingSupplier {
  brand_id: string;
  brand_name: string;
  legal_name: string;
  address: string;
  gstin: string;
}

export interface BookingTerms {
  host_names: string[];
  venue_name: string;
  venue_address: string;
  booked_through: string;
  booked_through_address: string;
  support_email: string;
  support_phone: string;
  refund_days: number;
  backout_deduction_pct: number;
  min_paid_guests: number;
  /** ISO time the minimum is checked at, null without one. */
  min_guests_checked_at: string | null;
  suppliers: BookingSupplier[];
}

export const BOOKING_TERMS_SDL = `
  query BookingTerms($podId: ID, $productIds: [ID!]) {
    bookingTerms(pod_id: $podId, product_ids: $productIds) {
      host_names
      venue_name
      venue_address
      booked_through
      booked_through_address
      support_email
      support_phone
      refund_days
      backout_deduction_pct
      min_paid_guests
      min_guests_checked_at
      suppliers {
        brand_id
        brand_name
        legal_name
        address
        gstin
      }
    }
  }
`;

/** Who a food guest is buying from, read before paying. Blank fields were never filled in. */
export interface FoodSellerTerms {
  venue_name: string;
  venue_address: string;
  venue_gstin: string;
  venue_fssai: string;
  booked_through: string;
  booked_through_address: string;
  support_email: string;
  support_phone: string;
}

export const FOOD_SELLER_TERMS_SDL = `
  query FoodSellerTerms($venueId: ID!) {
    foodSellerTerms(venue_id: $venueId) {
      venue_name
      venue_address
      venue_gstin
      venue_fssai
      booked_through
      booked_through_address
      support_email
      support_phone
    }
  }
`;

/** The policy the terms card links to. */
export const REFUND_POLICY_SLUG = 'refund-cancellation-policy';

/** What one spot gives back once somebody takes it: its price less the deduction, to the paisa. */
export function backoutRefundPerSpot(price: number, deductionPct: number): number {
  const kept = Math.min(100, Math.max(0, deductionPct));
  return Math.round(price * (100 - kept)) / 100;
}
