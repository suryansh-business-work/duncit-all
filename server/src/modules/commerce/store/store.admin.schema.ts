/**
 * The pet store's OPERATOR API — what ecomm-portal.duncit.com reads and writes.
 * Every field here needs ECOMM_STORE_MANAGER (or SUPER_ADMIN) — never the
 * Partner Brand role ECOMM_MANAGER.
 */
export const storeAdminTypeDefs = /* GraphQL */ `
  type StoreSettings {
    store_enabled: Boolean!
    store_name: String!
    tagline: String!
    logo_url: String!
    favicon_url: String!
    support_email: String!
    support_phone: String!
    whatsapp_number: String!
    announcement_enabled: Boolean!
    announcement_text: String!
    announcement_link: String!
    guest_checkout_enabled: Boolean!
    "The Tech-portal Razorpay account online payments use; empty = the default one."
    razorpay_account: String!
    cod_enabled: Boolean!
    cod_fee: Float!
    cod_min_order: Float!
    cod_max_order: Float!
    cod_requires_otp: Boolean!
    cod_blocked_pincodes: [String!]!
    prepaid_discount_pct: Float!
    min_order_value: Float!
    free_shipping_above: Float!
    flat_shipping_fee: Float!
    max_qty_per_line: Int!
    returns_enabled: Boolean!
    return_window_days: Int!
    return_reasons: [String!]!
    cancel_reasons: [String!]!
    restock_on_cancel: Boolean!
    autoship_enabled: Boolean!
    autoship_discount_pct: Float!
    autoship_frequencies: [Int!]!
    seo_title: String!
    seo_description: String!
    og_image_url: String!
    shipping_policy_html: String!
    returns_policy_html: String!
    terms_html: String!
    about_html: String!
    social_links: [StoreSocialLink!]!
    payment_badges: [StorePaymentBadge!]!
    "The store's Google Analytics tag (the ECOMM website tag of Analytics > Google Analytics); empty when none is live."
    ga_measurement_id: String!
    "The Meta Pixel the store's pages load; empty when none."
    meta_pixel_id: String!
    home_greeting: String!
    nav_links: [StoreNavLink!]!
    footer_links: [StoreNavLink!]!
    "The clubs (by slug) whose upcoming pods the store lists as pet pods."
    pet_pod_clubs: [String!]!
    serviceable_pincodes_enabled: Boolean! @deprecated(reason: "Read storeServiceablePincodesTable.")
    serviceable_pincodes: [String!]! @deprecated(reason: "Read storeServiceablePincodesTable.")
    occasions: [StoreOccasion!]!
    updated_at: String!
  }

  input StoreSocialLinkInput {
    label: String!
    url: String!
  }

  enum StoreLinkTargetGroup {
    PET_TYPE
    CATEGORY
    COLLECTION
    BRAND
    PAGE
    BLOG
  }

  "A storefront page a home tile or banner can link to: its name and its same-site path."
  type StoreLinkTarget {
    group: StoreLinkTargetGroup!
    label: String!
    path: String!
  }

  input StoreNavLinkInput {
    label: String!
    "A same-site path (/deals) or an https URL; anything else is dropped on save."
    link: String!
  }

  input StorePaymentBadgeInput {
    label: String!
    image_url: String!
  }

  "A festive window: while it is open the store swaps its logo, favicon and background and wears its theme."
  type StoreOccasion {
    slug: String!
    label: String!
    theme: StoreOccasionTheme!
    effects_enabled: Boolean!
    greeting: String!
    starts_at: String!
    ends_at: String!
    logo_url: String!
    favicon_url: String!
    background_url: String!
    background_color: String!
    announcement_text: String!
    is_active: Boolean!
    sort_order: Int!
  }

  input StoreOccasionInput {
    "Blank mints one from the label."
    slug: String
    label: String!
    "Omitted keeps NONE, the house look."
    theme: StoreOccasionTheme
    "Off plays no animation; omitted = on."
    effects_enabled: Boolean
    greeting: String
    starts_at: String!
    ends_at: String!
    logo_url: String
    favicon_url: String
    background_url: String
    "A CSS colour; blank keeps the store's own page colour."
    background_color: String
    "Replaces the announcement bar while the occasion is on; blank leaves it."
    announcement_text: String
    is_active: Boolean
    "Higher wins when two windows overlap."
    sort_order: Int
  }

  "One of the store's own pages — a policy, a guide, an about page — beyond the four built-in ones."
  type StoreAdminPage {
    id: ID!
    title: String!
    slug: String!
    content_html: String!
    show_in_footer: Boolean!
    is_active: Boolean!
    sort_order: Int!
    seo_title: String!
    seo_description: String!
    updated_at: String!
  }

  input StorePageInput {
    title: String!
    slug: String
    content_html: String
    show_in_footer: Boolean
    is_active: Boolean
    seo_title: String
    seo_description: String
  }

  input StoreFaqInput {
    question: String!
    answer: String!
  }

  "Every field optional — only what is sent changes."
  input StoreSettingsInput {
    store_enabled: Boolean
    store_name: String
    tagline: String
    logo_url: String
    favicon_url: String
    support_email: String
    support_phone: String
    whatsapp_number: String
    announcement_enabled: Boolean
    announcement_text: String
    announcement_link: String
    guest_checkout_enabled: Boolean
    "A Tech-portal Razorpay entry id, or empty for the default one."
    razorpay_account: String
    cod_enabled: Boolean
    cod_fee: Float
    cod_min_order: Float
    cod_max_order: Float
    cod_requires_otp: Boolean
    cod_blocked_pincodes: [String!]
    prepaid_discount_pct: Float
    min_order_value: Float
    free_shipping_above: Float
    flat_shipping_fee: Float
    max_qty_per_line: Int
    returns_enabled: Boolean
    return_window_days: Int
    return_reasons: [String!]
    cancel_reasons: [String!]
    restock_on_cancel: Boolean
    autoship_enabled: Boolean
    autoship_discount_pct: Float
    "Weeks, 1-26."
    autoship_frequencies: [Int!]
    seo_title: String
    seo_description: String
    og_image_url: String
    shipping_policy_html: String
    returns_policy_html: String
    terms_html: String
    about_html: String
    social_links: [StoreSocialLinkInput!]
    payment_badges: [StorePaymentBadgeInput!]
    "A GA4 measurement ID (G-…) for the store's pages; empty switches the store's tag off."
    ga_measurement_id: String
    "A Meta Pixel ID (digits) for the store's pages; empty loads none."
    meta_pixel_id: String
    home_greeting: String
    nav_links: [StoreNavLinkInput!]
    footer_links: [StoreNavLinkInput!]
    pet_pod_clubs: [String!]
    "Ignored: serviceable pincodes are saved with storeSaveServiceablePincode."
    serviceable_pincodes_enabled: Boolean
    "Ignored: serviceable pincodes are saved with storeSaveServiceablePincode."
    serviceable_pincodes: [String!]
    occasions: [StoreOccasionInput!]
  }

  type StoreAdminPetType {
    id: ID!
    name: String!
    slug: String!
    icon_url: String!
    image_url: String!
    description: String!
    sort_order: Int!
    is_active: Boolean!
    "The categories filed under this pet — the ones its page and menu show."
    category_ids: [ID!]!
  }

  input StorePetTypeInput {
    name: String!
    slug: String
    icon_url: String
    image_url: String
    description: String
    is_active: Boolean
    "When sent, exactly these categories are filed under the pet (others are unfiled from it)."
    category_ids: [ID!]
  }

  type StoreAdminCategory {
    id: ID!
    name: String!
    slug: String!
    parent_id: ID
    image_url: String!
    banner_url: String!
    description: String!
    pet_type_ids: [ID!]!
    sort_order: Int!
    is_active: Boolean!
    show_in_menu: Boolean!
    seo_title: String!
    seo_description: String!
  }

  input StoreCategoryInput {
    name: String!
    slug: String
    parent_id: ID
    image_url: String
    banner_url: String
    description: String
    pet_type_ids: [ID!]
    is_active: Boolean
    show_in_menu: Boolean
    seo_title: String
    seo_description: String
  }

  type StoreFacetOption {
    label: String!
    slug: String!
  }

  "Where a filter's options come from."
  enum StoreFacetSource {
    "Typed under Filters."
    OPTIONS
    "Every breed listed under Breeds."
    BREEDS
    "The colours or sizes the products' own versions come in; the filter's slug names which."
    VARIANTS
  }

  type StoreFacet {
    id: ID!
    name: String!
    slug: String!
    options: [StoreFacetOption!]!
    source: StoreFacetSource!
    "A product with nothing chosen suits every option."
    blank_suits_all: Boolean!
    "The pets it is a filter for; empty = every pet."
    pet_type_ids: [ID!]!
    sort_order: Int!
    is_active: Boolean!
  }

  input StoreFacetOptionInput {
    label: String!
    slug: String
  }

  input StoreFacetInput {
    name: String!
    slug: String
    "Needed for OPTIONS; the other sources fill their own list."
    options: [StoreFacetOptionInput!]!
    source: StoreFacetSource
    blank_suits_all: Boolean
    pet_type_ids: [ID!]
    is_active: Boolean
  }

  enum StoreCollectionMode {
    "Hand-picked products."
    MANUAL
    "Every listed product matching the rules."
    SMART
  }

  type StoreCollectionRules {
    pet_type_ids: [ID!]!
    category_ids: [ID!]!
    brand_ids: [ID!]!
    tags: [String!]!
    min_discount_pct: Float!
    max_price: Float!
    featured_only: Boolean!
    in_stock_only: Boolean!
  }

  type StoreAdminCollection {
    id: ID!
    name: String!
    slug: String!
    description: String!
    image_url: String!
    banner_url: String!
    mode: StoreCollectionMode!
    product_ids: [ID!]!
    rules: StoreCollectionRules!
    sort_order: Int!
    is_active: Boolean!
    seo_title: String!
    seo_description: String!
  }

  input StoreCollectionRulesInput {
    pet_type_ids: [ID!]
    category_ids: [ID!]
    brand_ids: [ID!]
    tags: [String!]
    min_discount_pct: Float
    max_price: Float
    featured_only: Boolean
    in_stock_only: Boolean
  }

  input StoreCollectionInput {
    name: String!
    slug: String
    description: String
    image_url: String
    banner_url: String
    mode: StoreCollectionMode!
    product_ids: [ID!]
    rules: StoreCollectionRulesInput
    is_active: Boolean
    seo_title: String
    seo_description: String
  }

  "Where a PRODUCT_SLIDER takes its products from."
  enum StoreSectionProductSource {
    MANUAL
    COLLECTION
    CATEGORY
    BESTSELLING
    NEWEST
    DISCOUNT
    FEATURED
  }

  "A Duncit club the operator can pick for the store's pet pods."
  type StorePodClub {
    slug: String!
    name: String!
  }

  type StoreAdminSection {
    id: ID!
    page: StoreSectionPage!
    kind: StoreHomeSectionKind!
    title: String!
    subtitle: String!
    items: [StoreSectionItem!]!
    collection_id: ID
    category_ids: [ID!]!
    product_limit: Int!
    discount_tiers: [Int!]!
    product_source: StoreSectionProductSource!
    product_ids: [ID!]!
    sort_order: Int!
    is_active: Boolean!
    starts_at: String
    ends_at: String
  }

  input StoreSectionItemInput {
    eyebrow: String
    title: String
    subtitle: String
    image_url: String
    mobile_image_url: String
    dark_image_url: String
    dark_mobile_image_url: String
    video_url: String
    cta_label: String
    link: String
  }

  input StoreSectionInput {
    "Omitted: HOME for a new section, unchanged for an existing one."
    page: StoreSectionPage
    kind: StoreHomeSectionKind!
    title: String
    subtitle: String
    items: [StoreSectionItemInput!]
    collection_id: ID
    category_ids: [ID!]
    product_limit: Int
    "FLASH_SALE tabs, 1-90 percent."
    discount_tiers: [Int!]
    product_source: StoreSectionProductSource
    "MANUAL slider: the picked products, in order."
    product_ids: [ID!]
    is_active: Boolean
    starts_at: String
    ends_at: String
  }

  "DRAFT is saved but not on the store; PUBLISHED is on sale; ARCHIVED is retired."
  enum StoreProductStatus {
    DRAFT
    PUBLISHED
    ARCHIVED
  }

  "A fact a product page must state."
  enum StoreProductFact {
    seller
    manufacturer
    country_of_origin
    "Only for goods made outside India."
    importer
    net_quantity
    best_before
    customer_care
    return_shipping
  }

  type StoreAdminProductRow {
    id: ID!
    product_name: String!
    sku: String!
    brand_id: ID
    brand_name: String!
    image_url: String!
    price: Float!
    "The lead variant's MRP, else the product's (0 = none)."
    mrp: Float!
    available: Int!
    "Packaging values still missing before this product can ship with ShipRocket (empty = ready)."
    packaging_missing: [String!]!
    "Facts its page must still state: a product not live yet cannot be published without them (empty = complete)."
    facts_missing: [StoreProductFact!]!
    "What a courier bills for one unit: the higher of packed and volumetric weight."
    chargeable_weight_kg: Float!
    variant_count: Int!
    status: StoreProductStatus!
    "False until a Duncit warehouse is picked — a product cannot be published without one."
    has_warehouse: Boolean!
    slug: String!
    title: String!
    badge: String!
    featured: Boolean!
    sort_rank: Int!
    pet_type_ids: [ID!]!
    category_ids: [ID!]!
    sold_count: Int!
    view_count: Int!
    wishlist_count: Int!
    published_at: String
    updated_at: String!
  }

  type StoreAdminProductTablePage {
    rows: [StoreAdminProductRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StoreAdminProductVariant {
    id: ID!
    option_label: String!
    sku: String!
    price: Float!
    mrp: Float!
    "Charged instead of price inside the product's sale window; 0 = none."
    sale_price: Float!
    stock: Int!
    images: [String!]!
    weight_kg: Float!
    length_cm: Float!
    breadth_cm: Float!
    height_cm: Float!
  }

  type StoreFacetValue {
    facet_id: ID!
    values: [String!]!
  }

  "One ecomm product, everything the editor page shows and saves back."
  type StoreAdminProduct {
    id: ID!
    product_name: String!
    sku: String!
    brand_id: ID
    brand_name: String!
    image_url: String!
    price: Float!
    mrp: Float!
    available: Int!
    variant_count: Int!
    status: StoreProductStatus!
    has_warehouse: Boolean!
    slug: String!
    title: String!
    badge: String!
    featured: Boolean!
    sort_rank: Int!
    pet_type_ids: [ID!]!
    category_ids: [ID!]!
    sold_count: Int!
    view_count: Int!
    wishlist_count: Int!
    published_at: String
    updated_at: String!
    short_description: String!
    description: String!
    images: [String!]!
    stock: Int!
    low_stock_alert: Int!
    weight_kg: Float!
    length_cm: Float!
    breadth_cm: Float!
    height_cm: Float!
    package_type: PackageType!
    "HSN code for the GST invoice."
    hsn_code: String!
    is_fragile: Boolean!
    is_liquid: Boolean!
    shelf_life_days: Int
    "L x B x H / 5000 of the packed parcel."
    volumetric_weight_kg: Float!
    "What a courier bills: the higher of the packed weight and the volumetric weight."
    chargeable_weight_kg: Float!
    "Packaging values still missing before this product can be published (empty = ready)."
    packaging_missing: [String!]!
    warehouse_id: ID
    "What the variants differ by, e.g. Size."
    variant_option: String!
    variants: [StoreAdminProductVariant!]!
    facet_values: [StoreFacetValue!]!
    highlights: [String!]!
    specifications: [StoreSpec!]!
    ingredients: String!
    feeding_guide: String!
    care_instructions: String!
    seo_title: String!
    seo_description: String!
    search_keywords: [String!]!
    video_url: String!
    cod_available: Boolean!
    returnable: Boolean!
    return_window_days: Int
    max_per_order: Int!
    "A short offer line shown beside the price, e.g. Buy 2, get 1 free."
    offer_text: String!
    "The products picked to go with this one."
    pairs_with: [ID!]!
    faqs: [StoreFaq!]!
    "Charged instead of price inside the sale window; 0 = none."
    sale_price: Float!
    sale_starts_at: String
    "The server stops charging and showing the sale price at this moment."
    sale_ends_at: String
    facts: StoreProductFacts!
    "Facts its page must still state (empty = complete)."
    facts_missing: [StoreProductFact!]!
  }

  input StoreProductFactsInput {
    seller: String
    manufacturer: String
    importer: String
    country_of_origin: String
    net_quantity: String
    best_before: String
    customer_care: String
    return_shipping: String
    warranty: String
  }

  input StoreFacetValueInput {
    facet_id: ID!
    values: [String!]!
  }

  input StoreSpecInput {
    label: String!
    value: String!
  }

  input StoreAdminVariantInput {
    "An existing variant's id — omitted for a new one."
    id: ID
    option_label: String!
    sku: String
    price: Float!
    mrp: Float
    "Below price; needs the product's sale_ends_at."
    sale_price: Float
    stock: Int!
    images: [String!]
    weight_kg: Float
    length_cm: Float
    breadth_cm: Float
    height_cm: Float
  }

  input StoreAdminProductInput {
    product_name: String!
    "Blank mints a PET-XXXXXX code."
    sku: String
    brand_id: ID
    short_description: String
    description: String
    images: [String!]
    "Ignored when there are variants — each variant carries its own price."
    price: Float
    stock: Int
    low_stock_alert: Int
    weight_kg: Float
    length_cm: Float
    breadth_cm: Float
    height_cm: Float
    "How a unit is packed (default BOX)."
    package_type: PackageType
    "4-8 digits (pet food 2309, toys 9503). Required to publish."
    hsn_code: String
    is_fragile: Boolean
    is_liquid: Boolean
    "Days a sealed unit stays good; null when it does not expire."
    shelf_life_days: Int
    warehouse_id: ID
    variant_option: String
    variants: [StoreAdminVariantInput!]
    slug: String
    title: String
    pet_type_ids: [ID!]
    category_ids: [ID!]
    facet_values: [StoreFacetValueInput!]
    mrp: Float
    highlights: [String!]
    specifications: [StoreSpecInput!]
    ingredients: String
    feeding_guide: String
    care_instructions: String
    "Ignored: a best seller is worked out from units sold."
    badge: String
    featured: Boolean
    sort_rank: Int
    seo_title: String
    seo_description: String
    search_keywords: [String!]
    video_url: String
    cod_available: Boolean
    returnable: Boolean
    "Null uses the store default."
    return_window_days: Int
    max_per_order: Int
    offer_text: String
    "Up to three products that go well with it; left out, the picks stay as they are."
    pairs_with: [ID!]
    faqs: [StoreFaqInput!]
    "Below price; needs sale_ends_at. With variants, set it on each variant instead."
    sale_price: Float
    sale_starts_at: String
    "When the sale price stops, required with a sale price."
    sale_ends_at: String
    "Every fact but importer is required before a new product can be published; importer when it is made outside India."
    facts: StoreProductFactsInput
  }

  "One of Duncit's own warehouses — where a store product ships from."
  type StoreWarehouse {
    id: ID!
    nickname: String!
    city: String!
    pincode: String!
    is_default: Boolean!
    "Registered with ShipRocket, so parcels can be picked up from it."
    shiprocket_ready: Boolean!
  }

  enum StoreRazorpayMode {
    LIVE
    TEST
    UNKNOWN
  }

  "A Razorpay account from the Tech portal's RAZORPAY entries. Never carries a secret."
  type StoreRazorpayAccount {
    id: ID!
    name: String!
    "The key id, shortened — which account this is at a glance."
    key_hint: String!
    mode: StoreRazorpayMode!
    is_default: Boolean!
    is_active: Boolean!
  }

  type StoreAdminBrand {
    id: ID!
    name: String!
    slug: String!
    logo_url: String!
    tagline: String!
    description: String!
    sort_order: Int!
    is_active: Boolean!
  }

  input StoreBrandInput {
    name: String!
    slug: String
    logo_url: String
    tagline: String
    description: String
    is_active: Boolean
  }

  input StoreBannerInput {
    kind: StoreBannerKind!
    name: String!
    is_active: Boolean
    dismissible: Boolean
    theme: String
    text: String
    icon: String
    link: String
    link_label: String
    terms_link: String
    terms_label: String
    animation: String
    marquee_speed: String
    marquee_direction: String
    pages: [String!]
    position: String
    style: String
    heading: String
    body: String
    image_url: String
    mobile_image_url: String
    dark_image_url: String
    dark_mobile_image_url: String
    image_alt: String
    starts_at: String
    ends_at: String
  }

  input StoreBlogPostInput {
    title: String!
    slug: String
    topic: String
    excerpt: String
    content_html: String
    image_url: String
    dark_image_url: String
    image_alt: String
    is_active: Boolean
    published_at: String
    seo_title: String
    seo_description: String
  }

  input StoreComboItemInput {
    product_id: ID!
    "The size or colour in the set; required for a product that has them."
    variant_id: String
    "1 to 10; left out it is 1."
    qty: Int
  }

  input StoreComboInput {
    name: String!
    slug: String
    description: String
    image_url: String
    offer_type: StoreComboOfferType!
    "Percent off the set (1 to 90), or the set's price in rupees."
    offer_value: Float!
    "Let coupons come off the products in the set too. Off unless true."
    allow_coupon: Boolean
    "One to six products, at least two units in all."
    items: [StoreComboItemInput!]!
    starts_at: String
    ends_at: String
    is_active: Boolean
  }

  "The popup's settings."
  type StoreOfferPopupSettings {
    enabled: Boolean!
    coupon_code: String!
    delay_seconds: Int!
    body: String!
    gift_label: String!
    gift_url: String!
    whatsapp_text: String!
    email_text: String!
  }

  input StoreOfferPopupInput {
    enabled: Boolean!
    "A store coupon's code. It must work today for the popup to be on."
    coupon_code: String!
    "20 to 600."
    delay_seconds: Int!
    body: String
    gift_label: String
    gift_url: String
    whatsapp_text: String!
    email_text: String!
  }

  enum StoreOfferChannel {
    WHATSAPP
    EMAIL
  }

  "Someone who asked for the popup's code. An agreed_at that is null means they did not say yes to that channel: do not write to them there."
  type StoreOfferContact {
    id: ID!
    name: String!
    email: String!
    phone: String!
    whatsapp_agreed_at: String
    "The words they agreed to."
    whatsapp_text: String!
    email_agreed_at: String
    email_text: String!
    coupon_code: String!
    created_at: String!
  }

  type StoreOfferContactTablePage {
    rows: [StoreOfferContact!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StoreNamedBreedCount {
    name: String!
    pet: StoreBreedPet!
    "How many shoppers typed it."
    count: Int!
  }

  input StoreBreedInput {
    name: String!
    pet: StoreBreedPet!
    image_url: String!
    is_active: Boolean
  }

  type StoreOrderTablePage {
    rows: [ProductOrder!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StoreAdminPayment {
    id: ID!
    payment_id: String!
    invoice_no: String!
    status: String!
    gateway: String!
    total: Float!
    coupon_code: String!
    coupon_discount: Float!
    coins_redeemed: Int!
    combo_discount: Float!
    prepaid_discount: Float!
    cod_fee: Float!
    refunded_amount: Float!
    paid_at: String
  }

  type StoreAdminOrder {
    order: ProductOrder!
    payment: StoreAdminPayment
    return_ids: [ID!]!
    customer_order_count: Int!
    is_guest: Boolean!
  }

  type StoreReturnTablePage {
    rows: [StoreReturn!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input StoreReturnUpdateInput {
    status: StoreReturnStatus!
    "Shown to the buyer in the update email."
    note: String
    refund_amount: Float
    refund_mode: StoreRefundMode
    "On RECEIVED: put the units back into stock."
    restock: Boolean
  }

  type StoreCustomerRow {
    id: ID!
    email: String!
    name: String!
    phone: String!
    is_guest: Boolean!
    user_id: ID
    orders: Int!
    cancelled: Int!
    spent: Float!
    last_order_at: String!
    first_order_at: String!
  }

  type StoreCustomerTablePage {
    rows: [StoreCustomerRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StoreCartRow {
    id: ID!
    email: String!
    phone: String!
    is_guest: Boolean!
    item_count: Int!
    value: Float!
    items: [String!]!
    last_activity_at: String!
    reminded_at: String
    created_at: String!
  }

  type StoreCartTablePage {
    rows: [StoreCartRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StoreStockAlertRow {
    id: ID!
    email: String!
    product_id: ID!
    product_name: String!
    variant_id: String!
    notified_at: String
    created_at: String!
  }

  type StoreStockAlertTablePage {
    rows: [StoreStockAlertRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A pincode the store delivers to; once any exist, only the active ones are served."
  type StoreServiceablePincode {
    id: ID!
    pincode: String!
    area: String!
    city: String!
    state: String!
    is_active: Boolean!
    created_at: String!
  }

  type StoreServiceablePincodeTablePage {
    rows: [StoreServiceablePincode!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input StoreServiceablePincodeInput {
    "Six digits."
    pincode: String!
    area: String
    city: String
    state: String
    is_active: Boolean
  }

  type StoreReviewRow {
    id: ID!
    product_id: ID!
    product_name: String!
    user_name: String!
    rating: Int!
    comment: String!
    images: [String!]!
    seller_reply: String!
    status: ReviewStatus!
    verified_buyer: Boolean!
    created_at: String!
  }

  "A review of the store itself: a shopper's own, or one an operator added."
  type StoreFeedback {
    id: ID!
    name: String!
    rating: Int!
    comment: String!
    source: StoreFeedbackSource!
    status: ReviewStatus!
    "A signed-in shopper wrote it, so its words cannot be edited."
    by_shopper: Boolean!
    created_at: String!
  }

  input StoreFeedbackInput {
    name: String!
    rating: Int!
    comment: String!
    source: StoreFeedbackSource!
  }

  type StoreReviewTablePage {
    rows: [StoreReviewRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type StoreDashboardPoint {
    date: String!
    orders: Int!
    revenue: Float!
  }

  type StoreTopProduct {
    product_id: ID!
    name: String!
    image_url: String!
    units: Int!
    revenue: Float!
  }

  type StoreStatusCount {
    status: String!
    count: Int!
  }

  type StoreDashboard {
    days: Int!
    orders: Int!
    cancelled: Int!
    delivered: Int!
    revenue: Float!
    average_order_value: Float!
    units: Int!
    cod_share_pct: Int!
    customers: Int!
    new_customers: Int!
    series: [StoreDashboardPoint!]!
    top_products: [StoreTopProduct!]!
    statuses: [StoreStatusCount!]!
    to_ship: Int!
    returns_open: Int!
    out_of_stock: Int!
    low_stock: Int!
    abandoned_carts: Int!
    listed_products: Int!
  }

  "An Autoship subscription as the console lists it."
  type StoreAdminSubscriptionRow {
    id: ID!
    buyer_name: String!
    buyer_email: String!
    product_id: ID!
    product_name: String!
    variant_label: String!
    qty: Int!
    frequency_weeks: Int!
    mode: StoreSubscriptionMode!
    status: StoreSubscriptionStatus!
    next_run_at: String
    last_run_at: String
    last_order_no: String!
    run_count: Int!
    "Consecutive automatic cycles that could not be booked."
    failures: Int!
    created_at: String!
  }

  type StoreSubscriptionTablePage {
    rows: [StoreAdminSubscriptionRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  extend type Query {
    "The ecomm store's festive windows, managed in Marketing → Occasions (store operators and marketing)."
    storeOccasions: [StoreOccasion!]!
    storeAdminSettings: StoreSettings!
    storeAdminPetTypes: [StoreAdminPetType!]!
    storeAdminCategories: [StoreAdminCategory!]!
    storeAdminFacets: [StoreFacet!]!
    storeAdminCollections: [StoreAdminCollection!]!
    storeAdminCollection(id: ID!): StoreAdminCollection!
    "What a collection shows on the store right now."
    storeAdminCollectionPreview(slug: String!): [StoreProductCard!]!
    "Cards for picked product ids, in the order given."
    storeAdminPickerProducts(ids: [ID!]!): [StoreProductCard!]!
    "One page's sections; omitted = the home page."
    storeAdminSections(page: StoreSectionPage): [StoreAdminSection!]!
    storeAdminProductsTable(query: TableQueryInput): StoreAdminProductTablePage!
    storeAdminProduct(id: ID!): StoreAdminProduct!
    storeAdminWarehouses: [StoreWarehouse!]!
    storeAdminBrands: [StoreAdminBrand!]!
    "Every strip or page banner, live or not, in the store's order."
    storeAdminBanners(kind: StoreBannerKind!): [StoreBanner!]!
    "Every post of the store's own blog, live or not."
    storeAdminBlogPosts: [StoreBlogPost!]!
    "Every combo offer, live or not, priced from its products today."
    storeAdminCombos: [StoreCombo!]!
    "Every breed on the breed page with its votes, live or not."
    storeAdminBreeds: [StoreBreed!]!
    "Breeds shoppers typed under Other because they are not on the list, most asked for first."
    storeAdminNamedBreeds: [StoreNamedBreedCount!]!
    "The first-order popup's settings: whether it is on, its coupon code, timing and words."
    storeAdminOfferPopup: StoreOfferPopupSettings!
    "With agreed, only the people who said yes to that channel."
    storeOfferContactsTable(query: TableQueryInput, agreed: StoreOfferChannel): StoreOfferContactTablePage!
    storeAdminPages: [StoreAdminPage!]!
    "Every live storefront page the store's data makes (pets, aisles, collections, brands, pages), for link pickers."
    storeAdminLinkTargets: [StoreLinkTarget!]!
    "The Duncit clubs whose pods the store can list as pet pods, by name."
    storeAdminPodClubs: [StorePodClub!]!
    "The Razorpay accounts the store can take online payments with."
    storeAdminRazorpayAccounts: [StoreRazorpayAccount!]!
    "Every payment the pet store took, for its Logs › Payment logs page."
    storePaymentsTable(query: TableQueryInput): PaymentTablePage!
    storeOrdersTable(query: TableQueryInput): StoreOrderTablePage!
    storeAdminOrder(id: ID!): StoreAdminOrder!
    storeCustomerOrders(email: String!): [ProductOrder!]!
    storeReturnsTable(query: TableQueryInput): StoreReturnTablePage!
    storeAdminReturn(id: ID!): StoreReturn!
    storeReturnsForOrder(order_id: ID!): [StoreReturn!]!
    storeCustomersTable(query: TableQueryInput): StoreCustomerTablePage!
    storeCartsTable(query: TableQueryInput, abandoned_only: Boolean): StoreCartTablePage!
    storeStockAlertsTable(query: TableQueryInput): StoreStockAlertTablePage!
    "Reviews of the store itself, the waiting ones first."
    storeAdminFeedback(status: ReviewStatus): [StoreFeedback!]!
    storeReviewsTable(query: TableQueryInput): StoreReviewTablePage!
    storeCouponsTable(query: TableQueryInput): CouponTablePage!
    storeServiceablePincodesTable(query: TableQueryInput): StoreServiceablePincodeTablePage!
    storeDashboard(days: Int): StoreDashboard!
    storeSubscriptionsTable(query: TableQueryInput): StoreSubscriptionTablePage!
    "Packaging of every approved product and variant (or just product_ids), for the CSV export."
    storePackagingExport(product_ids: [ID!]): [StorePackagingRow!]!
  }

  "A product's (or one variant's) packaging, as the CSV export carries it."
  type StorePackagingRow {
    product_id: ID!
    "Empty on the product's own row."
    variant_id: String!
    sku: String!
    product_name: String!
    variant_label: String!
    weight_kg: Float!
    length_cm: Float!
    breadth_cm: Float!
    height_cm: Float!
    package_type: PackageType!
    hsn_code: String!
    is_fragile: Boolean!
    is_liquid: Boolean!
    shelf_life_days: Int
    volumetric_weight_kg: Float!
    chargeable_weight_kg: Float!
    missing: [String!]!
  }

  "Packaging values to set on many products at once; a value left out keeps the saved one."
  input StorePackagingInput {
    weight_kg: Float
    length_cm: Float
    breadth_cm: Float
    height_cm: Float
    package_type: PackageType
    hsn_code: String
    is_fragile: Boolean
    is_liquid: Boolean
    shelf_life_days: Int
  }

  "One CSV row: a product or variant SKU and the values to set on it."
  input StorePackagingImportRow {
    sku: String!
    weight_kg: Float
    length_cm: Float
    breadth_cm: Float
    height_cm: Float
    package_type: PackageType
    hsn_code: String
    is_fragile: Boolean
    is_liquid: Boolean
    shelf_life_days: Int
  }

  type StorePackagingImportError {
    "The CSV line (1 is the header)."
    row: Int!
    sku: String!
    message: String!
  }

  type StorePackagingImportResult {
    updated: Int!
    errors: [StorePackagingImportError!]!
  }

  extend type Mutation {
    "Set the same packaging on many products. Answers how many changed."
    storeBulkSetPackaging(product_ids: [ID!]!, input: StorePackagingInput!): Int!
    "Apply a packaging CSV, matched by product or variant SKU."
    storeImportPackaging(rows: [StorePackagingImportRow!]!): StorePackagingImportResult!
    storeSaveSettings(input: StoreSettingsInput!): StoreSettings!
    "Replace the ecomm store's festive windows (Marketing → Occasions → Ecomm store). Up to 24; each needs a name and an end after its start."
    storeSaveOccasions(input: [StoreOccasionInput!]!): [StoreOccasion!]!
    storeSavePetType(id: ID, input: StorePetTypeInput!): StoreAdminPetType!
    storeDeletePetType(id: ID!): Boolean!
    storeReorderPetTypes(ids: [ID!]!): Boolean!
    storeSaveCategory(id: ID, input: StoreCategoryInput!): StoreAdminCategory!
    storeDeleteCategory(id: ID!): Boolean!
    storeReorderCategories(ids: [ID!]!): Boolean!
    storeSaveFacet(id: ID, input: StoreFacetInput!): StoreFacet!
    storeDeleteFacet(id: ID!): Boolean!
    storeReorderFacets(ids: [ID!]!): Boolean!
    storeSaveCollection(id: ID, input: StoreCollectionInput!): StoreAdminCollection!
    storeDeleteCollection(id: ID!): Boolean!
    storeReorderCollections(ids: [ID!]!): Boolean!
    storeSaveSection(id: ID, input: StoreSectionInput!): StoreAdminSection!
    storeDeleteSection(id: ID!): Boolean!
    storeReorderSections(ids: [ID!]!): Boolean!
    "Create (no id) or update an ecomm product. DRAFT saves what is filled in; PUBLISHED first checks it can be sold, then puts it on the store."
    storeSaveProduct(id: ID, input: StoreAdminProductInput!, status: StoreProductStatus!): StoreAdminProduct!
    "Publish, move to draft or archive many at once. Answers how many changed — a product not ready to publish is skipped."
    storeSetProductStatus(ids: [ID!]!, status: StoreProductStatus!): Int!
    storeSaveBrand(id: ID, input: StoreBrandInput!): StoreAdminBrand!
    storeDeleteBrand(id: ID!): Boolean!
    storeReorderBrands(ids: [ID!]!): Boolean!
    storeSaveBanner(id: ID, input: StoreBannerInput!): StoreBanner!
    storeDeleteBanner(id: ID!): Boolean!
    storeReorderBanners(ids: [ID!]!): Boolean!
    storeSaveBlogPost(id: ID, input: StoreBlogPostInput!): StoreBlogPost!
    storeDeleteBlogPost(id: ID!): Boolean!
    storeReorderBlogPosts(ids: [ID!]!): Boolean!
    storeSaveCombo(id: ID, input: StoreComboInput!): StoreCombo!
    storeDeleteCombo(id: ID!): Boolean!
    storeReorderCombos(ids: [ID!]!): Boolean!
    storeSaveBreed(id: ID, input: StoreBreedInput!): StoreBreed!
    storeDeleteBreed(id: ID!): Boolean!
    "Drop a typed name that is no breed."
    storeDismissNamedBreed(name: String!, pet: StoreBreedPet!): Boolean!
    storeReorderBreeds(ids: [ID!]!): Boolean!
    storeSaveOfferPopup(input: StoreOfferPopupInput!): StoreOfferPopupSettings!
    storeDeleteOfferContact(id: ID!): Boolean!
    storeSavePage(id: ID, input: StorePageInput!): StoreAdminPage!
    storeDeletePage(id: ID!): Boolean!
    storeReorderPages(ids: [ID!]!): Boolean!
    "Add pet types / categories to many products at once."
    storeBulkFile(product_ids: [ID!]!, pet_type_ids: [ID!], category_ids: [ID!]): Int!
    storeUpdateOrderStatus(id: ID!, status: FulfilmentStatus!, note: String): ProductOrder!
    storeAddOrderNote(id: ID!, text: String!): ProductOrder!
    storeAdminCancelOrder(id: ID!, reason: String!, refund_mode: StoreRefundMode!): ProductOrder!
    storeMarkCodCollected(id: ID!): ProductOrder!
    storeCreateShipment(id: ID!): ProductOrder!
    storeRefreshTracking(id: ID!): ProductOrder!
    storeUpdateReturn(id: ID!, input: StoreReturnUpdateInput!): StoreReturn!
    storeRemindCart(id: ID!): Boolean!
    "Email everyone whose product is back. Answers how many were sent."
    storeSendBackInStock: Int!
    storeDeleteReview(id: ID!): Boolean!
    storeReplyReview(id: ID!, reply: String!): Boolean!
    storeSetReviewStatus(id: ID!, status: ReviewStatus!): Boolean!
    storeSaveFeedback(id: ID, input: StoreFeedbackInput!): StoreFeedback!
    storeSetFeedbackStatus(id: ID!, status: ReviewStatus!): Boolean!
    storeDeleteFeedback(id: ID!): Boolean!
    "Create (no id) or update a STORE-scoped coupon."
    storeSaveCoupon(id: ID, input: CreateCouponInput!): Coupon!
    storeDeleteCoupon(id: ID!): Boolean!
    "Create (no id) or update one serviceable pincode."
    storeSaveServiceablePincode(id: ID, input: StoreServiceablePincodeInput!): StoreServiceablePincode!
    storeDeleteServiceablePincode(id: ID!): Boolean!
    storeAdminSetSubscriptionStatus(id: ID!, status: StoreSubscriptionStatus!): StoreAdminSubscriptionRow!
  }
`;
