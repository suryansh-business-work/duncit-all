import { gql } from '@/generated/graphql';

/** The plan a venue is on, and which features are switched on at all. No price: the apps sell no plan. */
export const VenueSmartPlanDocument = gql(`
  query VenueSmartPlan($venue_id: ID!) {
    venuePlanStatus(venue_id: $venue_id) {
      venue_id
      plan
      status
      features
      ends_at
      days_left
      last_plan
      requested_plan
      payment_pending
    }
    venuePlans {
      plan
      live_features
    }
  }
`);
