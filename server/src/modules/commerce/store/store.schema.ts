/**
 * The pet store's PUBLIC API — what ecomm.duncit.com reads and writes.
 *
 * Browsing needs no account. A cart and a wishlist are addressed by the
 * signed-in account, or by `cart_token` (a random id the storefront keeps in
 * the browser) for a guest. Orders are read by their account, or by the
 * `access_key` a guest checkout hands back.
 */
export const storeTypeDefs = /* GraphQL */ `
  type StoreSocialLink {
    label: String!
    url: String!
  }

  "The store's public settings: identity, checkout rules and its own pages."
  type StorePublicSettings {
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
    cod_enabled: Boolean!
    cod_fee: Float!
    cod_requires_otp: Boolean!
    prepaid_discount_pct: Float!
    min_order_value: Float!
    free_shipping_above: Float!
    "What delivery starts from when the courier's own rate is not known yet."
    flat_shipping_fee: Float!
    "Names the wording of the store's terms, shipping and returns policies as they read now. Send it back when placing an order."
    terms_hash: String!
    "The policies a buyer agrees to when placing an order; title is blank for the built-in ones."
    checkout_policies: [StoreCheckoutPolicy!]!
    max_qty_per_line: Int!
    autoship_enabled: Boolean!
    autoship_discount_pct: Float!
    "Delivery intervals a subscription may choose, in weeks."
    autoship_frequencies: [Int!]!
    "How many days before each automatic order its buyer is emailed."
    autoship_reminder_days: Int!
    returns_enabled: Boolean!
    return_window_days: Int!
    return_reasons: [String!]!
    cancel_reasons: [String!]!
    seo_title: String!
    seo_description: String!
    og_image_url: String!
    shipping_policy_html: String!
    returns_policy_html: String!
    terms_html: String!
    about_html: String!
    social_links: [StoreSocialLink!]!
    "The payment methods the footer shows as accepted, with the marks the operator uploaded."
    payment_badges: [StorePaymentBadge!]!
    "The Meta Pixel every store page loads once marketing cookies are allowed; empty loads none."
    meta_pixel_id: String!
    "The phone home page's greeting line; blank shows the built-in one."
    home_greeting: String!
    "The desktop header's links after Shop by pet; empty lists the menu aisles."
    nav_links: [StoreNavLink!]!
    "Extra links in the footer's About column."
    footer_links: [StoreNavLink!]!
    currency_symbol: String!
    "On: no Razorpay account is configured and Finance's test switch is on, so checkout captures without taking money."
    dummy_mode: Boolean!
    "On: delivery is limited to an operator-kept pincode list (storePincodeServiceable says which)."
    serviceable_pincodes_enabled: Boolean!
    "The festive window open right now, if any — the store swaps its logo, favicon and background for it."
    active_occasion: StoreActiveOccasion
  }

  type StoreCheckoutPolicy {
    slug: String!
    title: String!
  }

  "A header or footer link: a same-site path or an https URL."
  type StoreNavLink {
    label: String!
    link: String!
  }

  "The storefront pages whose sections the operator arranges."
  enum StoreSectionPage {
    HOME
    DEALS
    ABOUT
  }

  type StorePaymentBadge {
    label: String!
    image_url: String!
  }

  "A festive look the storefront ships: its own colour tokens and light animation. NONE keeps the house look."
  enum StoreOccasionTheme {
    NONE
    DIWALI
    HOLI
    DUSSEHRA
    NAVRATRI
    DURGA_PUJA
    GANESH_CHATURTHI
    JANMASHTAMI
    MAKAR_SANKRANTI
    LOHRI
    PONGAL
    ONAM
    RAKSHA_BANDHAN
    KARWA_CHAUTH
    BAISAKHI
    GURU_NANAK_JAYANTI
    EID
    CHRISTMAS
    HALLOWEEN
    NEW_YEAR
    VALENTINES_DAY
    EASTER
    FRIENDSHIP_DAY
    MOTHERS_DAY
    FATHERS_DAY
    APRIL_FOOLS
    INDEPENDENCE_DAY
    REPUBLIC_DAY
    GANDHI_JAYANTI
    CHILDRENS_DAY
    WOMENS_DAY
    YOGA_DAY
    EARTH_DAY
    CHHATH_PUJA
  }

  type StoreActiveOccasion {
    slug: String!
    label: String!
    theme: StoreOccasionTheme!
    "Off: the theme's colours only, no animation."
    effects_enabled: Boolean!
    "A short festive line over the home page's first banner; blank shows none."
    greeting: String!
    logo_url: String!
    favicon_url: String!
    background_url: String!
    background_color: String!
    announcement_text: String!
    ends_at: String!
  }

  "One of the store's own pages, as the footer and menu link it."
  type StorePageLink {
    id: ID!
    title: String!
    slug: String!
  }

  type StorePage {
    id: ID!
    title: String!
    slug: String!
    content_html: String!
    seo_title: String!
    seo_description: String!
    updated_at: String!
  }

  type StoreFaq {
    question: String!
    answer: String!
  }

  "Whether the store delivers to a pincode, by the operator's list alone (the courier is asked at checkout)."
  type StorePincodeCheck {
    pincode: String!
    serviceable: Boolean!
    "False when the store serves every pincode the courier can reach."
    restricted: Boolean!
  }

  type StorePetType {
    id: ID!
    name: String!
    slug: String!
    icon_url: String!
    image_url: String!
    description: String!
  }

  type StoreCategory {
    id: ID!
    name: String!
    slug: String!
    parent_id: ID
    image_url: String!
    banner_url: String!
    description: String!
    pet_type_ids: [ID!]!
    seo_title: String!
    seo_description: String!
  }

  "A category in the header menu, with the categories beneath it."
  type StoreCategoryNode {
    id: ID!
    name: String!
    slug: String!
    parent_id: ID
    image_url: String!
    description: String!
    pet_type_ids: [ID!]!
    show_in_menu: Boolean!
    children: [StoreCategoryNode!]!
  }

  type StoreCollectionLink {
    id: ID!
    name: String!
    slug: String!
    image_url: String!
  }

  "One filter in a pet's menu, with the options that lead to some product."
  type StoreMenuGroup {
    name: String!
    "The filter's slug."
    facet: String!
    options: [StoreFacetOptionCount!]!
  }

  type StoreMenuBreed {
    id: ID!
    name: String!
    slug: String!
    image_url: String!
  }

  "What a pet's menu offers beside its aisles."
  type StorePetMenu {
    pet_type_id: ID!
    groups: [StoreMenuGroup!]!
    "The slug of the filter the breeds belong to; blank when the store has none."
    breed_facet: String!
    breeds: [StoreMenuBreed!]!
  }

  type StoreNavigation {
    pet_types: [StorePetType!]!
    pet_menus: [StorePetMenu!]!
    categories: [StoreCategoryNode!]!
    collections: [StoreCollectionLink!]!
    "The store's own pages that show in the footer, in order."
    pages: [StorePageLink!]!
  }

  "A product as a shelf card."
  type StoreProductCard {
    id: ID!
    slug: String!
    title: String!
    brand_id: ID
    brand_name: String!
    image_url: String!
    hover_image_url: String!
    price: Float!
    "The printed maximum retail price, shown as MRP; 0 when there is none."
    mrp: Float!
    "Percent below lowest_price_30d — never counted from the MRP. 0 when no earlier price is recorded."
    discount_pct: Int!
    "The lowest price of the 30 days before this price began; null when none is recorded."
    lowest_price_30d: Float
    "When the sale price ends, by the server's clock; null when it is the regular price."
    sale_ends_at: String
    has_variants: Boolean!
    "The variant the card's price and photo are for — what its add-to-cart button adds. Blank for a product with no variants."
    lead_variant_id: String!
    in_stock: Boolean!
    low_stock: Boolean!
    badge: String! @deprecated(reason: "Always blank: typed tags are no longer shown. Read is_bestseller.")
    "One of the shelf's best sellers, worked out from units sold."
    is_bestseller: Boolean!
    featured: Boolean!
    rating: Float!
    rating_count: Int!
    short_description: String!
    "A short offer line, e.g. Buy 2, get 1 free; blank when there is none."
    offer_text: String!
    "The sizes (or flavours) to pick from on the card; empty without variants."
    options: [StoreCardOption!]!
  }

  "One size a shopper can pick on the card itself."
  type StoreCardOption {
    variant_id: ID!
    label: String!
    price: Float!
    mrp: Float!
    "Percent below lowest_price_30d, as on the card."
    discount_pct: Int!
    lowest_price_30d: Float
    in_stock: Boolean!
  }

  type StoreFacetOptionCount {
    label: String!
    slug: String!
    count: Int!
    selected: Boolean!
  }

  type StoreFacetPanel {
    id: ID!
    name: String!
    slug: String!
    options: [StoreFacetOptionCount!]!
  }

  type StoreBrandCount {
    id: ID!
    name: String!
    count: Int!
    selected: Boolean!
  }

  type StorePetCount {
    id: ID!
    name: String!
    slug: String!
    count: Int!
    selected: Boolean!
  }

  enum StoreSort {
    RELEVANCE
    NEWEST
    PRICE_ASC
    PRICE_DESC
    BESTSELLING
    DISCOUNT
    RATING
  }

  type StoreSearchPage {
    items: [StoreProductCard!]!
    total: Int!
    page: Int!
    page_size: Int!
    sort: StoreSort!
    "The cheapest and dearest of this search, before its own price filter, so a range can be widened again."
    price_min: Float!
    price_max: Float!
    "How many of these products are on sale; 0 means the on-sale filter would show nothing."
    on_sale_count: Int!
    brands: [StoreBrandCount!]!
    facets: [StoreFacetPanel!]!
    pet_types: [StorePetCount!]!
  }

  input StoreFacetFilterInput {
    "The facet's slug."
    facet: String!
    "Option slugs — a product matches when it carries ANY of them."
    values: [String!]!
  }

  input StoreSearchInput {
    q: String
    "Pet type slug."
    pet_type: String
    "Category slug; its sub-categories are included."
    category: String
    "Collection slug."
    collection: String
    brand_ids: [ID!]
    facets: [StoreFacetFilterInput!]
    min_price: Float
    max_price: Float
    in_stock_only: Boolean
    on_sale: Boolean
    "At least this much below the lowest price of the last 30 days (a flash sale tab)."
    min_discount_pct: Int
    "A FLASH_SALE section's id: only products whose sale price ends with it; nothing once it has ended."
    flash_sale: ID
    sort: StoreSort
    page: Int
    page_size: Int
  }

  type StoreOptionValue {
    name: String!
    value: String!
  }

  type StoreVariant {
    id: ID!
    label: String!
    option_values: [StoreOptionValue!]!
    sku: String!
    price: Float!
    mrp: Float!
    discount_pct: Int!
    lowest_price_30d: Float
    sale_ends_at: String
    available: Int!
    in_stock: Boolean!
    images: [String!]!
    weight_kg: Float!
  }

  type StoreProductOption {
    name: String!
    values: [String!]!
  }

  type StoreBrandInfo {
    id: ID!
    name: String!
    "Public URL key — ecomm.duncit.com/brand/<slug>."
    slug: String!
    logo_url: String!
    tagline: String!
  }

  type StoreRef {
    id: ID!
    name: String!
    slug: String!
  }

  type StoreSpec {
    label: String!
    value: String!
  }

  type StoreFacetDisplay {
    name: String!
    values: [String!]!
  }

  "What the operator states about the goods, in their own words. A blank one is not shown."
  type StoreProductFacts {
    seller: String!
    manufacturer: String!
    importer: String!
    country_of_origin: String!
    net_quantity: String!
    best_before: String!
    "Days a sealed unit stays good; null when not stated."
    shelf_life_days: Int
    customer_care: String!
    return_shipping: String!
    "Warranty or guarantee; blank when the product carries none."
    warranty: String!
  }

  "A product page."
  type StoreProduct {
    id: ID!
    slug: String!
    title: String!
    brand_id: ID
    brand_name: String!
    image_url: String!
    hover_image_url: String!
    price: Float!
    mrp: Float!
    discount_pct: Int!
    lowest_price_30d: Float
    sale_ends_at: String
    facts: StoreProductFacts!
    has_variants: Boolean!
    in_stock: Boolean!
    low_stock: Boolean!
    is_bestseller: Boolean!
    badge: String! @deprecated(reason: "Always blank: typed tags are no longer shown. Read is_bestseller.")
    featured: Boolean!
    rating: Float!
    rating_count: Int!
    short_description: String!
    offer_text: String!
    faqs: [StoreFaq!]!
    available: Int!
    images: [String!]!
    video_url: String!
    description: String!
    highlights: [String!]!
    specifications: [StoreSpec!]!
    ingredients: String!
    feeding_guide: String!
    care_instructions: String!
    options: [StoreProductOption!]!
    variants: [StoreVariant!]!
    default_variant_id: ID
    brand: StoreBrandInfo
    pet_types: [StoreRef!]!
    categories: [StoreRef!]!
    breadcrumbs: [StoreRef!]!
    facets: [StoreFacetDisplay!]!
    cod_available: Boolean!
    returnable: Boolean!
    return_window_days: Int!
    max_per_order: Int!
    min_order_qty: Int!
    weight_volume: String!
    tags: [String!]!
    seo_title: String!
    seo_description: String!
    "Reviews per star, index 0 = 1★ … index 4 = 5★."
    star_counts: [Int!]!
    sold_count: Int!
  }

  type StoreSuggestBrand {
    id: ID!
    name: String!
    slug: String!
    logo_url: String!
  }

  type StoreSuggest {
    products: [StoreProductCard!]!
    categories: [StoreRef!]!
    brands: [StoreSuggestBrand!]!
  }

  enum StoreHomeSectionKind {
    HERO_SLIDER
    PET_TYPES
    CATEGORY_GRID
    COLLECTION_CAROUSEL
    PROMO_BANNERS
    BRANDS
    USP_STRIP
    NEWSLETTER
    "A countdown sale: ends_at is the deadline, discount_tiers the tabs."
    FLASH_SALE
    "A product carousel from a collection, a category, hand-picked products or a best-seller/newest/discount list."
    PRODUCT_SLIDER
    "A row of round category icons."
    CATEGORY_ICONS
    "Large picture-and-words cards that lead into a range (Explore our range)."
    RANGE_SHOWCASE
    "A promotion for Earn with Duncit; a blank link goes to the Earn with Duncit site."
    EARN_PROMO
    "The free-delivery strip; a blank title shows the built-in line with the threshold."
    FREE_DELIVERY
    "A heading block: title, subtitle and an optional call to action (a page's intro)."
    PAGE_INTRO
    "One product in the spotlight: products holds the picked one, items its facts (title the figure, subtitle its words)."
    PRODUCT_FEATURE
    "The upcoming pet pods of the clubs picked in the settings (storePetPods lists them)."
    PET_PODS
    "Questions and answers: each item's title is the question, its subtitle the answer."
    FAQS
    "New arrivals and bestsellers in two tabs; tabs holds each one's products."
    PRODUCT_TABS
    "Why shop here, between a cat and a dog: items are the points."
    TRUST_BAND
    "A film with its words beside it: the first item's video_url, image_url (the poster), title, subtitle and button."
    VIDEO
    "The latest posts of the store's own blog, in posts."
    BLOG
    "Approved reviews of products and of the store (4 and 5 stars), in reviews."
    REVIEWS
    "The live combos: products sold together for less, in combos."
    COMBOS
    "Round breed photos shoppers tap to say which one they have, in breeds."
    BREEDS
    "What a kilo costs in each pack of the first product_ids product."
    PACK_VALUE
  }

  "One tab of a PRODUCT_TABS section."
  type StoreProductTab {
    source: StoreSectionProductSource!
    products: [StoreProductCard!]!
  }

  "A post on the pet store's own blog (/blog/its-slug). Not the marketing website's blog."
  type StoreBlogPost {
    id: ID!
    title: String!
    slug: String!
    "What it is about, e.g. Food."
    topic: String!
    excerpt: String!
    content_html: String!
    image_url: String!
    dark_image_url: String!
    image_alt: String!
    "Minutes to read, from its words."
    minutes: Int!
    is_active: Boolean!
    sort_order: Int!
    published_at: String!
    updated_at: String!
    seo_title: String!
    seo_description: String!
  }

  "Where a review of the store came from: written on the storefront, copied in by an operator, or a sample for trying the design."
  enum StoreFeedbackSource {
    STORE
    INSTAGRAM
    WHATSAPP
    GOOGLE
    EMAIL
    IN_PERSON
    SAMPLE
  }

  "An approved review as the home page quotes it. The product fields are blank for one about the store itself."
  type StoreHomeReview {
    id: ID!
    rating: Int!
    comment: String!
    reviewer: String!
    source: StoreFeedbackSource!
    created_at: String!
    product_title: String!
    product_slug: String!
    product_image_url: String!
  }

  "A STRIP is a line above the header of every page; a PAGE banner sits on the pages it names."
  enum StoreBannerKind {
    STRIP
    PAGE
  }

  "A strip or page banner of the pet store. Separate from the marketing websites' banners (WebsiteBanner)."
  type StoreBanner {
    id: ID!
    kind: StoreBannerKind!
    "For the console only."
    name: String!
    sort_order: Int!
    is_active: Boolean!
    "Whether a shopper may close it."
    dismissible: Boolean!
    "INK, RED, SAND or LIGHT."
    theme: String!
    text: String!
    "NONE, GIFT, OFFER, DELIVERY, MEGAPHONE, STAR, PAW or INFO."
    icon: String!
    link: String!
    link_label: String!
    terms_link: String!
    terms_label: String!
    "NONE, MARQUEE or PULSE."
    animation: String!
    "SLOW, NORMAL or FAST."
    marquee_speed: String!
    "LEFT or RIGHT."
    marquee_direction: String!
    "Paths (/deals) or patterns ending in * (/p/*); empty is every page."
    pages: [String!]!
    "TOP or BOTTOM of the page."
    position: String!
    "PLAIN (words and a button) or IMAGE."
    style: String!
    heading: String!
    body: String!
    image_url: String!
    mobile_image_url: String!
    dark_image_url: String!
    dark_mobile_image_url: String!
    image_alt: String!
    starts_at: String
    ends_at: String
  }

  "An upcoming Duncit pod for pets and their people, as the store lists it: what any visitor of the pod page sees."
  type StorePetPod {
    id: ID!
    title: String!
    description: String!
    image_url: String!
    starts_at: String!
    ends_at: String
    "The venue's name, area and city; never an address line."
    place: String!
    "The ticket price in rupees; 0 for a free pod."
    price: Float!
    sold_out: Boolean!
    "The pod is over: shown as a look back, with nothing to book."
    ended: Boolean!
    "What the pod offers, e.g. Water bowls."
    perks: [String!]!
    club_slug: String!
    pod_slug: String!
  }

  type StoreSectionItem {
    id: ID!
    "The small line above a title, the badge on a tile, or a HERO_SLIDER slide's name on its tab."
    eyebrow: String!
    title: String!
    subtitle: String!
    image_url: String!
    mobile_image_url: String!
    "The picture for the dark look; blank keeps image_url."
    dark_image_url: String!
    "The phone picture for the dark look; blank uses dark_image_url."
    dark_mobile_image_url: String!
    "A VIDEO's film: an mp4 or webm file, or a YouTube address."
    video_url: String!
    cta_label: String!
    link: String!
  }

  type StoreHomeSection {
    id: ID!
    kind: StoreHomeSectionKind!
    title: String!
    subtitle: String!
    items: [StoreSectionItem!]!
    collection: StoreRef
    "The products it shows; for HERO_SLIDER and PROMO_BANNERS, those its items link to."
    products: [StoreProductCard!]!
    categories: [StoreCategory!]!
    pet_types: [StorePetType!]!
    brands: [StoreBrandInfo!]!
    "FLASH_SALE: the discount tabs, in percent."
    discount_tiers: [Int!]!
    "When the block stops showing; a FLASH_SALE counts down to it."
    ends_at: String
    "PRODUCT_TABS: each tab with its products."
    tabs: [StoreProductTab!]!
    "BLOG: the latest posts."
    posts: [StoreBlogPost!]!
    "REVIEWS: what shoppers wrote."
    reviews: [StoreHomeReview!]!
    "COMBOS: the live combos."
    combos: [StoreCombo!]!
    "BREEDS: the breeds to pick from."
    breeds: [StoreBreed!]!
  }

  type StorePetTypePage {
    id: ID!
    name: String!
    slug: String!
    icon_url: String!
    image_url: String!
    description: String!
    categories: [StoreCategory!]!
  }

  type StoreCategoryPage {
    id: ID!
    name: String!
    slug: String!
    parent_id: ID
    image_url: String!
    banner_url: String!
    description: String!
    pet_type_ids: [ID!]!
    seo_title: String!
    seo_description: String!
    parent: StoreCategory
    children: [StoreCategory!]!
  }

  type StoreCollectionPage {
    id: ID!
    name: String!
    slug: String!
    description: String!
    image_url: String!
    banner_url: String!
    seo_title: String!
    seo_description: String!
  }

  "The courier's answer for one product to one pincode."
  type StoreDeliveryCheck {
    pincode: String!
    "False when the courier could not be asked (not configured, bad pincode)."
    checked: Boolean!
    serviceable: Boolean!
    "Estimated delivery date, as the courier words it."
    etd: String!
    courier_name: String!
    cod_available: Boolean!
    "What delivering one unit here costs right now (0 = free); null when the courier could not say."
    delivery_charge: Float
  }

  enum StoreSitemapKind {
    PRODUCT
    CATEGORY
    COLLECTION
    PET_TYPE
    BRAND
    PAGE
    BLOG
    COMBO
  }

  type StoreSitemapEntry {
    kind: StoreSitemapKind!
    slug: String!
    updated_at: String
  }

  "Why a cart line cannot be bought as it stands."
  enum StoreLineIssue {
    UNAVAILABLE
    VARIANT_GONE
    OUT_OF_STOCK
    QTY_REDUCED
  }

  type StoreCartLine {
    product_id: ID!
    variant_id: String!
    variant_label: String!
    name: String!
    slug: String!
    image_url: String!
    brand_name: String!
    "Units that will be bought — capped by stock and the per-order limit."
    quantity: Int!
    requested_qty: Int!
    unit_price: Float!
    mrp: Float!
    discount_pct: Int!
    lowest_price_30d: Float
    line_total: Float!
    available: Int!
    max_qty: Int!
    "Units held by the sets in the cart: the quantity cannot go below this. 0 outside the cart."
    set_quantity: Int!
    cod_available: Boolean!
    issue: StoreLineIssue
  }

  enum StoreComboOfferType {
    "offer_value percent off the set."
    PERCENT
    "The whole set for offer_value rupees."
    FIXED_PRICE
  }

  "Products sold together for less. The saving comes off any cart holding the full set, with no code."
  type StoreCombo {
    id: ID!
    name: String!
    slug: String!
    description: String!
    "A picture of the set; blank shows the products' own."
    image_url: String!
    offer_type: StoreComboOfferType!
    offer_value: Float!
    "Whether a coupon may also come off the products in the set."
    allow_coupon: Boolean!
    "The products of one set, at today's prices; quantity is how many of each."
    items: [StoreCartLine!]!
    "What the set costs bought one by one."
    items_total: Float!
    "What it costs together."
    price: Float!
    saving: Float!
    "Every product is in stock for one set."
    available: Boolean!
    starts_at: String
    ends_at: String
    is_active: Boolean!
    sort_order: Int!
  }

  "A combo the cart earned."
  type StoreAppliedCombo {
    combo_id: ID!
    name: String!
    slug: String!
    "How many full sets the cart holds."
    times: Int!
    saving: Float!
  }

  "A code the store shows to every shopper."
  type StorePublicCoupon {
    code: String!
    description: String!
    discount_pct: Float!
    min_order_amount: Float!
    new_customers_only: Boolean!
    valid_until: String
    for_all_products: Boolean!
    "Some of the products it is for; empty when it is for all of them."
    products: [StoreProductCard!]!
  }

  "The first-order popup, while it is on and its code works."
  type StoreOfferPopup {
    "The coupon's own percentage."
    discount_pct: Float!
    min_order_amount: Float!
    new_customers_only: Boolean!
    delay_seconds: Int!
    body: String!
    gift_label: String!
    "The words beside each permission box; both boxes start empty."
    whatsapp_text: String!
    email_text: String!
  }

  input StoreClaimOfferInput {
    name: String!
    "A 10-digit mobile number or an email address."
    contact: String!
    "True only when the person ticked the box themselves."
    whatsapp_ok: Boolean!
    email_ok: Boolean!
  }

  type StoreClaimedOffer {
    code: String!
    discount_pct: Float!
    gift_label: String!
    gift_url: String!
  }

  enum StoreBreedPet {
    DOG
    CAT
  }

  "A breed, and how many shoppers say they have one."
  type StoreBreed {
    id: ID!
    name: String!
    slug: String!
    pet: StoreBreedPet!
    image_url: String!
    votes: Int!
    is_active: Boolean!
    sort_order: Int!
  }

  "One product of a set in the cart."
  type StoreCartSetItem {
    product_id: ID!
    variant_id: String!
    "The units that belong to the set; the cart line may hold more."
    quantity: Int!
    "The product's cover, as on its shelf card."
    image_url: String!
  }

  "A combo added to the cart as one set. Its products are in lines too; they leave only with the set."
  type StoreCartSet {
    combo_id: ID!
    name: String!
    slug: String!
    "How many of this set the cart holds."
    quantity: Int!
    items: [StoreCartSetItem!]!
  }

  "What naming a breed did."
  type StoreNamedBreed {
    "The name as it was kept."
    name: String!
    "The breed it matched on the list, now voted for; null when it is a new one."
    breed: StoreBreed
  }

  type StoreCart {
    id: ID!
    lines: [StoreCartLine!]!
    "The combos added as sets, each with the products that belong to it."
    sets: [StoreCartSet!]!
    item_count: Int!
    items_total: Float!
    mrp_total: Float!
    savings: Float!
    "What the combos in the cart take off."
    combo_discount: Float!
    combos: [StoreAppliedCombo!]!
    coupon_code: String!
    coupon_discount: Float!
    coupon_error: String
    free_shipping_above: Float!
    amount_to_free_shipping: Float!
    min_order_value: Float!
    has_issues: Boolean!
  }

  enum StoreCheckoutMethod {
    "Razorpay (UPI, cards, net banking, wallets) — or captured at once in dummy mode."
    ONLINE
    COD
  }

  "Why Cash on Delivery is not on offer for a basket."
  enum StoreCodBlock {
    DISABLED
    PRODUCT
    PINCODE
    MIN_ORDER
    MAX_ORDER
    NOT_SERVICEABLE
  }

  input StoreQuoteInput {
    cart_token: String
    pincode: String
    payment_method: StoreCheckoutMethod
    coupon_code: String
    "Ignored: the store takes no Duncit Coins."
    redeem_coins: Int
    email: String
    "When checkout came from an Autoship Order now — earns the autoship discount."
    autoship_id: ID
  }

  type StoreCheckoutQuote {
    lines: [StoreCartLine!]!
    items_total: Float!
    mrp_total: Float!
    savings: Float!
    "What the combos in the cart take off; already inside total."
    combo_discount: Float!
    combos: [StoreAppliedCombo!]!
    coupon_code: String!
    coupon_discount: Float!
    coupon_error: String
    prepaid_discount: Float!
    autoship_discount: Float!
    shipping_total: Float!
    "True when every parcel was rated live by the courier."
    shipping_quoted: Boolean!
    serviceable: Boolean!
    etd: String!
    cod_fee: Float!
    coins_redeemed: Int!
    discount_total: Float!
    gst_amount: Float!
    "What rounding the bill up to a whole rupee added (0 when it was already whole). Already inside total."
    round_off: Float!
    total: Float!
    currency_symbol: String!
    cod_available: Boolean!
    cod_block: StoreCodBlock
    below_minimum: Boolean!
    has_issues: Boolean!
  }

  input StoreContactInput {
    name: String!
    email: String!
    phone_extension: String!
    phone_number: String!
  }

  input StoreAddressInput {
    name: String!
    phone: String!
    email: String
    line1: String!
    line2: String
    landmark: String
    city: String!
    state: String!
    pincode: String!
    country: String
  }

  input StorePlaceOrderInput {
    cart_token: String
    payment_method: StoreCheckoutMethod!
    coupon_code: String
    "Ignored: the store takes no Duncit Coins."
    redeem_coins: Int
    contact: StoreContactInput!
    shipping_address: StoreAddressInput!
    billing_same_as_shipping: Boolean
    billing_address: StoreAddressInput
    gstin: String
    "From storeRequestCodOtp + storeVerifyCodOtp, when COD needs a verified phone."
    cod_challenge_id: ID
    checkout_url: String
    autoship_id: ID
    "The terms_hash whose policies the checkout page showed the buyer; the order records that they agreed to it."
    terms_hash: String
    "The total the buyer was shown. The order is refused, not charged, when it has changed since."
    expected_total: Float
  }

  enum StoreOrderResultStatus {
    PAID
    PENDING_PAYMENT
    COD_CONFIRMED
    FAILED
  }

  enum StorePaymentState {
    PAID
    PENDING
    FAILED
    REFUNDED
    REFUND_INITIATED
    COD_PENDING
    COD_COLLECTED
    CANCELLED
  }

  type StoreOrderItem {
    product_id: ID!
    variant_id: String!
    name: String!
    variant_label: String!
    image_url: String!
    qty: Int!
    unit_price: Float!
    line_total: Float!
    returned_qty: Int!
  }

  type StoreOrderAddress {
    name: String!
    phone: String!
    line1: String!
    line2: String!
    landmark: String!
    city: String!
    state: String!
    pincode: String!
    country: String!
  }

  type StoreOrderEvent {
    status: String!
    location: String!
    note: String!
    at: String!
  }

  "A pet-store order as its buyer reads it."
  type StoreOrder {
    id: ID!
    order_no: String!
    status: FulfilmentStatus!
    payment_method: OrderPaymentMethod!
    payment_state: StorePaymentState!
    invoice_no: String!
    items: [StoreOrderItem!]!
    items_total: Float!
    shipping_charge: Float!
    discount_total: Float!
    amount_paid: Float!
    cod_amount: Float!
    total: Float!
    currency_symbol: String!
    shipping_address: StoreOrderAddress
    courier_name: String!
    awb: String!
    tracking_url: String!
    "The courier's estimated delivery date, as ShipRocket phrased it ('' until a courier is assigned)."
    etd: String!
    events: [StoreOrderEvent!]!
    created_at: String!
    delivered_at: String
    cancelled_at: String
    cancel_reason: String!
    can_cancel: Boolean!
    can_return: Boolean!
    return_deadline: String
  }

  type StorePlaceOrderResult {
    status: StoreOrderResultStatus!
    payment_doc_id: ID!
    payment_id: String!
    total: Float!
    currency_symbol: String!
    "A guest's key to their order pages — keep it; empty for a signed-in buyer."
    access_key: String!
    orders: [StoreOrder!]!
    "Present when the Razorpay sheet has to be opened."
    razorpay: RazorpayOrder
  }

  input StoreVerifyPaymentInput {
    payment_doc_id: ID!
    razorpay_order_id: String!
    razorpay_payment_id: String!
    razorpay_signature: String!
    cart_token: String
    access_key: String
  }

  type StoreCodOtp {
    challenge_id: ID!
    expires_at: String!
    resend_after_seconds: Int!
    "Echoed only while no SMS/WhatsApp transport is wired."
    test_code: String
  }

  enum StoreReturnStatus {
    REQUESTED
    APPROVED
    REJECTED
    PICKUP_SCHEDULED
    RECEIVED
    REFUNDED
    CLOSED
  }

  enum StoreRefundMode {
    "Back to the original payment — paid out by Finance."
    ORIGINAL
    "Instantly as Duncit Coins (signed-in buyers only)."
    COINS
  }

  type StoreReturnItem {
    product_id: ID!
    variant_id: String!
    name: String!
    variant_label: String!
    image_url: String!
    qty: Int!
    unit_price: Float!
  }

  type StoreReturnEvent {
    status: StoreReturnStatus!
    note: String!
    by: String!
    at: String!
  }

  type StoreReturn {
    id: ID!
    return_no: String!
    order_id: ID!
    order_no: String!
    buyer_name: String!
    buyer_email: String!
    is_guest: Boolean!
    items: [StoreReturnItem!]!
    reason: String!
    comments: String!
    images: [String!]!
    status: StoreReturnStatus!
    "Where an operator may move it next."
    next_statuses: [StoreReturnStatus!]!
    refund_amount: Float!
    refund_mode: StoreRefundMode!
    refunded_at: String
    restocked: Boolean!
    admin_note: String!
    events: [StoreReturnEvent!]!
    created_at: String!
    updated_at: String!
  }

  input StoreReturnItemInput {
    product_id: ID!
    variant_id: String
    qty: Int!
  }

  input StoreReturnRequestInput {
    order_no: String!
    access_key: String
    items: [StoreReturnItemInput!]!
    reason: String!
    comments: String
    images: [String!]
  }

  input StoreFeedbackSubmitInput {
    rating: Int!
    comment: String!
  }

  input StoreReviewInput {
    product_id: ID!
    rating: Int!
    comment: String
    images: [String!]
  }

  enum StoreSubscriptionStatus {
    ACTIVE
    PAUSED
    CANCELLED
  }

  enum StoreSubscriptionMode {
    "We place a Cash-on-Delivery order automatically each cycle."
    COD_AUTO
    "We remind the buyer when it is due; they order it in one tap."
    REMIND
  }

  type StoreSubscriptionEvent {
    action: String!
    note: String!
    at: String!
  }

  "An Autoship subscription — one product every N weeks."
  type StoreSubscription {
    id: ID!
    "Null when the product is no longer on the shelf."
    product: StoreProductCard
    product_id: ID!
    variant_id: String!
    variant_label: String!
    qty: Int!
    frequency_weeks: Int!
    mode: StoreSubscriptionMode!
    status: StoreSubscriptionStatus!
    next_run_at: String
    last_run_at: String
    last_order_no: String!
    run_count: Int!
    unit_price: Float!
    discount_pct: Float!
    shipping_address: StoreOrderAddress
    events: [StoreSubscriptionEvent!]!
    created_at: String!
  }

  input StoreSubscriptionInput {
    product_id: ID!
    variant_id: String
    qty: Int!
    frequency_weeks: Int!
    mode: StoreSubscriptionMode!
    contact: StoreContactInput!
    shipping_address: StoreAddressInput!
    "COD_AUTO with cod_requires_otp: the verified phone challenge."
    cod_challenge_id: ID
  }

  input StoreSubscriptionUpdateInput {
    qty: Int
    frequency_weeks: Int
    mode: StoreSubscriptionMode
    shipping_address: StoreAddressInput
    cod_challenge_id: ID
  }

  extend type Query {
    storeSettings: StorePublicSettings!
    storeNavigation: StoreNavigation!
    storeHome: [StoreHomeSection!]!
    "The live sections of one storefront page; omitted = the home page."
    storePageSections(page: StoreSectionPage): [StoreHomeSection!]!
    "The soonest upcoming pods of the clubs the operator picked (pet_pod_clubs), at most 24; empty when none is picked. With include_past, the latest past pods when none is coming up."
    storePetPods(limit: Int, include_past: Boolean): [StorePetPod!]!
    storeSearch(input: StoreSearchInput!): StoreSearchPage!
    "A product page by slug; null when it is not on the shelf."
    storeProduct(slug: String!): StoreProduct
    storeProductsByIds(ids: [ID!]!): [StoreProductCard!]!
    storeRelatedProducts(product_id: ID!, limit: Int): [StoreProductCard!]!
    storeSuggest(q: String!): StoreSuggest!
    storePetType(slug: String!): StorePetTypePage
    storeCategory(slug: String!): StoreCategoryPage
    storeCollection(slug: String!): StoreCollectionPage
    "The strips and page banners live right now, in the operator's order."
    storeBanners: [StoreBanner!]!
    storeBrands: [StoreBrandInfo!]!
    "One of the store's own pages by slug; null when there is none (or it is switched off)."
    storePage(slug: String!): StorePage
    "The live posts of the store's own blog, in the operator's order."
    storeBlogPosts(limit: Int): [StoreBlogPost!]!
    "A blog post by slug; null when there is none, or it is not live."
    storeBlogPost(slug: String!): StoreBlogPost
    "The first-order popup; null while it is off."
    storeOfferPopup: StoreOfferPopup
    "What the operator says goes well with a product."
    storeProductPairs(product_id: ID!): [StoreProductCard!]!
    "Up to two products worth adding to this cart."
    storeCartSuggestions(cart_token: String): [StoreProductCard!]!
    "The live combos, in the operator's order."
    storeCombos: [StoreCombo!]!
    "One live combo by its page address; null when there is none, or it has ended."
    storeCombo(slug: String!): StoreCombo
    "The codes the operator shows on the store, best first."
    storeCoupons: [StorePublicCoupon!]!
    "The breeds on the breed page, in the operator's order."
    storeBreeds: [StoreBreed!]!
    "The ids of the breeds this shopper has said they have."
    storeMyBreeds(cart_token: String): [ID!]!
    "Whether the operator's pincode list allows delivery there — instant, no courier call."
    storePincodeServiceable(pincode: String!): StorePincodeCheck!
    storeDeliveryCheck(product_id: ID!, variant_id: ID, pincode: String!): StoreDeliveryCheck!
    storeSitemap: [StoreSitemapEntry!]!
    storeProductReviews(product_id: ID!): [ProductReview!]!
    storeCart(cart_token: String): StoreCart!
    storeWishlist(cart_token: String): [StoreProductCard!]!
    storeWishlistIds(cart_token: String): [ID!]!
    storeCheckoutQuote(input: StoreQuoteInput!): StoreCheckoutQuote!
    storeOrderConfirmation(payment_doc_id: ID!, cart_token: String, access_key: String): StorePlaceOrderResult!
    "The signed-in buyer's pet-store orders."
    storeMyOrders: [StoreOrder!]!
    storeOrder(order_no: String!, access_key: String): StoreOrder!
    "A guest's lookup: order number + the email or phone it was placed with."
    storeTrackOrder(order_no: String!, contact: String!): StoreOrder!
    storeMyReturns: [StoreReturn!]!
    storeOrderReturns(order_no: String!, access_key: String): [StoreReturn!]!
    "The order's tax invoice as base64 PDF."
    storeInvoicePdf(order_no: String!, access_key: String): String!
    "The signed-in buyer's Autoship subscriptions."
    storeMySubscriptions: [StoreSubscription!]!
  }

  extend type Mutation {
    storeAddToCart(cart_token: String, product_id: ID!, variant_id: String, qty: Int!): StoreCart!
    "Put one full set of a combo in the cart."
    storeAddComboToCart(cart_token: String, combo_id: ID!): StoreCart!
    "Take one set of a combo out of the cart. Extra units of its products stay."
    storeRemoveComboFromCart(cart_token: String, combo_id: ID!): StoreCart!
    "Ask for the popup's code. It is given whether or not offers are agreed to."
    storeClaimOffer(input: StoreClaimOfferInput!): StoreClaimedOffer!
    "Say you have a breed (voted true) or take it back; repeating it changes nothing. Needs a signed-in shopper. Answers with the breed's new count."
    storeVoteBreed(cart_token: String, breed_id: ID!, voted: Boolean!): StoreBreed!
    "Say you have a breed that is not on the list. One that is on it is voted for instead. Needs a signed-in shopper."
    storeNameBreed(name: String!, pet: StoreBreedPet!): StoreNamedBreed!
    "Set a line's quantity; 0 removes it."
    storeSetCartQty(cart_token: String, product_id: ID!, variant_id: String, qty: Int!): StoreCart!
    storeClearCart(cart_token: String): StoreCart!
    "Remember a coupon on the cart; an empty code removes it."
    storeApplyCoupon(cart_token: String, code: String): StoreCart!
    "After signing in: fold the guest cart + wishlist into the account's."
    storeMergeGuest(cart_token: String): StoreCart!
    "Save or un-save; answers with the wishlist's product ids."
    storeToggleWishlist(cart_token: String, product_id: ID!): [ID!]!
    storeSubscribeStockAlert(product_id: ID!, variant_id: String, email: String!): Boolean!
    storeRecordView(product_id: ID!): Boolean!
    storeRequestCodOtp(cart_token: String, phone_extension: String!, phone_number: String!): StoreCodOtp!
    storeVerifyCodOtp(challenge_id: ID!, code: String!): Boolean!
    storePlaceOrder(input: StorePlaceOrderInput!): StorePlaceOrderResult!
    storeVerifyPayment(input: StoreVerifyPaymentInput!): StorePlaceOrderResult!
    storeCancelOrder(order_no: String!, reason: String!, access_key: String): StoreOrder!
    storeRequestReturn(input: StoreReturnRequestInput!): StoreReturn!
    "A signed-in shopper's review of a product. It shows once the store's team approves it."
    storeSubmitReview(input: StoreReviewInput!): ProductReview!
    "A signed-in shopper's review of the store itself, one per account. It shows once the store's team approves it."
    storeSubmitFeedback(input: StoreFeedbackSubmitInput!): Boolean!
    storeCreateSubscription(input: StoreSubscriptionInput!): StoreSubscription!
    storeUpdateSubscription(id: ID!, input: StoreSubscriptionUpdateInput!): StoreSubscription!
    storePauseSubscription(id: ID!, paused: Boolean!): StoreSubscription!
    "Push the next delivery back by one cycle."
    storeSkipSubscription(id: ID!): StoreSubscription!
    storeCancelSubscription(id: ID!): StoreSubscription!
    "Put this delivery in the cart; check out with autoship_id for the discount."
    storeSubscriptionOrderNow(id: ID!, cart_token: String): StoreCart!
  }
`;
