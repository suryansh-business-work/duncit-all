export const financeTypeDefs = /* GraphQL */ `
  enum BankPayoutMethod {
    UPI
    IMPS
    NEFT
  }

  type BankAccountVerification {
    payout_method: BankPayoutMethod
    account_holder_name: String!
    account_number: String!
    ifsc_code: String!
    upi_id: String!
  }

  input BankAccountVerificationInput {
    payout_method: BankPayoutMethod
    account_holder_name: String
    account_number: String
    ifsc_code: String
    upi_id: String
  }

  enum PayoutMode {
    IMMEDIATE
    WEEKLY
    MONTH_END
  }

  type PartyInvoiceTemplate {
    label: String!
    terms: String!
    footer: String!
    note: String!
  }

  type InvoiceTemplates {
    venue: PartyInvoiceTemplate!
    host: PartyInvoiceTemplate!
    product: PartyInvoiceTemplate!
  }

  input PartyInvoiceTemplateInput {
    label: String
    terms: String
    footer: String
    note: String
  }

  input InvoiceTemplatesInput {
    venue: PartyInvoiceTemplateInput
    host: PartyInvoiceTemplateInput
    product: PartyInvoiceTemplateInput
  }

  type FinanceSettings {
    platform_fee_pct: Float!
    gst_pct: Float!
    default_host_share_pct: Float!
    default_host_commission_pct: Float!
    "Duncit's commission on a pod at an external venue; null = external venues are not offered."
    default_own_venue_commission_pct: Float
    default_venue_share_pct: Float!
    default_venue_commission_pct: Float!
    "Default for venue offers: true = an offered price already includes the venue's GST (extracted), false = GST is added on top. A venue's or host's own switch wins."
    venue_gst_inclusive: Boolean!
    "Default for venue offers: true = Duncit's venue commission comes out of the offered price, false = it is added on top. A venue's or host's own switch wins."
    venue_commission_inclusive: Boolean!
    default_product_commission_pct: Float!
    default_club_admin_pct: Float!
    default_backout_deduction_pct: Float!
    venue_payout_mode: PayoutMode!
    host_payout_mode: PayoutMode!
    payout_day_of_week: Int!
    payout_time: String!
    "Working days a refund takes to reach the customer, as quoted in every cancellation message."
    refund_processing_days: Int!
    currency_symbol: String!
    invoice_prefix: String!
    dummy_mode: Boolean!
    business_name: String!
    business_address: String!
    business_gstin: String!
    invoice_label: String!
    invoice_support_email: String!
    invoice_support_phone: String!
    invoice_footer_note: String!
    invoice_terms: String!
    invoice_logo_url: String!
    invoice_templates: InvoiceTemplates!
    updated_at: String!
  }

  """
  Finance › Default Deductions for venue offers: whether a price offered for a
  venue already includes the venue's GST and Duncit's venue commission, when
  neither the host nor the venue sets its own switch.
  """
  type VenuePricingInclusionDefaults {
    gst_inclusive: Boolean!
    commission_inclusive: Boolean!
  }

  "One host's (or venue's) own venue-offer pricing switches. null = follow the next level: host → venue → Finance's default."
  type VenuePricingInclusion {
    "true = the offered price already includes the venue's GST, false = GST is added on top, null = follow the next level."
    venue_gst_inclusive: Boolean
    "true = Duncit's commission comes out of the offered price, false = it is added on top, null = follow the next level."
    venue_commission_inclusive: Boolean
  }

  "Venue-offer pricing switches to write. Each field sent is written — true, false, or null to follow the next level; one left out is unchanged. Send at least one."
  input VenuePricingInclusionInput {
    venue_gst_inclusive: Boolean
    venue_commission_inclusive: Boolean
  }

  "How GST meets a venue food price: already inside it, or added on top."
  enum FoodTaxMode {
    INCLUSIVE
    EXCLUSIVE
  }

  "Finance's default GST on venue food orders, for every venue that does not set its own."
  type FoodTaxDefaults {
    tax_mode: FoodTaxMode!
    "A whole percent from 0 to 28."
    gst_pct: Int!
    updated_at: String!
  }

  input FoodTaxDefaultsInput {
    tax_mode: FoodTaxMode!
    "A whole percent from 0 to 28."
    gst_pct: Int!
  }

  "Whether Duncit is GST-registered. Off: no GST is charged on any bill and invoices are plain invoices."
  type GstRegistration {
    registered: Boolean!
    "Duncit's GSTIN, printed on tax invoices. Empty when none is on file."
    gstin: String!
    "The configured GST percent on tickets, kept while registration is off."
    gst_pct: Float!
    "What new bills are charged at: gst_pct when registered, else 0."
    effective_gst_pct: Float!
    "GST is being charged but no valid GSTIN is on file."
    collecting_without_gstin: Boolean!
    updated_at: String!
  }

  input GstRegistrationInput {
    registered: Boolean!
    "Required (15 characters) to turn registration on. Left out: the stored GSTIN is kept."
    gstin: String
    "GST percent on tickets, 0 to 50, charged while registered. Left out: the stored rate is kept."
    gst_pct: Float
  }

  "The kinds of payment Finance › GST & tax sets a GST rate for."
  enum GstPaymentType {
    POD_BOOKING
    VENUE_RENT
    RESTAURANT_ORDER
    SHOP_PRODUCT
    PLATFORM_COMMISSION
    DELIVERY_FEE
  }

  "One kind of payment's GST rate and its switch. Off: that payment is billed as it was before this setup."
  type GstTypeRate {
    type: GstPaymentType!
    enabled: Boolean!
    rate: Float!
    "False for a type whose rate is only recorded and not yet added to any bill."
    applied: Boolean!
  }

  input GstTypeRateInput {
    type: GstPaymentType!
    enabled: Boolean!
    rate: Float!
  }

  "One category's own GST rate."
  type GstCategoryRate {
    "The event category; empty on a shop row, which is matched by HSN."
    category_id: String!
    label: String!
    "SAC for an event category, HSN for shop goods."
    code: String!
    rate: Float!
  }

  input GstCategoryRateInput {
    category_id: String
    label: String!
    code: String
    rate: Float!
  }

  "Duncit's tax identity and GST rates (Finance › GST & tax)."
  type GstSetup {
    legal_name: String!
    gstin: String!
    tan: String!
    address: String!
    "Duncit is GST-registered: while it is not, no booking or shop order is charged GST."
    registered: Boolean!
    types: [GstTypeRate!]!
    event_rates: [GstCategoryRate!]!
    shop_rates: [GstCategoryRate!]!
    "The GST slabs a rate is checked against."
    valid_slabs: [Float!]!
    "The pod shop is held as view only until Duncit holds a GSTIN and a TAN."
    shop_needs_tax_ids: Boolean!
    "The pod shop takes orders now."
    shop_open: Boolean!
    "When a hotel venue's restaurant is billed at its own rate (specified premises)."
    specified_premises: GstSpecifiedPremises!
    "The SAC printed on Duncit's commission invoices to sellers; empty until entered, and none is issued until then."
    commission_sac: String!
    "True: GST on Duncit's commission is charged on top of it and taken from the seller's payout too. False: it is inside the commission."
    commission_gst_on_top: Boolean!
    updated_at: String!
  }

  type GstSpecifiedPremises {
    "Rupees per room per day; a hotel above it is specified premises."
    tariff_threshold: Float!
    "GST percent on food at specified premises."
    restaurant_rate: Int!
  }

  input GstSpecifiedPremisesInput {
    tariff_threshold: Float!
    restaurant_rate: Int!
  }

  "Only the fields sent change. A list sent replaces the stored list; a type sent replaces that type."
  input GstSetupInput {
    legal_name: String
    "Duncit's 15-character GSTIN, or empty."
    gstin: String
    "Duncit's 10-character TAN, or empty."
    tan: String
    address: String
    types: [GstTypeRateInput!]
    event_rates: [GstCategoryRateInput!]
    shop_rates: [GstCategoryRateInput!]
    valid_slabs: [Float!]
    "true: the pod shop is view only until GSTIN and TAN are on file."
    shop_needs_tax_ids: Boolean
    specified_premises: GstSpecifiedPremisesInput
    "SAC for Duncit's commission invoices (6 digits starting 99), or empty."
    commission_sac: String
    "Charge the commission's GST on top of it; applies to payouts approved from now on."
    commission_gst_on_top: Boolean
  }

  "What buyer apps read to show Coming soon in the pod shop."
  type PodShopOrdering {
    open: Boolean!
    "Brands that are still view only while the shop is open."
    closed_product_ids: [ID!]!
  }

  type PublicFinanceSettings {
    platform_fee_pct: Float!
    "The GST percent new bills are charged at: 0 while Duncit is not GST-registered."
    gst_pct: Float!
    "Duncit is GST-registered, so a buyer may ask for a GSTIN on their invoice."
    gst_registered: Boolean!
    "Global backout deduction % applied to a refund when a replacement fills the spot (Default Deductions → Backouts)."
    default_backout_deduction_pct: Float!
    "The most days a refund takes to go out."
    refund_processing_days: Int!
    currency_symbol: String!
    dummy_mode: Boolean!
    razorpay_enabled: Boolean!
    "The GST percents a product listing can carry: Finance's slabs and shop category rates, lowest first."
    product_gst_rates: [Float!]!
  }

  input UpdateFinanceSettingsInput {
    platform_fee_pct: Float
    gst_pct: Float
    default_host_share_pct: Float
    default_host_commission_pct: Float
    "Commission on a pod at an external venue. null stops offering external venues; omitted = unchanged."
    default_own_venue_commission_pct: Float
    default_venue_share_pct: Float
    default_venue_commission_pct: Float
    "Venue-offer default: the offered price includes the venue's GST (true) or GST is added on top (false)."
    venue_gst_inclusive: Boolean
    "Venue-offer default: Duncit's venue commission comes out of the offered price (true) or is added on top (false)."
    venue_commission_inclusive: Boolean
    default_product_commission_pct: Float
    default_club_admin_pct: Float
    default_backout_deduction_pct: Float
    venue_payout_mode: PayoutMode
    host_payout_mode: PayoutMode
    payout_day_of_week: Int
    payout_time: String
    refund_processing_days: Int
    currency_symbol: String
    invoice_prefix: String
    dummy_mode: Boolean
    business_name: String
    business_address: String
    business_gstin: String
    invoice_label: String
    invoice_support_email: String
    invoice_support_phone: String
    invoice_footer_note: String
    invoice_terms: String
    invoice_logo_url: String
    invoice_templates: InvoiceTemplatesInput
  }

  enum PaymentReleaseKind {
    VENUE_BILLING
    HOST_PAYMENT
    "The club-admin cut of a completed pod, paid to the club's admin user."
    CLUB_ADMIN
    """
    An e-commerce brand's product-sale earnings on a completed pod, paid to the
    seller who listed the stock. The amount is the gross buyers paid minus the
    Duncit commission — the same net the seller's product invoice bills.
    """
    ECOMM_PAYMENT
    "A venue's rented-item money: rent less Duncit's rental commission, plus any deposit it kept."
    VENUE_RENTAL
  }

  enum PaymentReleaseStatus {
    PENDING
    APPROVED
    REJECTED
  }

  enum PaymentReleaseApprovalType {
    FULL
    PARTIAL
  }

  type PaymentReleaseMedia {
    url: String!
    type: CategoryMediaType!
  }

  input PaymentReleaseMediaInput {
    url: String!
    type: CategoryMediaType
  }

  type PaymentReleaseBreakdown {
    collected_total: Float!
    venue_bill: Float!
    gst_pct: Float!
    gst_amount: Float!
    duncit_pct: Float!
    duncit_amount: Float!
    payout_pct: Float!
    payout_amount: Float!
    # Engine version that produced this snapshot (1 = legacy venue-bill lines,
    # 2 = share-of-pool waterfall). v2-only fields are 0 on v1 docs.
    version: Int!
    net_amount: Float!
    platform_fee_pct: Float!
    platform_fee_amount: Float!
    pool_amount: Float!
    share_pct: Float!
    share_amount: Float!
    commission_pct: Float!
    commission_amount: Float!
    duncit_revenue: Float!
    """
    The attendance this payout was computed from, frozen at completion.

    A pod settles on the seats a host scanned in, and a later scan changes the
    pod's attendance — so these cannot be re-derived when the release is
    reviewed, only read back. 0 on snapshots written before attendance drove
    the money.
    """
    attended_seats: Int!
    booked_seats: Int!
    "Money from the attended bookings — what the waterfall started from."
    attended_total: Float!
    """
    The venue's booked slot price at completion. Beside venue_bill (the final
    bill entered then) it is how the venue's amount was arrived at. 0 on
    snapshots written before a bill could change the venue's money.
    """
    venue_slot_price: Float!
    "True when the final bill was paid on top of the slot price rather than instead of it."
    include_slot_price: Boolean!
    "How the slot was priced, and the pax and overtime its charge used — frozen at completion."
    venue_pricing_mode: SlotPricingMode!
    venue_pax: Int!
    venue_overtime_hours: Float!
    venue_overtime_amount: Float!
    "An agreed per-guest booking's minimum guests (0 = none) and the people the roster counted — frozen at completion."
    venue_min_guests: Int!
    venue_people_counted: Int!
    "Extra charges on the venue's bill paid on top of the agreed amount (0 on older releases)."
    venue_extra_amount: Float!
    "The agreed offer's model (VenueOfferModel) and rate; null on older releases and bookings made before offers."
    venue_agreed_model: String
    venue_agreed_rate: Float
    "The venue booking's GST sat inside its agreed price — frozen at completion (false on older releases: added on top)."
    venue_gst_inclusive: Boolean!
    "Duncit's venue commission came out of the agreed price and any bill or extras — frozen at completion (false on older releases: added on top)."
    venue_commission_inclusive: Boolean!
    """
    True when venue_bill set the venue's money; false when it was recorded as
    evidence only and the booked price stood. Null on releases written before
    this was recorded, so a large venue_bill there is not proof it was owed.
    """
    venue_bill_applied: Boolean
    """
    What this completion's payouts send out beyond what the pod took: the host
    remainder below zero that the floored host payout does not take back. 0 when
    the pod paid its way (and on older releases).
    """
    funding_shortfall: Float!
    """
    Duncit Coins converted into this payout at ₹1 each, frozen at completion:
    the coins the attended bookings spent on their tickets. Already inside
    attended_total, settled like cash, and funded by Duncit — never by the host
    or the venue. 0 when no coins were spent (and on older releases).
    """
    coins_converted: Float!
    "The commission offers this pod settled with, frozen at completion. Empty without one and on older releases."
    commission_offers: [PodCommissionOffer!]!
    "What those offers took off Duncit's lines. Null without one and on older releases."
    commission_waived: CommissionWaived
  }

  """
  The complete GST-inclusive money waterfall for one pod (engine v2): payment,
  GST extraction, platform fee, pool, the venue's booked amount off the pool,
  the HOST keeps the remainder, and Duncit's commission out of each side.

  Every screen shows it as five rows that add back to amount: host_receives,
  venue_receives, club_admin_amount, Duncit Commission & Fees
  (platform_fee_amount + host_commission_amount + venue_commission_amount) and
  Govt Charges (gst_amount). GST is the government's, never Duncit's.
  """
  type PodFinanceWaterfall {
    version: Int!
    "The total collection, GST included."
    amount: Float!
    gst_pct: Float!
    "The GST inside amount. It goes to the government."
    gst_amount: Float!
    net_amount: Float!
    platform_fee_pct: Float!
    platform_fee_amount: Float!
    pool_amount: Float!
    "Club-admin cut (% and amount) off the pool after GST and the platform fee."
    club_admin_pct: Float!
    club_admin_amount: Float!
    "The venue's fixed booked amount, clamped to the pool."
    venue_amount: Float!
    venue_commission_pct: Float!
    "Duncit's commission from the venue. On an agreed venue offer it is charged beside venue_amount, so venue_receives equals venue_amount."
    venue_commission_amount: Float!
    venue_receives: Float!
    "The host's remainder, before Duncit's commission."
    host_amount: Float!
    host_commission_pct: Float!
    host_commission_amount: Float!
    host_receives: Float!
    "The platform fee, both commissions and the club admin cut: more than the Duncit Commission & Fees row, which leaves the club admin cut out."
    duncit_revenue: Float!
    host_earn_pct: Float!
  }

  # Create-a-Pod earnings projection. The host's own spot is FREE, so the pod is
  # billed on payable_spots (= total_spots - 1), never the raw spot count.
  type PodEarningsProjection {
    "Spots the host entered (physical capacity, including the host's own seat)."
    total_spots: Int!
    "Spots that can actually be sold: total_spots - 1 (0 when unset/unlimited)."
    payable_spots: Int!
    """
    The most a venue's slot can cost before the host earns nothing: the pool
    left after GST, the platform fee and the club-admin cut. The create and
    enrol guards refuse a venue priced at or above it, so a console can state
    the ceiling before any venue is chosen — an Auto Pod has none yet.
    """
    venue_budget: Float!
    waterfall: PodFinanceWaterfall!
    """
    True when the projection was asked for a FREE pod (pod_type: FREE): every
    figure is 0 and there is no calculation to show — hide it rather than print
    zeros. False for every paid projection.
    """
    is_free: Boolean!
    """
    The same projection at the FEWEST guests the venue booking allows (min_spots
    asked for): tickets for that many, the venue's cost at its minimum. With this
    projection (the most guests) it is the range the host can expect. Null when
    no minimum was asked for.
    """
    minimum: PodEarningsProjection
    """
    True when the pod would pass the server's create and edit guard, judged with
    every spot filled: its ticket money less Duncit's venue commission is MORE
    than the venue's minimum business, the ticket money covers the venue, and the
    host earns MORE than 0. Always true for a free pod. A client enables Create
    only on a fresh projection that says true.
    """
    viable: Boolean!
    "The first of those rules the pod breaks, in the order a host fixes them. Null when viable."
    viability_reason: PodViabilityReason
    """
    The fewest whole rupees per ticket that would make the pod viable, on the
    same rules. Null for a free pod, and when no price up to 99999 works.
    """
    minimum_viable_ticket_price: Float
    """
    The venue's minimum business for this booking (Partners, Fees and Minimum
    Spend) that the ticket money was held to. 0 when the venue set none.
    """
    venue_min_business: Float!
    """
    The Loyalty commission offers this pod would be created with. Every figure
    of this projection is already at their reduced rates. Empty without one.
    """
    commission_offers: [PodCommissionOffer!]!
    "What the host earns more than at the standard rates, with every spot sold. 0 without an offer."
    commission_saving: Float!
  }

  "Why a paid pod's money does not work (PodEarningsProjection.viability_reason)."
  enum PodViabilityReason {
    "Ticket money less Duncit's venue commission is not more than the venue's minimum business."
    BELOW_MIN_BUSINESS
    "Ticket money is less than what the venue costs."
    VENUE_NOT_COVERED
    "After GST, fees, the venue and commissions the host would earn 0 or less."
    NO_EARNINGS
  }

  """
  One row of the Create-a-Pod Step-4 "Suggested Ticket Prices" table: an ₹x99
  candidate ticket price and the host's projected payout at that price (every
  payable spot sold, all deductions applied at the caller's effective rates).
  """
  type SuggestedTicketPrice {
    price: Float!
    host_receives: Float!
  }

  enum PodSettlementStatus {
    LIVE
    PENDING_APPROVAL
    SETTLED
  }

  type PodFinanceBreakdown {
    pod_id: ID!
    pod_title: String!
    settlement_status: PodSettlementStatus!
    # true when rendered from the frozen completion snapshot (never drifts).
    frozen: Boolean!
    bookings_count: Int!
    collected_total: Float!
    """
    Duncit Coins spent across this pod's successful bookings, before any coin
    refund. Coins cut the buyer's bill like a coupon, but the pod is settled on
    them at ₹1 each — see coins_converted_total.
    """
    coins_redeemed_total: Float!
    """
    The Duncit Coins inside collected_total, at ₹1 each: coins still spent on the
    tickets after any refund. Duncit funds them, so the host and the venue are
    settled as if the buyers had paid in full. What a completed pod actually
    converted is frozen on its host release (PaymentReleaseBreakdown.coins_converted).
    """
    coins_converted_total: Float!
    "Coins this pod's bookings paid back to buyers as reward."
    coins_earned_total: Float!
    ticket_discount_total: Float! @deprecated(reason: "The multi-ticket discount was removed. Always 0.")
    """
    Smart Incentive discounts given across this pod's successful bookings. They
    come off the ticket money the same way, so collected_total is already lower
    by this much — the host funds them, since settlement runs on what was collected.
    """
    smart_incentive_total: Float!
    """
    Money handed back to buyers on this pod. A cancelled pod refunds every
    booking, so collected_total is 0 for it — this is what explains that zero
    rather than leaving it looking like missing money.
    """
    refunded_total: Float!
    "How many of this pod's bookings got money back."
    refunded_count: Int!
    currency_symbol: String!
    has_venue: Boolean!
    completed_at: String
    waterfall: PodFinanceWaterfall!
    """
    True for a free pod. Nothing is collected and the host pays the venue off
    the platform, so the waterfall is all zeros — hide the breakdown.
    """
    is_free: Boolean!
    "The Loyalty commission offers on this pod; the waterfall is already at their reduced rates."
    commission_offers: [PodCommissionOffer!]!
    "What those offers take off Duncit's lines: live so far, or frozen once the pod settled. All 0 without one."
    commission_waived: CommissionWaived!
  }

  type EarningsSummary {
    currency_symbol: String!
    lifetime_earnings: Float!
    pending_amount: Float!
    pods_completed: Int!
    this_month_earnings: Float!
  }

  "Host Studio pod-status distribution (donut) — cancelled = soft-deleted pods."
  type HostStatusCounts {
    upcoming: Int!
    ongoing: Int!
    completed: Int!
    cancelled: Int!
  }

  "One month's host payout total (bucket = 'YYYY-MM')."
  type HostMonthlyEarning {
    month: String!
    total: Float!
  }

  "Host Studio insights: pod-status distribution + monthly payout series."
  type HostInsights {
    status_counts: HostStatusCounts!
    monthly_earnings: [HostMonthlyEarning!]!
  }

  type FinanceStat {
    total: Float!
    this_month: Float!
    last_month: Float!
    mom_change_pct: Float!
  }

  type FinanceDashboardStats {
    currency_symbol: String!
    total_revenue: FinanceStat!
    duncit_revenue: FinanceStat!
    gst_collected: FinanceStat!
    pending_payouts: FinanceStat!
    completed_payouts: FinanceStat!
    "What Duncit itself spent to run pods (Finance > Pod Expenses)."
    pod_expenses: FinanceStat!
  }

  type PaymentReleaseRequest {
    id: ID!
    release_id: String!
    "The Complete Pod submission this payout belongs to. Null on releases written before they were grouped."
    batch_id: String
    kind: PaymentReleaseKind!
    status: PaymentReleaseStatus!
    pod_id: ID!
    pod_title: String!
    venue_id: ID
    host_user_id: ID
    beneficiary_name: String!
    beneficiary_email: String!
    amount_requested: Float!
    bill_url: String!
    evidence_media: [PaymentReleaseMedia!]!
    notes: String!
    requested_by: ID
    requested_at: String!
    reviewed_by: ID
    reviewed_at: String
    approval_type: PaymentReleaseApprovalType
    approved_amount: Float
    approval_reason: String!
    "Who funds this release's funding_shortfall, as the approving reviewer stated it. Empty when there was none."
    shortfall_funding_note: String!
    breakdown: PaymentReleaseBreakdown
    "TDS and TCS withheld from this payout at approval. Null while neither applied."
    tax: PayoutTax
    "The number of Duncit's commission tax invoice on this seller payout. Null when none was issued."
    commission_invoice_no: String
    "GST on Duncit's commission taken from this payout on top of the commission; 0 when none was."
    commission_gst_deducted: Float!
    created_at: String!
    updated_at: String!
  }

  "How GST on Duncit's commission reaches a seller, for the listing screens."
  type CommissionGstTerms {
    "False while Duncit issues no GST invoice on its commission."
    charged: Boolean!
    "True: taken from the payout on top of the commission. False: inside the commission."
    on_top: Boolean!
    rate_pct: Float!
  }

  "A commission invoice PDF, base64 encoded."
  type CommissionInvoiceFile {
    filename: String!
    mime: String!
    content_base64: String!
  }

  type PayoutTax {
    tds_amount: Float!
    tcs_amount: Float!
    total_amount: Float!
  }

  "Server-side table page for the shared table engine (paymentReleaseRequestsTable)."
  type PaymentReleaseRequestTablePage {
    rows: [PaymentReleaseRequest!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  """
  One pod's completion request: every payout it asks for — host, venue, club
  admin, product sellers — as a single Payment Release row.
  """
  type PodPaymentRelease {
    "The request's id: its batch, or the pod id for releases written before batches."
    id: ID!
    pod_id: ID!
    pod_title: String!
    "PENDING while any payout on it is waiting, APPROVED once one was paid, REJECTED when all were turned down."
    status: PaymentReleaseStatus!
    "Everything the request asks for, across its payouts."
    total_requested: Float!
    release_count: Int!
    kinds: [PaymentReleaseKind!]!
    "True when a venue bill was uploaded with the request."
    has_bill: Boolean!
    media_count: Int!
    requested_at: String!
  }

  type PodPaymentReleaseTablePage {
    rows: [PodPaymentRelease!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One request with every payout on it — the Payment Release page."
  type PodPaymentReleaseDetail {
    summary: PodPaymentRelease!
    releases: [PaymentReleaseRequest!]!
  }

  # One party's reconciled settlement lines for a completed pod.
  type PodSettlementParty {
    collected_total: Float!
    venue_bill: Float!
    gst_pct: Float!
    gst_amount: Float!
    duncit_pct: Float!
    duncit_amount: Float!
    payout_pct: Float!
    payout_amount: Float!
  }

  type PodSettlement {
    pod_id: ID!
    pod_title: String!
    currency_symbol: String!
    collected_total: Float!
    "The venue's final bill as entered. 0 when none was."
    venue_bill: Float!
    "The slot's booked price — what the venue was promised before any bill. 0 without a slot."
    venue_slot_price: Float!
    "True when the bill is being paid on top of the slot price rather than instead of it."
    include_slot_price: Boolean!
    "How the slot is priced: the whole slot, per hour or per person."
    venue_pricing_mode: SlotPricingMode!
    "People a PER_PAX slot was charged for (0 otherwise) — the booked seats unless overridden at completion."
    venue_pax: Int!
    "Hours the pod ran past the slot's end, and their charge."
    venue_overtime_hours: Float!
    venue_overtime_amount: Float!
    "An agreed per-guest booking's minimum guests (0 = no minimum): it is never paid for fewer."
    venue_min_guests: Int!
    "The people the roster counted: every seat scanned in plus the hosts."
    venue_people_counted: Int!
    "Extra charges on the venue's bill, paid on top of the agreed amount once Finance approves."
    venue_extra_amount: Float!
    "The agreed offer's pricing model (VenueOfferModel) and rate; null for a booking made before offers."
    venue_agreed_model: String
    venue_agreed_rate: Float
    "The venue booking's GST sat inside its agreed price (false = added on top, or no frozen booking)."
    venue_gst_inclusive: Boolean!
    "Duncit's venue commission came out of the agreed price, and out of any bill or extra charges paid (false = added on top of them)."
    venue_commission_inclusive: Boolean!
    gst_pct: Float!
    host_commission_pct: Float!
    venue_commission_pct: Float!
    host: PodSettlementParty!
    venue: PodSettlementParty
    has_venue: Boolean!
    waterfall: PodFinanceWaterfall!
    """
    SEATS the settlement was computed on — the ones a host scanned in. Kept
    under its original name for older consumers; attended_seats is the same
    number under the name that now describes it.
    """
    paying_attendees: Int!
    "Seats a host scanned in at the door. The settlement basis."
    attended_seats: Int!
    "Seats booked on the pod, attended or not — the denominator beside it."
    booked_seats: Int!
    "Money from the attended bookings: what the waterfall was computed from."
    attended_total: Float!
    "Every JOINED booking, attended first — the completion roster."
    attendees: [PodSettlementAttendee!]!
    "When the host's window to complete this pod runs out (ISO). Null when the pod has no usable start time."
    complete_deadline: String
    "True once that window has passed with the pod still uncompleted — the host can no longer mark attendance and their share of this pod is nil."
    complete_expired: Boolean!
    "What the host is actually paid on completion: the floored host remainder, or 0 once the completion window has expired."
    host_payout_amount: Float!
    """
    True for a free pod: completion creates no payout release, asks for no
    venue bill (has_venue is false, venue is null) and every money figure is 0.
    """
    is_free: Boolean!
    "True when venue_bill set the venue's money; false when it is recorded as evidence only or there is none."
    venue_bill_applied: Boolean!
    """
    What the payouts would send out beyond what the pod took — the host
    remainder below zero. Approving a request that carries one needs a note
    saying who funds it.
    """
    funding_shortfall: Float!
    "Duncit Coins inside attended_total at ₹1 each — what Duncit funds of this payout. 0 without coins."
    coins_converted: Float!
    "The Loyalty commission offers on this pod; every figure is already settled at their reduced rates."
    commission_offers: [PodCommissionOffer!]!
    "What those offers take off Duncit's lines. All 0 without one."
    commission_waived: CommissionWaived!
  }

  """
  One booking on the completion roster.

  Attendance is not stored on the membership — it happens when a host scans a
  ticket at the door, so a booking counts as attended when its ticket reads
  CHECKED_IN. Seats, not people: one booking can admit several.
  """
  type PodSettlementAttendee {
    membership_id: ID!
    user_id: ID!
    name: String!
    seats: Int!
    attended: Boolean!
    attended_at: String
    "What this booking paid. Zero on a free pod."
    amount: Float!
  }

  type PodSettlementResult {
    settlement: PodSettlement!
    releases: [PaymentReleaseRequest!]!
  }

  input CompletePodInput {
    pod_id: ID!
    """
    The venue's final bill. 0 leaves the booked slot price standing; anything
    above it replaces the slot price (include_slot_price: false) or is paid on
    top of it (true), and needs venue_bill_url.
    """
    venue_bill_amount: Float!
    "The uploaded bill itself — required whenever a bill is to change the venue's money."
    venue_bill_url: String
    """
    true: pay the bill on top of the booked slot price. false: the bill replaces
    it. Left out: the bill is recorded as evidence only and the slot price
    stands — what app builds from before the bill could move money rely on.
    """
    include_slot_price: Boolean
    "A PER_PAX slot: the people actually at the pod, overriding the booked seats (0-10000). Per guest by offer: raises the roster's count, never lowers it."
    venue_pax: Int
    "Hours the pod ran past its slot's end, charged at the slot's overtime rate (0-48)."
    overtime_hours: Float
    """
    Extra charges on the venue's bill beyond the agreed amount, paid on top
    (0-1000000). Sending it — 0 included — says the bill is proof of an agreed
    amount: the bill itself (venue_bill_url and venue_bill_amount) is then
    required for a paid pod at a venue.
    """
    venue_extra_amount: Float
    host_user_id: ID
    evidence_media: [PaymentReleaseMediaInput!]
    notes: String
  }

  input PaymentReleaseFilterInput {
    status: PaymentReleaseStatus
    kind: PaymentReleaseKind
  }

  "Who cancelled a pod — Finance's Cancel & Refunds pages split on this."
  enum PodCancelKind {
    HOST
    VENUE
    ADMIN
    CLUB_ADMIN
    SYSTEM
  }

  "One cancelled pod with its refund money and the venue's booked amount."
  type PodCancellation {
    pod_id: ID!
    pod_slug: String!
    pod_title: String!
    kind: PodCancelKind!
    "Free-text cancellation reason (delete reason / venue decline reason)."
    reason: String!
    actor_name: String!
    cancelled_at: String!
    pod_date_time: String
    pod_amount: Float!
    attendee_count: Int!
    "Payments already refunded for this pod."
    refunded_count: Int!
    refunded_total: Float!
    "Successful payments NOT refunded — outstanding attendee money."
    unrefunded_count: Int!
    unrefunded_total: Float!
    venue_id: ID
    venue_name: String
    "The venue's booked slot money for this pod (what the venue loses)."
    venue_amount: Float!
    host_names: [String!]!
    club_id: ID
    currency_symbol: String!
  }

  "KPI tiles for Finance → Cancel & Refunds → Dashboard."
  type PodCancellationStats {
    total_cancelled: Int!
    cancelled_by_host: Int!
    cancelled_by_venue: Int!
    cancelled_by_admin: Int!
    cancelled_by_club_admin: Int!
    total_refund_amount: Float!
    refunded_payment_count: Int!
    currency_symbol: String!
  }

  input CreatePaymentReleaseInput {
    pod_id: ID!
    kind: PaymentReleaseKind!
    host_user_id: ID
    amount_requested: Float!
    bill_url: String
    evidence_media: [PaymentReleaseMediaInput!]
    notes: String
  }

  input ReviewPaymentReleaseInput {
    status: PaymentReleaseStatus!
    approval_type: PaymentReleaseApprovalType
    approved_amount: Float
    approval_reason: String
    "Who funds the release's funding_shortfall — required to approve one that has a shortfall."
    shortfall_funding_note: String
  }

  extend type Query {
    financeSettings: FinanceSettings!
    publicFinanceSettings: PublicFinanceSettings!
    "Public: whether the pod shop takes orders."
    podShopOrdering: PodShopOrdering!
    "Finance roles: the default GST on venue food orders (Finance → Food Menu Defaults)."
    foodTaxDefaults: FoodTaxDefaults!
    "Finance roles: whether Duncit is GST-registered, its GSTIN and the GST rate bills are charged at."
    gstRegistration: GstRegistration!
    "Finance roles: Duncit's tax identity and the GST rate of each kind of payment."
    gstSetup: GstSetup!
    """
    Just the global default host commission % (Finance → Default Deductions).
    Split out of financeSettings because the Onboarding console's Review Host
    dialog seeds its commission field from this number, and financeSettings
    also carries the business GSTIN, invoice branding and payout config that
    onboarding staff have no business reading.
    """
    defaultHostCommissionPct: Float!
    "Finance's default commission on a pod at an external venue; null while external venues are not offered."
    defaultOwnVenueCommissionPct: Float
    """
    The same, for venues — the Onboarding console's Review Venue dialog seeds
    its commission field from this so a reviewer sees the number settlement
    will actually apply when the venue carries no override of its own.
    """
    defaultVenueCommissionPct: Float!
    """
    Finance's default venue-offer pricing switches — what a venue's or host's
    switch left at "follow the default" means today. Any signed-in user: the
    Venues and Hosts consoles say it in their hints.
    """
    venuePricingInclusionDefaults: VenuePricingInclusionDefaults!
    "The signed-in host's own venue-offer pricing switches (HOST role)."
    myVenuePricingInclusion: VenuePricingInclusion!
      @deprecated(reason: "A host's switches are set by Duncit staff in the Hosts console. Read by app versions from before that.")
    """
    The same, for Club Admins — the Onboarding console's Review Club Admin
    dialog seeds its Pay Commission field from this, so a reviewer opens on the
    cut a club admin is actually paid when they carry no override of their own.
    """
    defaultClubAdminCommissionPct: Float!
    """
    The same, for product sales — the Onboarding console's Review Brand dialog
    seeds its commission field from this whenever the brand has no override, so
    the number on screen is the one the product invoice will charge.
    """
    defaultProductCommissionPct: Float!
    paymentReleaseRequests(filter: PaymentReleaseFilterInput): [PaymentReleaseRequest!]!
    paymentReleaseRequestsTable(query: TableQueryInput): PaymentReleaseRequestTablePage!
    """
    Duncit's commission tax invoice on a seller payout (see commission_invoice_no).
    Finance roles, or the seller the payout belongs to.
    """
    commissionInvoiceFile(release_doc_id: ID!): CommissionInvoiceFile!
    commissionGstTerms: CommissionGstTerms!
    "Payment Release, one row per pod request (finance roles only)."
    podPaymentReleasesTable(query: TableQueryInput): PodPaymentReleaseTablePage!
    "One pod request with every payout on it (finance roles only)."
    podPaymentRelease(id: ID!): PodPaymentReleaseDetail!
    """
    Live preview of how completing a pod would share its money, given a venue
    bill. host_user_id picks which co-host's commission override prices it
    (default: the primary host) and must match the completion input, as must
    include_slot_price (true: the bill on top of the slot price; false: instead
    of it; left out: the bill is evidence only). In the waterfall, GST
    (gst_amount) is the government's and is never Duncit's.
    """
    podSettlementPreview(
      pod_id: ID!
      venue_bill_amount: Float!
      host_user_id: ID
      include_slot_price: Boolean
      venue_pax: Int
      overtime_hours: Float
      venue_extra_amount: Float
    ): PodSettlement!
    # The signed-in host's own completion payouts (Host Share history).
    myHostPayouts: [PaymentReleaseRequest!]!
    # A venue owner's payouts across every venue they own (Venue Earnings).
    myVenuePayouts: [PaymentReleaseRequest!]!
    """
    Complete financial breakdown for one pod: the frozen snapshot once settled,
    live at current rates otherwise. Pod host, venue owner, or admin. In the
    waterfall, GST (gst_amount) is the government's and is never Duncit's;
    Duncit's own part is the platform fee and the two commissions.
    """
    podFinanceBreakdown(pod_id: ID!): PodFinanceBreakdown!
    """
    Potential-earnings preview for Create-a-Pod, using the signed-in host's
    effective rates. pod_amount is the GST-inclusive ticket price PER SPOT and
    no_of_spots the total capacity; the server bills (no_of_spots - 1) because
    the host's own spot is free. venue_id resolves the venue's commission %;
    venue_amount is the picked slot's price (Partners portal). In the waterfall,
    GST (gst_amount) is the government's and is never Duncit's.
    """
    potentialPodEarnings(
      pod_amount: Float!
      no_of_spots: Int!
      venue_id: ID
      venue_amount: Float
      "FREE returns an all-zero projection with is_free: true. Omitted = the paid projection."
      pod_type: PodType
      "A venue quote's platform_fee, carried apart from venue_amount (then the quote's venue_payout) and borne by the host's side. venue_amount + this = the quote's total, whether the quote holds the commission inside its price (commission_inclusive) or adds it on top."
      venue_commission_on_top: Float
      "The fewest guests the venue booking allows (host's seat included): adds the projection at that count as minimum."
      min_spots: Int
      "The venue's amount (venue_payout) at min_spots. Omitted = venue_amount."
      venue_amount_at_min: Float
      "The commission on top at min_spots. Omitted = venue_commission_on_top."
      venue_commission_on_top_at_min: Float
      """
      How the booking pays the venue (the offer's model: PER_GUEST, PER_HOUR or
      FLAT) — picks which of the venue's minimum business amounts applies.
      Omitted = only the venue's minimum spend.
      """
      venue_offer_model: VenueOfferModel
      "Hours the venue is booked for; a per-hour minimum business is multiplied by it."
      venue_hours: Float
      "The pod is at an external venue: priced at the host's external-venue commission, with no venue charge."
      own_venue: Boolean
    ): PodEarningsProjection!
    """
    The admin consoles' projection for a pod they are writing. Prices at the
    CHOSEN host's rates (host_user_id — the host picked in the editor) or, with
    none chosen, at the platform's default rates, which is exactly what an Auto
    Pod template is checked against before any host enrols. The venue's money
    is read from the slot itself (venue_slot_id), never typed by the client.
    Admin roles only.
    """
    adminPotentialPodEarnings(
      pod_amount: Float!
      no_of_spots: Int!
      host_user_id: ID
      venue_id: ID
      venue_slot_id: ID
      "FREE returns an all-zero projection with is_free: true. Omitted = the paid projection."
      pod_type: PodType
    ): PodEarningsProjection!
    """
    The same projection for a signed-OUT visitor — the marketing site's earnings
    estimator. Runs at the platform's DEFAULT rates (there is no host to
    personalise for) and takes the venue's cost as a plain amount, so it is an
    estimate at standard rates rather than a quote. Public on purpose: it
    exposes the same percentages the pricing page states, and no user data.
    """
    publicPodEarningsEstimate(
      pod_amount: Float!
      no_of_spots: Int!
      venue_amount: Float
    ): PodEarningsProjection!
    """
    Suggested ₹x99 ticket prices for Create-a-Pod Step 4 — the same input
    surface as potentialPodEarnings minus the ticket price. Walks 99, 199, 299…
    and returns the first candidates whose projected host payout is strictly
    positive: up to 5 rows, fewer near the ₹99,999 cap, empty when no candidate
    earns the host anything. A ₹0-or-negative payout is never suggested.
    """
    suggestedTicketPrices(
      no_of_spots: Int!
      venue_id: ID
      venue_amount: Float
      "Priced at the host's external-venue commission."
      own_venue: Boolean
    ): [SuggestedTicketPrice!]!
    # Host Studio dashboard earnings summary (signed-in host).
    myHostEarningsSummary: EarningsSummary!
    # Host Studio insights charts (signed-in host): status distribution
    # (incl. cancelled/soft-deleted) + monthly payout series (default 12 months).
    hostInsights(months: Int): HostInsights!
    # Venue Earnings dashboard summary (signed-in venue owner).
    myVenueEarningsSummary: EarningsSummary!
    # Finance portal dashboard KPI cards (finance roles only).
    financeDashboardStats: FinanceDashboardStats!
    # Cancel & Refunds: every cancelled pod, newest first (finance roles only).
    podCancellations(kind: PodCancelKind): [PodCancellation!]!
    # Cancel & Refunds dashboard KPI tiles (finance roles only).
    podCancellationStats: PodCancellationStats!
  }

  extend type Mutation {
    updateFinanceSettings(input: UpdateFinanceSettingsInput!): FinanceSettings!
    "Finance roles: set the default GST on venue food orders. Venues that override it keep their own."
    updateFoodTaxDefaults(input: FoodTaxDefaultsInput!): FoodTaxDefaults!
    "Finance admins: switch GST registration on (needs a valid GSTIN) or off. Applies to new bills only."
    updateGstRegistration(input: GstRegistrationInput!): GstRegistration!
    "Finance admins: change Duncit's tax identity or GST rates. Applies to new bills only."
    updateGstSetup(input: GstSetupInput!): GstSetup!
    createPaymentReleaseRequest(input: CreatePaymentReleaseInput!): PaymentReleaseRequest!
    reviewPaymentReleaseRequest(request_id: ID!, input: ReviewPaymentReleaseInput!): PaymentReleaseRequest!
    """
    Approve every payout still pending on one pod request, in full, and credit
    each beneficiary's wallet. Finance roles only. When its releases carry a
    funding_shortfall (payouts beyond what the pod took), shortfall_funding_note
    must say who funds that amount, at least 10 characters; it is recorded on
    every release approved.
    """
    approvePodPaymentRelease(id: ID!, shortfall_funding_note: String): PodPaymentReleaseDetail!
    """
    Host (or admin) completes a pod: enter the venue bill and party media, and
    create the reconciled payout releases for Finance to approve.
    """
    completePodSettlement(input: CompletePodInput!): PodSettlementResult!
    # Per-host commission override (0 = inherit the global default).
    "Commission % on one host. null puts them back on Finance's default. exact: true makes 0 a real 0%; without it 0 means the default."
    setHostDeductions(
      user_id: ID!
      host_commission_pct: Float
      exact: Boolean
      "Commission on this host's external-venue pods. A number (0 included) is theirs; null follows Finance's default; omitted = unchanged."
      own_venue_commission_pct: Float
    ): Boolean!
    """
    A host's venue-offer pricing switches, set by staff (Finance and the
    Onboarding / Hosts consoles, in their city). Each field sent is written —
    true, false, or null to follow the venue's own switch, then Finance's
    default; one left out is unchanged. Offers already sent keep theirs.
    """
    setHostPricingInclusion(user_id: ID!, input: VenuePricingInclusionInput!): VenuePricingInclusion!
    "Retired and always refused: a host's venue-offer pricing switches are set with setHostPricingInclusion."
    setMyVenuePricingInclusion(input: VenuePricingInclusionInput!): VenuePricingInclusion!
      @deprecated(reason: "Set by Duncit staff in the Hosts console (setHostPricingInclusion). Always refused.")
  }
`;
