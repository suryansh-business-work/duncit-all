export const partnerDashboardTypeDefs = /* GraphQL */ `
  "How long one bar of a partner earnings chart is."
  enum PartnerEarningUnit {
    WEEK
    MONTH
  }

  "One bar of a partner earnings chart: a week (ranges up to 62 days) or a calendar month, cut in the admin time zone and clipped to the range."
  type PartnerEarningPoint {
    "First instant of the bar (ISO)."
    start: String!
    unit: PartnerEarningUnit!
    "What the partner earned on pods (or orders) that fall in the bar, on the same basis as the section total."
    earning: Float!
    "Pods that fall in the bar (0 on the e-commerce chart)."
    pods: Int!
    "Orders placed in the bar, each counted once (0 on the pod charts)."
    orders: Int!
  }

  type PartnerDashboardMetrics {
    total_earning: Float!
    "Pods dated in the range. In the venue section: only events really conducted (completed, approved, not a test event), and its trend counts the same ones."
    number_of_pods: Int!
    pods_earning: Float!
    venue_earning: Float!
    host_earning: Float!
    product_earning: Float!
    "Count of upcoming availability slots the venue owner has published (venue section)."
    added_slots: Int!
    "The section earnings, bar by bar, over the asked range. The bars add up to total_earning."
    trend: [PartnerEarningPoint!]!
  }

  type PartnerDashboard {
    from: String!
    to: String!
    summary: PartnerDashboardMetrics!
    venue: PartnerDashboardMetrics!
    host: PartnerDashboardMetrics!
    products: PartnerDashboardMetrics!
    "The caller as a club admin: their approved CLUB_ADMIN payouts (in host_earning) on pods in the range. Not part of summary."
    club: PartnerDashboardMetrics!
  }

  "Owner-scoped venue KPIs. venue_id narrows to one venue; omitted = all venues."
  type VenueOwnerStats {
    total_venues: Int!
    approved_venues: Int!
    "Sum of every capacity entry across the scoped venues."
    total_capacity: Int!
    "Value of the whole upcoming published calendar (all future slot prices). Slots held by a test event are in no slot figure."
    potential_earning: Int!
    "Value of upcoming slots already booked by pods."
    booked_earning: Int!
    upcoming_slots: Int!
    booked_slots: Int!
    pending_requests: Int!
  }

  "One of the partner's products, as the E-Commerce Brand Dashboard's performance chart plots it."
  type PartnerProductPerformance {
    product_id: ID!
    name: String!
    units_sold: Int!
    "Gross value of this product's sold line items (before Duncit commission)."
    gross_revenue: Float!
    "What the partner keeps on it — gross minus the Duncit commission."
    net_earnings: Float!
  }

  "Owner-scoped e-commerce KPIs. brand_doc_id narrows to one owned brand; omitted = all owned brands."
  type PartnerEcommStats {
    total_brands: Int!
    approved_brands: Int!
    total_products: Int!
    approved_products: Int!
    total_warehouses: Int!
    "Distinct product orders containing at least one of the partner's brand lines (cancelled/failed/RTO excluded)."
    total_orders: Int!
    total_items_sold: Int!
    "Gross value of the partner's sold line items (before Duncit commission)."
    gross_revenue: Float!
    "What the partner actually earns — gross minus the Duncit commission, on the same netted basis as the venue/host payout releases."
    net_earnings: Float!
    "Every sold product, best-selling first, for the performance chart. Empty until something sells."
    product_performance: [PartnerProductPerformance!]!
    "Net earnings bar by bar over from..to; empty when no range was asked."
    trend: [PartnerEarningPoint!]!
  }

  extend type Query {
    "venue_id narrows the venue section (only) to one of the caller's venues."
    partnerDashboard(from: String!, to: String!, venue_id: ID): PartnerDashboard!
    venueOwnerStats(venue_id: ID): VenueOwnerStats!
    "from/to (both or neither) narrow the sales to orders placed in that range."
    partnerEcommStats(brand_doc_id: ID, from: String, to: String): PartnerEcommStats!
  }
`;