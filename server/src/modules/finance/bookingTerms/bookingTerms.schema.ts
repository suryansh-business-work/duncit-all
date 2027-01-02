export const bookingTermsTypeDefs = /* GraphQL */ `
  "A brand whose products are in the order. Its street address is given only when it holds a GSTIN; otherwise the city and state."
  type BookingSupplier {
    brand_id: ID!
    brand_name: String!
    "The name it is registered under, blank when the brand has not given one."
    legal_name: String!
    address: String!
    gstin: String!
  }

  """
  What a guest is told before paying: who hosts, where, through whom they book,
  and what they get back when plans change. A field nobody has filled in is blank.
  """
  type BookingTerms {
    host_names: [String!]!
    venue_name: String!
    venue_address: String!
    "The company the booking is made through, as the Legal portal publishes it."
    booked_through: String!
    booked_through_address: String!
    support_email: String!
    support_phone: String!
    "Days within which a refund is sent."
    refund_days: Int!
    "Kept from the refund when a guest backs out and somebody takes the spot. Nobody taking it means no refund."
    backout_deduction_pct: Float!
    "Paid guests the pod needs to go ahead. 0 = no minimum."
    min_paid_guests: Int!
    "When that minimum is checked. Null without a minimum."
    min_guests_checked_at: String
    suppliers: [BookingSupplier!]!
  }

  """
  The venue a food guest is buying from, and the company the order is placed
  through. A field nobody has filled in is blank.
  """
  type FoodSellerTerms {
    "Blank, with the other venue fields, when the venue sells no food to the public."
    venue_name: String!
    venue_address: String!
    "Blank while the venue has given no GST number."
    venue_gstin: String!
    venue_fssai: String!
    booked_through: String!
    booked_through_address: String!
    support_email: String!
    support_phone: String!
  }

  extend type Query {
    "Public: the terms shown before a pod booking, a pod shop order, or both."
    bookingTerms(pod_id: ID, product_ids: [ID!]): BookingTerms!
    "Public: who sells a food order, shown before paying for it."
    foodSellerTerms(venue_id: ID!): FoodSellerTerms!
  }
`;
