export const venuePlanTypeDefs = /* GraphQL */ `
  "What a venue can be on. FREE costs nothing; the others are paid by the year, and each holds all of the one before it."
  enum VenuePlanKey {
    FREE
    BASIC
    SMART
    AI_SMART_PLUS
  }

  enum VenuePlanState {
    FREE
    ACTIVE
    "The last paid plan ended. The venue is on Free until it pays again."
    EXPIRED
  }

  enum VenuePlanPaymentMethod {
    RAZORPAY
    BANK_TRANSFER
    UPI
    CASH
    CHEQUE
  }

  enum VenuePlanPurchaseStatus {
    PENDING
    PAID
    "Paid for a plan below the one the venue already has; Duncit decides what happens."
    REVIEW
  }

  enum VenuePlanMove {
    BUY
    UPGRADE
    RENEW
  }

  "One plan on the price list. Money is in paise."
  type VenuePlan {
    plan: VenuePlanKey!
    "A year's price for one venue, before GST."
    annual_price_paise: Int!
    "GST added on top right now; 0 while Duncit is not GST-registered."
    gst_pct: Float!
    "The feature flags the plan covers, those of the plans below included."
    features: [String!]!
    "The features above that work today. The rest are coming soon."
    live_features: [String!]!
    "Whether a venue can buy it online now: false until something the plan adds works."
    on_sale: Boolean!
  }

  type VenuePlanStatus {
    venue_id: ID!
    "The plan whose features work right now."
    plan: VenuePlanKey!
    status: VenuePlanState!
    features: [String!]!
    starts_at: String
    ends_at: String
    days_left: Int
    "The running plan, or the one that ended."
    last_plan: VenuePlanKey
    "The plan picked at onboarding or by the owner."
    requested_plan: VenuePlanKey
    "A higher plan was picked and its money has not been received."
    payment_pending: Boolean!
  }

  type VenuePlanQuote {
    plan: VenuePlanKey!
    move: VenuePlanMove!
    price_paise: Int!
    "The unused part of the running plan, taken off an upgrade."
    credit_paise: Int!
    gst_pct: Float!
    gst_paise: Int!
    total_paise: Int!
  }

  type VenuePlanPurchase {
    id: ID!
    venue_id: ID!
    plan: VenuePlanKey!
    price_paise: Int!
    credit_paise: Int!
    gst_pct: Float!
    gst_paise: Int!
    total_paise: Int!
    method: VenuePlanPaymentMethod!
    status: VenuePlanPurchaseStatus!
    "The Razorpay payment id, or the reference an admin recorded."
    reference: String!
    note: String!
    "The admin who recorded the money; null for an online payment."
    recorded_by_id: ID
    paid_at: String
    starts_at: String
    ends_at: String
    created_at: String!
  }

  "What the Razorpay sheet needs to open."
  type VenuePlanCheckout {
    purchase: VenuePlanPurchase!
    razorpay_key_id: String!
    razorpay_order_id: String!
    amount_paise: Int!
    currency: String!
  }

  type VenuePlanAiArea {
    area: String!
    calls: Int!
    tokens: Float!
    cost_usd: Float!
  }

  "Paid AI calls made by the venue's owner. A call has a person and no venue, so this covers all the owner's venues."
  type VenuePlanOwnerAi {
    calls: Int!
    tokens: Float!
    cost_usd: Float!
    by_area: [VenuePlanAiArea!]!
  }

  type VenuePlanUsage {
    venue_id: ID!
    from: String!
    to: String!
    pos_bills: Int!
    pos_sales_paise: Float!
    qr_orders: Int!
    qr_sales_paise: Float!
    tables: Int!
    staff_tasks: Int!
    devices: Int!
    cameras: Int!
    visitors_in: Int!
    visitors_out: Int!
    "Always 0: counting runs on the venue's own phones."
    camera_ai_cost_usd: Float!
    owner_ai: VenuePlanOwnerAi!
  }

  input VenuePlanPurchaseInput {
    venue_id: ID!
    plan: VenuePlanKey!
  }

  input VenuePlanConfirmInput {
    purchase_id: ID!
    razorpay_payment_id: String!
    razorpay_signature: String!
  }

  input VenuePlanPaymentInput {
    venue_id: ID!
    plan: VenuePlanKey!
    method: VenuePlanPaymentMethod!
    "Must be the whole bill, GST included."
    amount_paise: Int!
    "The bank, UPI, cheque or receipt number. One number starts one plan."
    reference: String!
    note: String
  }

  input VenuePlanPriceInput {
    plan: VenuePlanKey!
    annual_price_paise: Int!
  }

  extend type Query {
    "Public. The price list on the website and in every app."
    venuePlans: [VenuePlan!]!
    "The plan a venue is on. Its owner, or the Venues console."
    venuePlanStatus(venue_id: ID!): VenuePlanStatus!
    "The bill for a plan today. Its owner, or the Venues console."
    venuePlanQuote(input: VenuePlanPurchaseInput!): VenuePlanQuote!
    "Every payment for a venue's plans, newest first. Its owner, or the Venues console."
    venuePlanPurchases(venue_id: ID!): [VenuePlanPurchase!]!
    "Venues console: how much the venue used, and what its AI cost Duncit."
    venuePlanUsage(venue_id: ID!, from: String!, to: String!): VenuePlanUsage!
  }

  extend type Mutation {
    "Owner or Venues console: note the plan picked. Nothing is switched on until it is paid for."
    chooseVenuePlan(input: VenuePlanPurchaseInput!): VenuePlanStatus!
    "Owner: open a Razorpay checkout for a plan."
    startVenuePlanPurchase(input: VenuePlanPurchaseInput!): VenuePlanCheckout!
    "Owner: the sheet closed after paying. The plan starts once Razorpay confirms the money; until then the purchase stays PENDING."
    confirmVenuePlanPurchase(input: VenuePlanConfirmInput!): VenuePlanPurchase!
    "Platform admins and the onboarding desk: record money received outside Razorpay, which starts the plan."
    recordVenuePlanPayment(input: VenuePlanPaymentInput!): VenuePlanPurchase!
    "Super Admin: change a plan's yearly price. Plans already bought keep what they paid."
    updateVenuePlanPrice(input: VenuePlanPriceInput!): [VenuePlan!]!
  }
`;
