/**
 * Commission offers — the host's and the venue owner's side: the offers they
 * hold, and the ones a pod carries. Kept apart from the Loyalty console's fields
 * (commissionOffer.admin.schema.ts): these are filed under the Pods MCP
 * category, the console ones under Loyalty.
 */
export const commissionOfferTypeDefs = /* GraphQL */ `
  "A Duncit charge a commission offer can reduce."
  enum CommissionComponent {
    "Duncit's platform fee on the net ticket money."
    PLATFORM_FEE
    "Duncit's commission on what the host is left with."
    HOST_COMMISSION
    "Duncit's commission on what the venue is paid."
    VENUE_COMMISSION
    "The club admin's cut, taken with Duncit's revenue."
    CLUB_ADMIN
  }

  "Who a commission offer was given to."
  enum CommissionOfferKind {
    HOST
    VENUE
  }

  "A campaign's status and dates together."
  enum CommissionOfferState {
    DRAFT
    SCHEDULED
    RUNNING
    PAUSED
    ENDED
  }

  "A commission offer on a pod, frozen when the pod was created."
  type PodCommissionOffer {
    offer_id: ID!
    kind: CommissionOfferKind!
    "The campaign's name, as it was when the pod took it."
    name: String!
    "Percent off each charge in components; 100 = Duncit takes none of it."
    discount_pct: Float!
    components: [CommissionComponent!]!
  }

  "What a pod's commission offers took off Duncit's charges, against the standard rates (rupees)."
  type CommissionWaived {
    platform_fee: Float!
    host_commission: Float!
    venue_commission: Float!
    club_admin: Float!
    "Platform fee plus both commissions: what Duncit itself did not earn."
    duncit_total: Float!
  }

  "An offer the signed-in host or venue owner holds."
  type MyCommissionOffer {
    id: ID!
    offer_id: ID!
    kind: CommissionOfferKind!
    "The venue it was given to; null on a host's offer."
    venue_id: ID
    venue_name: String!
    name: String!
    description: String!
    discount_pct: Float!
    components: [CommissionComponent!]!
    "How many pods it may be used on, and how many it has been."
    pods_limit: Int!
    pods_used: Int!
    pods_left: Int!
    "Pods created between these two instants use it (ISO)."
    starts_at: String!
    ends_at: String!
    "RUNNING now, or SCHEDULED to start."
    state: CommissionOfferState!
  }

  extend type Query {
    """
    The commission offers the signed-in host or venue owner holds with a pod
    left on them, running or about to. The next pod they create (or that is
    created at their venue) uses them on its own.
    """
    myCommissionOffers: [MyCommissionOffer!]!
  }
`;
