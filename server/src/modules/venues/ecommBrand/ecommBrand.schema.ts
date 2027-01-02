import gql from 'graphql-tag';

export const ecommBrandTypeDefs = gql`
  enum EcommBrandStatus {
    DRAFT
    SUBMITTED
    APPROVED
    REJECTED
  }

  type EcommBrandDocument {
    type: String!
    url: String!
  }

  input EcommBrandDocumentInput {
    type: String!
    url: String!
  }

  "The two accounts a brand ships and gets paid through. Each brand holds its own — never the Tech portal's."
  enum BrandIntegrationProvider {
    SHIPROCKET
    RAZORPAY
  }

  """
  One brand integration as the console reads it. The secret (ShipRocket
  password, Razorpay key secret) never leaves the server; \`has_secret\` says
  whether one is on file and \`identifier\` is the public half (the API user's
  email, the Razorpay key id).
  """
  type BrandIntegrationStatus {
    provider: BrandIntegrationProvider!
    "Both halves of the credential are on file."
    configured: Boolean!
    "The vendor accepted the credential the last time it was checked."
    connected: Boolean!
    checked_at: String
    "What the vendor answered, for a person to read. Never a credential."
    message: String!
    details: [String!]!
    identifier: String!
    has_secret: Boolean!
    "ShipRocket: the default pickup nickname on that account."
    pickup_location: String!
    "Razorpay: the key id is a live key (rzp_live_…), so real money moves."
    live_mode: Boolean!
    "A webhook secret is on file for this account."
    has_webhook_secret: Boolean!
    "ShipRocket: the account is in sandbox mode — its calls go to the ShipRocket sandbox and book test orders only. Always false for Razorpay."
    sandbox: Boolean!
    "ShipRocket: the sandbox API user's email, saved beside the production one (identifier). Blank when none is saved."
    sandbox_identifier: String!
    "ShipRocket: a sandbox API user password is on file."
    has_sandbox_secret: Boolean!
    "ShipRocket: this account's own sandbox API address. Blank uses the standard ShipRocket sandbox."
    sandbox_api_url: String!
    "The partner's saved Integrations connection this credential was copied from. Null when typed in on the brand."
    connection_id: ID
  }

  "A brand that uses a saved Integrations connection."
  type PartnerIntegrationBrand {
    id: ID!
    brand_name: String!
  }

  """
  A Razorpay or ShipRocket account a brand partner saved once on the
  Integrations page and picks for any of their brands. Picking copies it onto
  the brand; saving or re-checking it refreshes every brand that uses it.
  """
  type PartnerIntegration {
    id: ID!
    provider: BrandIntegrationProvider!
    "The partner's own name for the account."
    label: String!
    status: BrandIntegrationStatus!
    brands: [PartnerIntegrationBrand!]!
    created_at: String
    updated_at: String
  }

  "Fill the credential of the connection's provider; the other is ignored."
  input PartnerIntegrationInput {
    label: String!
    shiprocket: BrandShiprocketInput
    razorpay: BrandRazorpayInput
  }

  """
  Who carries a brand's parcels. Every brand ships on its OWN ShipRocket
  account. DUNCIT_COURIER is no longer offered and cannot be set; it remains
  only as the value a brand that chose it earlier still reports.
  """
  enum BrandShippingMode {
    OWN_SHIPROCKET
    DUNCIT_COURIER
  }

  type BrandIntegrations {
    shiprocket: BrandIntegrationStatus!
    razorpay: BrandIntegrationStatus!
  }

  "The Brand Consent (Legal portal) as the partner signed it."
  type BrandConsent {
    accepted: Boolean!
    signed_name: String!
    signed_at: String
    policy_slug: String!
    policy_title: String!
    "sha256 of the wording that was signed."
    content_hash: String!
    "The signature is against the consent's CURRENT wording. False once Legal edits it."
    current: Boolean!
    "Legal has published a Brand Consent to sign. Without one the step has nothing to show."
    available: Boolean!
  }

  type BrandStepState {
    key: String!
    complete: Boolean!
    required: Boolean!
  }

  "How far the brand is through the onboarding wizard — the % in the Your brands table."
  type BrandCompletion {
    percent: Int!
    steps: [BrandStepState!]!
    "The first step still to do, for the wizard to open on."
    next_step: Int!
  }

  input BrandShiprocketInput {
    "The ShipRocket API user's email (Settings → API → Configure). Required unless sandbox mode is on with a sandbox user; blank then keeps the one on file."
    email: String!
    "Omitted or blank keeps the password already on file."
    password: String
    "Default pickup nickname on that account — must match a ShipRocket pickup address."
    pickup_location: String
    "Omitted or blank keeps the one on file."
    webhook_secret: String
    "Sandbox mode: book test orders on the ShipRocket sandbox instead of real shipments. Omitted keeps the saved mode."
    sandbox: Boolean
    "The sandbox API user's email (Settings → Additional Settings → Sandbox), kept apart from the production one. Omitted or blank keeps the one on file."
    sandbox_email: String
    "Omitted or blank keeps the sandbox password already on file."
    sandbox_password: String
    "This account's own sandbox API address (https, a ShipRocket host). Blank uses the standard sandbox; omitted keeps the one on file."
    sandbox_api_url: String
  }

  input BrandRazorpayInput {
    key_id: String!
    "Omitted or blank keeps the secret already on file."
    key_secret: String
    webhook_secret: String
  }

  type EcommBrand {
    id: ID!
    owner_user_id: ID!
    brand_name: String!
    logo_url: String!
    cover_image_url: String!
    tagline: String!
    description: String!
    product_categories: [String!]!
    website_url: String!
    instagram_url: String!
    contact_person: String!
    contact_email: String!
    contact_phone: String!
    registered_business_name: String!
    gstin: String!
    # Duncit commission % on all this brand's product sales (0 = inherit).
    product_commission_pct: Float!
    "The commission set on this brand (0 = a real 0%), or null when each product's own applies."
    product_commission_override: Float
    pan: String!
    "The business's 10-character TAN, or empty."
    tan: String!
    established_year: Int
    address_line1: String!
    city: String!
    state: String!
    postal_code: String!
    country: String!
    account_holder_name: String!
    account_number: String!
    ifsc_code: String!
    upi_id: String!
    documents: [EcommBrandDocument!]!
    tags: [String!]!
    "Permanent human id (BRD-000001) — Onboarded Brands table."
    brand_no: String
    status: EcommBrandStatus!
    is_active: Boolean!
    "Live in the pod shop: approved, active and integrations ready (derived on every save)."
    live: Boolean!
    "When the brand last went live; null while it is not."
    live_since: String
    "A brand already selling before integrations were required — it stays live without them."
    integration_waived: Boolean!
    reviewer_notes: String!
    # E-commerce: the brand's default ShipRocket pickup/warehouse location.
    default_pickup_location_id: ID
    # E-commerce: number of this brand's APPROVED products (resolved).
    approved_product_count: Int!
    "Who ships this brand's parcels; null until the brand chooses."
    shipping_mode: BrandShippingMode
    "The brand's own ShipRocket and Razorpay accounts, and whether each connects."
    integrations: BrandIntegrations!
    "The Brand Consent as signed by the owner."
    consent: BrandConsent!
    "Wizard progress — required steps done, as a percentage."
    completion: BrandCompletion!
    submitted_at: String
    approved_at: String
    rejected_at: String
    created_at: String
    updated_at: String
  }

  input EcommBrandInput {
    brand_name: String
    logo_url: String
    cover_image_url: String
    tagline: String
    description: String
    product_categories: [String!]
    website_url: String
    instagram_url: String
    contact_person: String
    contact_email: String
    contact_phone: String
    registered_business_name: String
    gstin: String
    pan: String
    "10-character TAN. Left out: the stored one is kept."
    tan: String
    established_year: Int
    address_line1: String
    city: String
    state: String
    postal_code: String
    country: String
    account_holder_name: String
    account_number: String
    ifsc_code: String
    upi_id: String
    documents: [EcommBrandDocumentInput!]
  }

  "Server-side table page for the shared table engine (DUNCIT TABLE CONTRACT v1)."
  type EcommBrandTablePage {
    rows: [EcommBrand!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One pincode a brand delivers to. serviceable is null until a ShipRocket sync has checked it."
  type BrandDeliveryPincode {
    id: ID!
    pincode: String!
    serviceable: Boolean
    courier_name: String!
    etd: String!
    checked_at: String
    sync_error: String!
    created_at: String
  }

  type BrandDeliveryPincodePage {
    rows: [BrandDeliveryPincode!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type BrandDeliveryPincodeAddResult {
    added: Int!
    duplicates: Int!
    "Entries that are not a 6-digit Indian PIN, as typed."
    invalid: [String!]!
  }

  type BrandDeliveryPincodeSyncResult {
    checked: Int!
    serviceable: Int!
    unserviceable: Int!
    failed: Int!
    total: Int!
    "Pincodes never checked yet — press Sync again to continue."
    unchecked: Int!
  }

  "One day of a brand's sales (UTC date)."
  type BrandAnalyticsPoint {
    date: String!
    orders: Int!
    gross_revenue: Float!
  }

  "A brand's sales over a window. Cancelled, failed and RTO orders are excluded."
  type BrandAnalytics {
    days: Int!
    since: String!
    orders: Int!
    units_sold: Int!
    gross_revenue: Float!
    "Gross minus the Duncit commission — the partner dashboard's own rule."
    net_earnings: Float!
    average_order_value: Float!
    "Lifetime product-page views and clicks across the brand's products."
    product_views: Int!
    product_clicks: Int!
    total_products: Int!
    "Products approved, active and listed."
    live_products: Int!
    "Every day of the window, oldest first, zero-filled."
    trend: [BrandAnalyticsPoint!]!
    "Best-selling products in the window."
    top_products: [PartnerProductPerformance!]!
  }

  extend type Query {
    "The signed-in partner's e-commerce brands (a partner may run several)."
    myEcommBrands: [EcommBrand!]!
    "Server-side table sibling of myEcommBrands — always scoped to the caller's own brands."
    myEcommBrandsTable(query: TableQueryInput): EcommBrandTablePage!
    "Onboarding/admin: all brands, optionally filtered by status."
    ecommBrands(status: EcommBrandStatus): [EcommBrand!]!
    "Server-side table sibling of ecommBrands (shared table engine)."
    ecommBrandsTable(query: TableQueryInput): EcommBrandTablePage!
    "Products portal e-commerce: external brands (default APPROVED) + approved-product counts."
    marketplaceBrands(status: EcommBrandStatus): [EcommBrand!]!
    "Server-side table sibling of marketplaceBrands (shared table engine; active brands only)."
    marketplaceBrandsTable(query: TableQueryInput): EcommBrandTablePage!
    "Onboarding/admin: a single brand by id."
    ecommBrand(brand_doc_id: ID!): EcommBrand
    "Public brand card for the pod product-detail brand dialog (any signed-in user). Payout, tax, contact, commission and integration details come back blank."
    publicEcommBrand(brand_doc_id: ID!): EcommBrand
    "One brand's sales over the last days (1-365, default 30) — the brand owner or brand-review staff."
    brandAnalytics(brand_doc_id: ID!, days: Int): BrandAnalytics!
    "Partner: one of the caller's own brands, at any status — what the brand wizard opens."
    myEcommBrand(brand_doc_id: ID!): EcommBrand
    "The Brand Consent Legal publishes for brand partners to sign (slug brand-partner-consent). Null until Legal writes one."
    brandConsentPolicy: Policy
    "Partner: the Razorpay / ShipRocket connections they saved on the Integrations page, newest first."
    myPartnerIntegrations(provider: BrandIntegrationProvider): [PartnerIntegration!]!
    "Products portal: the pincodes a brand delivers to. An empty list means the brand delivers everywhere."
    brandDeliveryPincodesTable(brand_doc_id: ID!, query: TableQueryInput): BrandDeliveryPincodePage!
  }

  extend type Mutation {
    "Products portal: add pincodes to a brand's delivery area (duplicates skipped, invalid ones reported)."
    addBrandDeliveryPincodes(brand_doc_id: ID!, pincodes: [String!]!): BrandDeliveryPincodeAddResult!
    "Products portal: remove pincodes from a brand's delivery area."
    removeBrandDeliveryPincodes(brand_doc_id: ID!, ids: [ID!]!): Int!
    "Products portal: check the next batch of a brand's pincodes against ShipRocket from its own warehouse."
    syncBrandDeliveryPincodes(brand_doc_id: ID!): BrandDeliveryPincodeSyncResult!
    "Partner: create a new brand (omit brand_doc_id) or update an owned draft."
    saveEcommBrand(brand_doc_id: ID, input: EcommBrandInput!): EcommBrand!
    "Partner: submit an owned brand for onboarding review."
    submitEcommBrand(brand_doc_id: ID!): EcommBrand!
    "Partner: pull a submitted brand back to draft for edits."
    withdrawEcommBrand(brand_doc_id: ID!): EcommBrand!
    "Onboarding/admin: approve a brand (grants the owner the E-commerce Manager role)."
    approveEcommBrand(brand_doc_id: ID!, notes: String, tags: [String!]): EcommBrand!
    "Onboarding/admin: reject a brand with notes."
    rejectEcommBrand(brand_doc_id: ID!, notes: String!): EcommBrand!
    "Onboarding/admin: edit any brand (e.g. complete an approval-created draft) and optionally set its status."
    adminUpdateEcommBrand(brand_doc_id: ID!, input: EcommBrandInput!, status: EcommBrandStatus): EcommBrand!
    "Onboarding/finance: brand-level Duncit commission override on product sales. null clears it; exact: true makes 0 a real 0%, without it 0 means unset."
    setBrandCommission(brand_doc_id: ID!, product_commission_pct: Float, exact: Boolean): EcommBrand!
    "Onboarding/admin: deactivate/reactivate a brand — hides it + its products from the marketplace and pod product picker (reversible)."
    setEcommBrandActive(brand_doc_id: ID!, active: Boolean!): EcommBrand!
    "Partner: temporarily deactivate/reactivate an OWN brand — same reversible hide as setEcommBrandActive; placed orders are unaffected."
    setMyEcommBrandActive(brand_doc_id: ID!, active: Boolean!): EcommBrand!
    "Developer-only permanent delete. Re-confirm with your own email + password. Cannot be undone; blocked if the brand still has products."
    deleteEcommBrand(brand_doc_id: ID!, email: String!, password: String!): Boolean!
    "Partner: record that the brand ships on its own ShipRocket account. DUNCIT_COURIER is refused — it is no longer offered."
    setBrandShippingMode(brand_doc_id: ID!, mode: BrandShippingMode!): EcommBrand!
    "Partner: save the brand's ShipRocket API user and check it against ShipRocket right away."
    connectBrandShiprocket(brand_doc_id: ID!, input: BrandShiprocketInput!): BrandIntegrationStatus!
    "Partner: save the brand's Razorpay keys and check them against Razorpay right away."
    connectBrandRazorpay(brand_doc_id: ID!, input: BrandRazorpayInput!): BrandIntegrationStatus!
    "Partner: check the saved credential again without changing it."
    recheckBrandIntegration(brand_doc_id: ID!, provider: BrandIntegrationProvider!): BrandIntegrationStatus!
    "Partner: forget the saved credential. The brand drops out of review until it is reconnected."
    disconnectBrandIntegration(brand_doc_id: ID!, provider: BrandIntegrationProvider!): BrandIntegrationStatus!
    "Partner: accept the Brand Consent and sign it by typing their full name. Recorded in the Legal acceptance log."
    signBrandConsent(brand_doc_id: ID!, signed_name: String!): BrandConsent!
    "Partner: delete an OWN brand. Refused for an approved brand that still has products — deactivate it instead."
    deleteMyEcommBrand(brand_doc_id: ID!): Boolean!
    "Products portal: check a submitted brand's credential against the vendor during review."
    reviewBrandIntegration(brand_doc_id: ID!, provider: BrandIntegrationProvider!): BrandIntegrationStatus!
    """
    Products portal: switch a brand's ShipRocket account between sandbox (test
    orders only) and live, and check it again. The partner's saved connection
    the brand uses is switched with it, so the two never disagree.
    """
    setBrandShiprocketSandbox(brand_doc_id: ID!, sandbox: Boolean!): BrandIntegrationStatus!
    "Products portal: delete a brand that is not approved (or approved with no products). The owner is told."
    adminDeleteEcommBrand(brand_doc_id: ID!, notes: String): Boolean!
    "Partner: add (omit id) or update a saved connection and check it against the vendor right away."
    savePartnerIntegration(id: ID, provider: BrandIntegrationProvider!, input: PartnerIntegrationInput!): PartnerIntegration!
    "Partner: check a saved connection again; every brand using it takes the new result."
    recheckPartnerIntegration(id: ID!): PartnerIntegration!
    "Partner: delete a saved connection. Refused while a brand uses it."
    deletePartnerIntegration(id: ID!): Boolean!
    "Partner: pick a saved connection (one that passed its check) for a brand."
    useBrandIntegration(brand_doc_id: ID!, provider: BrandIntegrationProvider!, integration_id: ID!): BrandIntegrationStatus!
  }
`;
