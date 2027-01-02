export const venueTypeDefs = /* GraphQL */ `
  enum VenueStatus {
    DRAFT
    SUBMITTED
    APPROVED
    REJECTED
  }

  type VenueDocument {
    type: String!
    url: String!
    uploaded_at: String!
  }

  input VenueDocumentInput {
    type: String!
    url: String!
  }

  "Category the venue wants to host pods in (shared pods Category taxonomy)."
  type VenueCategory {
    super_category_id: ID
    category_id: ID
    sub_category_id: ID
    super_category_name: String!
    category_name: String!
    sub_category_name: String!
  }

  input VenueCategoryInput {
    super_category_id: ID!
    category_id: ID!
    sub_category_id: ID!
  }

  "One named capacity the venue offers (e.g. 'Banquet hall' seats 120)."
  type VenueCapacityItem {
    label: String!
    capacity: Int!
    "What the space is for. Null for a space saved before this was asked."
    kind: VenueSpaceKind
    "What an OTHER space is, in the venue's own words; empty otherwise."
    kind_other: String!
    "Empty when the space has no photo."
    photo_url: String!
    "TABLE only: a table camera may move this table between free and busy. Always false in public answers."
    ai_enabled: Boolean!
    "TABLE only: the floor-plan table this space is. Send it back on a save, so a renamed table stays the same table."
    table_id: ID
  }

  """
  One space of a venue. An omitted optional field keeps what is stored for
  that space (matched by table_id, then by label).
  """
  input VenueCapacityItemInput {
    "A TABLE follows the floor plan's rules: venueRegistrationConfig.table_label_max_length, letters, numbers, spaces, - and _."
    label: String!
    "A TABLE holds at most venueRegistrationConfig.table_seats_max people."
    capacity: Int!
    kind: VenueSpaceKind
    "Required for OTHER."
    kind_other: String
    "The https address of an uploaded picture; empty removes it."
    photo_url: String
    "Only for a TABLE; on when omitted for a new one."
    ai_enabled: Boolean
    table_id: ID
  }

  "What one of a venue's spaces is for."
  enum VenueSpaceKind {
    TABLE
    HALL
    ROOM
    ROOFTOP
    GARDEN
    STUDIO
    COURT
    OTHER
  }

  enum VenueFoodDiet {
    VEG
    NON_VEG
    EGG
    VEGAN
  }

  enum VenueFoodSpiceLevel {
    NONE
    MILD
    MEDIUM
    HOT
    EXTRA_HOT
  }

  "How a dish's saving against its struck-through original price reads: 20% off (PERCENT) or an amount off (AMOUNT)."
  enum VenueFoodSavingDisplay {
    PERCENT
    AMOUNT
  }

  "One dish on a venue's food menu."
  type VenueFoodItem {
    id: ID!
    name: String!
    description: String!
    "The owner's own menu heading, e.g. 'Starters'. Blank lists under no heading."
    category: String!
    "Rupees for one, taxes included."
    price: Float!
    images: [String!]!
    diet: VenueFoodDiet!
    spice_level: VenueFoodSpiceLevel!
    "Off = shown as unavailable and refused at checkout."
    is_available: Boolean!
    "Uploaded video clips or YouTube video links."
    videos: [String!]!
    "The MRP shown struck through beside price. Display only: the guest is always charged price. Null = no strikethrough."
    original_price: Float
    "How the saving against original_price reads."
    saving_display: VenueFoodSavingDisplay!
    "Venue Smart POS: where the dish's ticket goes. KITCHEN for a dish saved before the POS."
    station: VenueFoodStation!
    "Venue Smart POS: the sizes it comes in; each replaces price. Empty = one size at price."
    sizes: [VenueFoodSize!]!
    "Venue Smart POS: choices added to the dish (milk, extra shot)."
    modifier_groups: [VenueFoodModifierGroup!]!
    "Venue Smart POS: sold out for now. The register refuses it; is_available is still what QR ordering reads."
    sold_out: Boolean!
    "Venue Smart POS: the barcode a register scans to add this dish. Null when it has none."
    barcode: String
  }

  "Venue Smart POS: the counter a dish's kitchen ticket (KOT) goes to."
  enum VenueFoodStation {
    BAR
    KITCHEN
  }

  "Venue Smart POS: how many options of a modifier group a guest picks."
  enum VenueFoodModifierChoice {
    ONE
    MANY
  }

  type VenueFoodSize {
    name: String!
    "Millilitres, for a drink; null otherwise."
    ml: Int
    "Rupees for one of this size."
    price: Float!
  }

  type VenueFoodModifierOption {
    name: String!
    "Rupees added per item; 0 for a free choice."
    price: Float!
  }

  type VenueFoodModifierGroup {
    name: String!
    required: Boolean!
    choose: VenueFoodModifierChoice!
    options: [VenueFoodModifierOption!]!
  }

  input VenueFoodSizeInput {
    name: String!
    ml: Int
    price: Float!
  }

  input VenueFoodModifierOptionInput {
    name: String!
    price: Float!
  }

  input VenueFoodModifierGroupInput {
    name: String!
    required: Boolean
    choose: VenueFoodModifierChoice
    options: [VenueFoodModifierOptionInput!]!
  }

  "The licences a venue that serves food shows. On publicVenue only the numbers are filled; the documents are always empty there."
  type VenueFoodLicences {
    "14 digits. Printed at the foot of the public menu and on food invoices."
    fssai_number: String!
    fssai_document_url: String!
    liquor_licence_number: String!
    liquor_document_url: String!
  }

  "A field left out (or null) keeps what is stored; an empty string clears it."
  input VenueFoodLicencesInput {
    "Exactly 14 digits, or empty."
    fssai_number: String
    fssai_document_url: String
    liquor_licence_number: String
    liquor_document_url: String
  }

  input VenueFoodItemInput {
    "The id of a dish the venue already lists; leave out for a new dish."
    id: ID
    name: String!
    description: String
    category: String
    price: Float!
    images: [String!]
    diet: VenueFoodDiet
    spice_level: VenueFoodSpiceLevel
    is_available: Boolean
    "At most venueRegistrationConfig.food_video_limit links: YouTube video links or uploaded clips. Omitted = none."
    videos: [String!]
    "Display only, never charged. Must be above price; null or 0 = no strikethrough."
    original_price: Float
    saving_display: VenueFoodSavingDisplay
    "Venue Smart POS. Each of these five left out (or null) keeps what the dish has."
    station: VenueFoodStation
    "At most 6, names unique."
    sizes: [VenueFoodSizeInput!]
    "At most 6 groups of up to 12 options."
    modifier_groups: [VenueFoodModifierGroupInput!]
    sold_out: Boolean
    "Up to 64 characters with no spaces, unique on the menu. An empty string clears it."
    barcode: String
  }

  "Scan-and-order. Guests pay the venue's OWN Razorpay account."
  type VenueFoodOrdering {
    enabled: Boolean!
    "The owner's saved Razorpay connection. Always null on the public venue."
    razorpay_integration_id: ID
    "Whether the owner has linked a Razorpay account — what the venues console reads instead of the id."
    razorpay_linked: Boolean!
    "Percent the venue takes off every QR order."
    discount_pct: Int!
    "True while the venue sets its own GST; false follows Finance's food default (foodTaxDefaults)."
    tax_override: Boolean!
    "What the venue's orders are priced with right now — its own while tax_override, otherwise Finance's default."
    tax_mode: FoodTaxMode!
    "The GST percent the venue's orders are priced with right now, resolved the same way as tax_mode."
    gst_pct: Int!
  }

  "How a rented item's rate is charged: once for the pod's slot, or per hour of the pod."
  enum VenueRentalUnit {
    SLOT
    HOUR
  }

  "One item a venue rents out to pod guests (a racket, court shoes)."
  type VenueRentalItem {
    id: ID!
    name: String!
    description: String!
    images: [String!]!
    unit: VenueRentalUnit!
    "Rupees per unit, for the slot or for each hour."
    rate: Int!
    "Refundable deposit per unit, rupees. 0 = none."
    deposit: Int!
    "Units available for one pod."
    stock: Int!
    per_guest_limit: Int!
    is_available: Boolean!
    "The Super → Category → Sub rows the item is offered under: a pod shows it only when its club's category is one of them."
    categories: [VenueCategory!]!
  }

  input VenueRentalItemInput {
    "An existing item's id keeps it (and its bookings); omitted = a new item."
    id: ID
    name: String!
    description: String
    images: [String!]
    unit: VenueRentalUnit
    rate: Int!
    deposit: Int
    stock: Int!
    per_guest_limit: Int
    is_available: Boolean
    "At least one row when sent. Omitted (an older client) keeps the item's categories."
    categories: [VenueCategoryInput!]
  }

  input VenueFoodOrderingInput {
    enabled: Boolean
    "One of the venue owner's own myPartnerIntegrations(provider: RAZORPAY) that passed its check; null unlinks."
    razorpay_integration_id: ID
    discount_pct: Int
    "On: tax_mode and gst_pct below price the venue's orders. Off: Finance's default does."
    tax_override: Boolean
    tax_mode: FoodTaxMode
    "A whole percent from 0 to 28."
    gst_pct: Int
  }

  "Registration option catalogs — clients render these instead of hardcoding."
  type VenueRegistrationConfig {
    "The GST rates a venue declaration is billed by."
    tax_rates: VenueTaxRates!
    venue_types: [String!]!
    doc_types: [String!]!
    "The doc_types entry uploaded beside a GSTIN, not from the general list."
    gstin_doc_type: String!
    "The doc_types entry uploaded beside a PAN, not from the general list."
    pan_doc_type: String!
    capacity_item_limit: Int!
    "What a space can be for, in the order to offer them."
    space_kinds: [VenueSpaceKind!]!
    space_kind_other_max_length: Int!
    space_label_max_length: Int!
    space_capacity_max: Int!
    "Characters in the name of a TABLE space."
    table_label_max_length: Int!
    "People one TABLE space may hold."
    table_seats_max: Int!
    "The most categories one venue may belong to (venue_categories)."
    category_limit: Int!
    amenities: [String!]!
    facilities: [String!]!
    security: [String!]!
    "Entries a venue may add of its own to each of its amenities, facilities and security lists."
    own_option_limit: Int!
    "Characters in one of a venue's own entries."
    own_option_max_length: Int!
    food_diets: [VenueFoodDiet!]!
    food_spice_levels: [VenueFoodSpiceLevel!]!
    food_menu_limit: Int!
    food_image_limit: Int!
    food_price_max: Int!
    food_discount_max_pct: Int!
    "Videos one dish may carry."
    food_video_limit: Int!
    "Videos the venue page may carry."
    venue_video_limit: Int!
    "Tables a venue may print per-table QR stickers for."
    food_table_limit: Int!
    rental_units: [VenueRentalUnit!]!
    rental_item_limit: Int!
    rental_image_limit: Int!
    rental_rate_max: Int!
    rental_deposit_max: Int!
    rental_stock_max: Int!
    rental_per_guest_max: Int!
    rental_terms_max: Int!
    "Category rows one rented item may be offered under."
    rental_category_limit: Int!
  }

  type VenueOperatingHours {
    open: String!
    close: String!
  }

  type VenueRules {
    buffer_minutes: Int!
    min_notice_minutes: Int!
    max_advance_days: Int!
    max_bookings_per_slot: Int!
    allow_instant_booking: Boolean!
    allow_waitlist: Boolean!
    booking_approval_required: Boolean!
    allow_multiple_bookings: Boolean!
  }

  type VenueAutoExtend {
    enabled: Boolean!
    template_id: ID
    horizon_days: Int!
    until: String!
  }

  enum VenueCancellationChargeType {
    PERCENT
    AMOUNT
  }

  "One band of a venue's cancellation policy — cancelling INSIDE hours_before of the slot start costs this much."
  type VenueCancellationTier {
    "Hours before the slot start this band covers. The tightest matching band wins."
    hours_before: Int!
    charge_type: VenueCancellationChargeType!
    "A percent of the slot price (0-100), or a flat amount."
    value: Float!
  }

  "One refund band of the venue's auto-cancellation ladder — a pod cancelled with MORE than hours_before hours still to run refunds this share of the ticket money."
  type VenueCancellationRefundTier {
    "Notice, in hours, this band needs. The widest matching band wins, so more notice never refunds less."
    hours_before: Int!
    "Share of the attendee's ticket money returned (0-100)."
    refund_pct: Float!
  }

  "What a venue owner charges for a late cancellation, or whether they take one at all."
  type VenueCancellationPolicy {
    "Bookings may only be rescheduled, never cancelled. The bands do not apply while this is on."
    reschedule_only: Boolean!
    "Ordered widest window first."
    tiers: [VenueCancellationTier!]!
    "Hours before a pod starts within which a pod at this venue is auto-cancelled while its finance stays negative against the venue's potential earnings. Defaults to 6."
    trigger_hours: Int!
    "The refund every enrolled attendee gets when that auto-cancel fires, widest window first. Empty refunds in full."
    refund_tiers: [VenueCancellationRefundTier!]!
  }

  "The least a venue takes from one booking on one pricing basis (rupees). A host's offer below it is refused (BELOW_MIN_BUSINESS)."
  type VenueMinBusiness {
    "PER_GUEST (per guest), PER_HOUR (per hour) or FLAT (per booking)."
    model: VenueOfferModel!
    amount: Float!
  }

  "A venue's Fees & Minimum Spend as a host weighs it before picking the venue for a pod (rupees)."
  type VenueHostTerms {
    venue_id: ID!
    "The fewest guests an offer is paid for: the venue's own setting, else the platform default."
    min_guests: Int!
    "The least the venue takes on each pricing basis."
    min_business: [VenueMinBusiness!]!
    "The least one booking's offer must come to (0 = none)."
    min_spend: Float!
    cleaning_fee: Float!
    "Charged only when the booking brings pets."
    pet_fee: Float!
    "Refundable, settled at the venue — never part of the price."
    deposit: Float!
    "GST is added to the venue's price."
    gst_enabled: Boolean!
    "The venue hosts a category the host is granted, so they may pick it for a pod. Create Pod refuses a venue that does not host the pod's club category."
    suits_host: Boolean!
  }

  input VenueMinBusinessInput {
    model: VenueOfferModel!
    amount: Float!
  }

  "A venue's own terms for hosts' booking offers. 0 = the platform's default (Admin settings)."
  type VenueOfferSettings {
    "The fewest guests a host may offer to book for."
    min_guests: Int!
    "Hours either side has to answer an offer or a counter before it expires."
    response_hours: Int!
    "The least the venue takes, one per pricing basis (per guest, per hour, per booking)."
    min_business: [VenueMinBusiness!]!
    "The least one booking's offer must come to, in rupees: the rate times the fewest guests, times the hours, or the flat price. 0 = none."
    min_spend: Float!
    "The venue is open to free bookings for initiatives: hosts may ask for it free (offer model FREE), which makes the pod free too. Off by default."
    free_booking: Boolean!
    "A host's opening offer that meets every amount here (on a basis the venue named an amount for) is accepted at once and the pod goes live, without the owner answering it. Never a free ask or a free pod. Off by default."
    auto_accept: Boolean!
  }

  input VenueOfferSettingsInput {
    "0 = the platform default (0-1000)."
    min_guests: Int
    "0 = the platform default (0-720)."
    response_hours: Int
    "At least one, one per pricing basis. Left out: unchanged."
    min_business: [VenueMinBusinessInput!]
    "Rupees, 0 = none. Left out: unchanged."
    min_spend: Float
    "Open to free bookings for initiatives. Left out: unchanged."
    free_booking: Boolean
    "Accept a host's opening offer that meets every minimum by itself. Left out: unchanged."
    auto_accept: Boolean
  }

  type VenueSettings {
    "Booking offers: minimum guests, response time and the venue's minimums (Fees & Minimum Spend)."
    offers: VenueOfferSettings!
    operating_hours: VenueOperatingHours!
    weekly_off_days: [Int!]!
    holidays: [String!]!
    rules: VenueRules!
    auto_extend: VenueAutoExtend!
    cancellation: VenueCancellationPolicy!
  }

  input VenueOperatingHoursInput {
    open: String!
    close: String!
  }

  input VenueRulesInput {
    buffer_minutes: Int
    min_notice_minutes: Int
    max_advance_days: Int
    max_bookings_per_slot: Int
    allow_instant_booking: Boolean
    allow_waitlist: Boolean
    booking_approval_required: Boolean
    allow_multiple_bookings: Boolean
  }

  input VenueAutoExtendInput {
    enabled: Boolean
    template_id: ID
    horizon_days: Int
    until: String
  }

  input VenueCancellationTierInput {
    hours_before: Int!
    charge_type: VenueCancellationChargeType!
    value: Float!
  }

  input VenueCancellationRefundTierInput {
    hours_before: Int!
    refund_pct: Float!
  }

  input VenueCancellationPolicyInput {
    reschedule_only: Boolean
    tiers: [VenueCancellationTierInput!]
    trigger_hours: Int
    refund_tiers: [VenueCancellationRefundTierInput!]
  }

  input VenueSettingsInput {
    offers: VenueOfferSettingsInput
    operating_hours: VenueOperatingHoursInput
    weekly_off_days: [Int!]
    holidays: [String!]
    rules: VenueRulesInput
    auto_extend: VenueAutoExtendInput
    cancellation: VenueCancellationPolicyInput
  }

  "One page of a venue's setup, the same list on every app."
  enum VenueSetupSectionKey {
    DETAILS
    TYPE_CAPACITY
    AMENITIES
    LEAVES
    FEES
    PRICE_RULES
    CANCELLATION
    PAYOUT
  }

  "One thing a venue fills in while it is set up."
  enum VenueSetupField {
    CITY
    CATEGORY
    COVER_PHOTO
    VENUE_TYPE
    CAPACITY
    AMENITIES
    FACILITIES
    SECURITY
    HOLIDAYS
    MIN_BUSINESS
    PRICE_RULES
    CANCELLATION
    PAYOUT_ACCOUNT
  }

  type VenueSetupSection {
    key: VenueSetupSectionKey!
    "Bookings break or go unprotected without it."
    required: Boolean!
    done: Int!
    total: Int!
    missing: [VenueSetupField!]!
  }

  type VenueSetupProgress {
    "Filled fields out of all of them, 0 to 100."
    percent: Int!
    "Every required field is filled."
    ready: Boolean!
    sections: [VenueSetupSection!]!
  }

  type Venue {
    id: ID!
    owner_user_id: ID!
    venue_name: String!
    venue_type: String!
    capacity: Int!
    "The fewest guests a host's booking offer may be for: the venue's own setting, else the platform default."
    offer_min_guests: Int!
    "Hours either side has to answer a booking offer or counter: the venue's own setting, else the platform default."
    offer_response_hours: Int!
    "The least the venue takes per booking on each pricing basis (Create Pod's offer step shows it; an offer below it is refused)."
    offer_min_business: [VenueMinBusiness!]!
    "The least one booking's offer must come to (rupees, 0 = none). A host's offer or counter below it is refused (BELOW_MIN_SPEND)."
    offer_min_spend: Float!
    "The venue takes free bookings for initiatives: Create Pod offers it the Free option, and a free venue makes the pod free."
    offer_free_booking: Boolean!
    "The venue accepts a host's opening offer that meets its minimums by itself: the pod goes live without the owner answering."
    offer_auto_accept: Boolean!
    capacity_items: [VenueCapacityItem!]!
    "The venue serves food. On publicVenue the menu is empty unless this is on."
    offers_food: Boolean!
    food_menu: [VenueFoodItem!]!
    food_ordering: VenueFoodOrdering!
    food_licences: VenueFoodLicences!
    "The venue's table labels, one per-table QR sticker each. Always empty on publicVenue."
    food_tables: [String!]!
    "The venue rents items out. On publicVenue the list is empty unless this is on, and shows available items only."
    offers_rentals: Boolean!
    rental_items: [VenueRentalItem!]!
    "The venue's own rental terms (rich-text HTML), shown to guests with Duncit's."
    rental_terms_html: String!
    "Whether a refundable deposit is taxed with the rent. Set in the Venues console."
    rental_deposit_gst: Boolean!
    "Every category the venue belongs to, primary first. Empty only while the venue has none."
    venue_categories: [VenueCategory!]!
    "The primary category — always venue_categories[0]. Kept for clients that read one."
    venue_category: VenueCategory!
    "Super/Category/Sub the owner picked in the venue onboarding survey (from their OnboardingMeeting). Pre-fills Edit Venue when the venue has none; null when there is no survey scope."
    survey_category: VenueCategory
    description: String!
    amenities: [String!]!
    facilities: [String!]!
    security: [String!]!
    cover_image_url: String!
    gallery: [String!]!
    "Venue videos: uploaded clips or YouTube video links."
    videos: [String!]!
    location_id: ID
    country: String!
    country_code: String!
    address_line1: String!
    address_line2: String!
    city: String!
    state: String!
    state_code: String!
    locality: String!
    postal_code: String!
    lat: Float
    lng: Float
    documents: [VenueDocument!]!
    gstin: String!
    "The venue's GST declaration; null when it has made none, and always null on public reads."
    tax_profile: VenueTaxProfile
    pan: String!
    bank_account: BankAccountVerification!
    owner_name: String!
    owner_email: String!
    owner_phone: String!
    owner_dob: String
    owner_address: String!
    tags: [String!]!
    venue_share_pct: Float!
    venue_commission_pct: Float!
    "The commission set on this venue (0 = a real 0%), or null when it follows Finance's default."
    venue_commission_override: Float
    "Venue-offer pricing: true = a price offered for this venue already includes its GST (extracted), false = GST is added on top, null = follow Finance's default. A host's own switch wins."
    venue_gst_inclusive: Boolean
    "Venue-offer pricing: true = Duncit's commission comes out of the offered price, false = it is added on top, null = follow Finance's default. A host's own switch wins."
    venue_commission_inclusive: Boolean
    "Admin-set cap on monthly host Pod Requests; null = the default of 10."
    host_requests_limit_override: Int
    settings: VenueSettings!
    "How far the venue is set up, for its owner and staff. Null on the public venue queries."
    setup_progress: VenueSetupProgress
    step_completed: Int!
    "Permanent human id (VEN-000001) — Onboarded Venues table."
    venue_no: String
    status: VenueStatus!
    is_active: Boolean!
    "Every pod booked at this venue that is not cancelled or a test event, whatever its stage. NOT the events held: use venuePodsSummary.events_conducted."
    pod_count: Int!
    reviewer_notes: String!
    submitted_at: String
    approved_at: String
    rejected_at: String
    created_at: String!
    updated_at: String!
  }

  "Server-side table page for the shared table engine (venuesTable / myVenuesTable)."
  type VenueTablePage {
    rows: [Venue!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input VenueStep1Input {
    venue_name: String!
    "Omitted keeps the stored type (owners set it from Venue Options > Type, Capacity & Hours)."
    venue_type: String
    "Omitted keeps the stored total; capacity_items wins when sent."
    capacity: Int
    capacity_items: [VenueCapacityItemInput!]
    offers_food: Boolean
    food_menu: [VenueFoodItemInput!]
    food_ordering: VenueFoodOrderingInput
    food_licences: VenueFoodLicencesInput
    "The venue's table labels (at most venueRegistrationConfig.food_table_limit). Omitted keeps the stored list."
    food_tables: [String!]
    offers_rentals: Boolean
    "The whole list of rented items (at most venueRegistrationConfig.rental_item_limit). Omitted keeps the stored list."
    rental_items: [VenueRentalItemInput!]
    "The venue's own rental terms (rich-text HTML). Omitted keeps the stored terms."
    rental_terms_html: String
    """
    Every category the venue belongs to, primary first (at most
    venueRegistrationConfig.category_limit; a repeated sub category is dropped).
    Wins over venue_category when both are sent. Omitted or empty leaves the
    venue's categories to venue_category.
    """
    venue_categories: [VenueCategoryInput!]
    "Single-category clients: the primary. Ignored when venue_categories is sent."
    venue_category: VenueCategoryInput
    description: String
    amenities: [String!]
    facilities: [String!]
    security: [String!]
    cover_image_url: String
    gallery: [String!]
    "At most venueRegistrationConfig.venue_video_limit YouTube video links or uploaded clips. Omitted keeps the stored list."
    videos: [String!]
    location_id: ID
    country: String
    country_code: String
    address_line1: String!
    address_line2: String
    city: String!
    state: String!
    state_code: String
    locality: String
    postal_code: String!
    lat: Float
    lng: Float
    tags: [String!]
  }

  "How a venue is registered for GST. A COMPOSITION venue charges its guests no GST."
  enum VenueTaxRegistration {
    REGISTERED
    COMPOSITION
    UNREGISTERED
  }

  "What the business is. A HOTEL above the room rate threshold is specified premises."
  enum VenueTaxCategory {
    RESTAURANT
    HOTEL
    OTHER
  }

  "The venue's GST declaration."
  type VenueTaxProfile {
    registration: VenueTaxRegistration!
    category: VenueTaxCategory!
    "A hotel's highest room rate per day in the previous financial year; null otherwise."
    room_tariff: Float
    "A hotel that declared itself specified premises whatever its room rate."
    specified_premises_opted_in: Boolean!
  }

  input VenueTaxProfileInput {
    "REGISTERED and COMPOSITION need the venue's GSTIN; UNREGISTERED needs there to be none."
    registration: VenueTaxRegistration!
    category: VenueTaxCategory!
    "Required for a HOTEL that has not opted in."
    room_tariff: Float
    specified_premises_opted_in: Boolean
  }

  "The rates a venue's GST declaration is billed by, from Finance."
  type VenueTaxRates {
    "Food GST percent of a venue that sets none of its own."
    standard_food_gst_pct: Int!
    "Food GST percent at specified premises."
    specified_premises_gst_pct: Int!
    "Rupees per room per day; a hotel above it is specified premises."
    tariff_threshold: Float!
  }

  input VenueStep2Input {
    documents: [VenueDocumentInput!]!
    gstin: String
    pan: String
    "Omitted keeps the stored declaration."
    tax_profile: VenueTaxProfileInput
  }

  input VenueStep3Input {
    owner_name: String!
    owner_email: String!
    owner_phone: String!
    owner_dob: String
    owner_address: String
    bank_account: BankAccountVerificationInput
  }

  """
  The only fields an owner may change on an APPROVED venue: description,
  images, capacity list, food menu and ordering, owner contact details, and appended (never replaced)
  documents. Everything else is locked after approval.
  """
  input UpdateApprovedVenueInput {
    description: String
    cover_image_url: String
    gallery: [String!]
    "Omitted keeps the stored list."
    videos: [String!]
    capacity_items: [VenueCapacityItemInput!]
    offers_food: Boolean
    food_menu: [VenueFoodItemInput!]
    food_ordering: VenueFoodOrderingInput
    food_licences: VenueFoodLicencesInput
    "Omitted keeps the stored list."
    food_tables: [String!]
    offers_rentals: Boolean
    "Omitted keeps the stored list."
    rental_items: [VenueRentalItemInput!]
    "The venue's own rental terms (rich-text HTML). Omitted keeps the stored terms."
    rental_terms_html: String
    """
    The venue's GST number, printed on its food invoices. Accepted only while the
    venue has none: once one is saved, only the venues console (adminUpdateVenue)
    may change it. Sending the saved number again is a no-op; empty is ignored.
    """
    gstin: String
    "Omitted keeps the stored declaration."
    tax_profile: VenueTaxProfileInput
    add_documents: [VenueDocumentInput!]
    owner_name: String
    owner_phone: String
    owner_dob: String
    owner_address: String
  }

  """
  The parts of a venue its owner sets up from Venue Options, at any status
  (draft, under review or approved). Omitted fields keep what is stored.
  """
  input VenueSetupInput {
    "One of venueRegistrationConfig.venue_types. Locked for the owner once the venue is approved."
    venue_type: String
    capacity_items: [VenueCapacityItemInput!]
    """
    venueRegistrationConfig.amenities options plus at most own_option_limit
    entries of the venue's own (each up to own_option_max_length characters),
    kept on this venue only. The same holds for facilities and security.
    """
    amenities: [String!]
    facilities: [String!]
    security: [String!]
    offers_food: Boolean
    "The whole menu, for a venue not yet approved (an approved one edits it on Food > Menu). Omitted keeps the stored menu."
    food_menu: [VenueFoodItemInput!]
    food_ordering: VenueFoodOrderingInput
    food_licences: VenueFoodLicencesInput
    "Omitted keeps the stored list."
    food_tables: [String!]
    "The venue's GST number for its food invoices. Accepted only while the venue has none."
    gstin: String
    "Omitted keeps the stored declaration."
    tax_profile: VenueTaxProfileInput
  }

  "Derived lifecycle bucket of a pod at a venue."
  enum VenuePodBucket {
    UPCOMING
    ONGOING
    COMPLETED
    CANCELLED
  }

  "One pod booked at a venue the caller owns (Partners → Venues → Pods)."
  type VenuePod {
    id: ID!
    pod_slug: String!
    pod_title: String!
    pod_date_time: String!
    pod_end_date_time: String
    pod_amount: Int!
    pod_type: PodType!
    no_of_spots: Int!
    attendee_count: Int!
    "Attendee user ids — resolve names via publicUsersByIds."
    pod_attendees: [ID!]!
    host_names: [String!]!
    venue_id: ID!
    venue_name: String!
    bucket: VenuePodBucket!
    is_active: Boolean!
    "Marked as a test event by staff; the summary leaves it out."
    is_test: Boolean!
    completed_at: String
    "Set when the pod was cancelled (soft-deleted)."
    cancelled_at: String
    created_at: String!
  }


  "Roll-up figures for exactly the venuePods scope, over every pod in it."
  type VenuePodSummary {
    "Venues the figures cover."
    scope_count: Int!
    total: Int!
    upcoming: Int!
    ongoing: Int!
    "Over: past its end, or completed."
    completed: Int!
    cancelled: Int!
    """
    Events really completed (submitted by the host or settled by Finance). A pod
    whose end time merely passed is in completed but not here.
    """
    events_conducted: Int!
    total_spots: Int!
    filled_spots: Int!
    total_attendees: Int!
    fill_rate: Float!
    next_pod_date_time: String
    total_revenue: Float!
    currency_symbol: String!
  }

  "Outcome of a venue owner cancelling a pod booked at their venue."
  type VenueCancelPodResult {
    "The cancelled pod's id."
    pod_id: ID!
    "Account Health points deducted from the venue for this cancellation."
    health_penalty: Int!
    "The venue's Account Health score after the deduction."
    venue_health_score: Int!
    "Attendee payments refunded by this cancellation."
    refunded_count: Int!
  }

  extend type Query {
    "Without venue_id: the owner's current application. With venue_id: that venue (must be the owner's)."
    myVenue(venue_id: ID): Venue
    myVenues: [Venue!]!
    "Pods at the caller's venues, all states incl. cancelled. venue_id narrows to one owned venue."
    venuePods(venue_id: ID): [VenuePod!]!
    """
    Header figures for Venue Studio, over EVERY approved booking at the caller's
    venues — the list is capped at 500 rows, these numbers are not.
    """
    venuePodsSummary(venue_id: ID): VenuePodSummary!
    "Owner-scoped table page over the caller's venues (shared table engine)."
    myVenuesTable(query: TableQueryInput): VenueTablePage!
    venues(status: VenueStatus): [Venue!]!
    "Admin/onboarding table page over all venues (shared table engine)."
    venuesTable(query: TableQueryInput): VenueTablePage!
    venue(venue_doc_id: ID!): Venue
    "APPROVED, active venues for the consumer Venues page — optionally scoped to a location, with server-side search + Super→Cat→Sub category filter (a venue matches when ANY one of its categories carries every level given). No args = every public venue (legacy callers)."
    publicVenues(location_id: ID, search: String, super_category_id: ID, category_id: ID, sub_category_id: ID): [Venue!]!
    "Public single-venue detail (APPROVED + active only)."
    publicVenue(venue_id: ID!): Venue
    "Fees & Minimum Spend of the given APPROVED, active venues, in the order asked (at most 200 ids). Active hosts only — empty for anyone else."
    venueHostTerms(venue_ids: [ID!]!): [VenueHostTerms!]!
    "APPROVED, active venues that auto-match a club by location (+ locality) + Super/Sub category on ANY of the venue's categories (admin Club form). Empty when no location is given."
    matchingVenues(location_id: ID!, locality: String, super_category_id: ID, category_id: ID): [Venue!]!
    venueRegistrationConfig: VenueRegistrationConfig!
  }

  extend type Mutation {
    "venue_id targets a specific editable (DRAFT/REJECTED) venue of the owner; omitted = current draft (created if needed)."
    submitVenueStep1(input: VenueStep1Input!, venue_id: ID): Venue!
    submitVenueStep2(input: VenueStep2Input!, venue_id: ID): Venue!
    submitVenueStep3(input: VenueStep3Input!, venue_id: ID): Venue!
    submitVenueFinal(venue_id: ID): Venue!
    "Owner edits the editable subset of an APPROVED venue (documents append-only)."
    updateApprovedVenue(venue_id: ID!, input: UpdateApprovedVenueInput!): Venue!
    "Owner sets up their venue's type, capacity, amenities and food settings, at any status."
    updateVenueSetup(venue_id: ID!, input: VenueSetupInput!): Venue!
    "Refused (VENUE_SETUP_INCOMPLETE) while the venue has no city, category, venue type or capacity."
    approveVenue(venue_doc_id: ID!, notes: String, tags: [String!]): Venue!
    rejectVenue(venue_doc_id: ID!, notes: String!): Venue!
    adminCreateVenue(
      owner_user_id: ID!
      step1: VenueStep1Input!
      step2: VenueStep2Input!
      step3: VenueStep3Input!
      submit: Boolean
    ): Venue!
    adminUpdateVenue(
      venue_doc_id: ID!
      step1: VenueStep1Input!
      step2: VenueStep2Input!
      step3: VenueStep3Input!
      status: VenueStatus
    ): Venue!
    setVenueActive(venue_doc_id: ID!, active: Boolean!): Venue!
    "venue_commission_pct: null puts the venue back on Finance's default; leaving it out changes nothing. exact: true makes 0 a real 0%."
    setVenueDeductions(venue_doc_id: ID!, venue_share_pct: Float!, venue_commission_pct: Float, exact: Boolean): Venue!
    """
    The venue's venue-offer pricing switches — whether a price offered for it
    already includes its GST and Duncit's commission. Each field sent is
    written (true, false, or null = follow Finance's default); one left out is
    unchanged. Venue governance + Finance only: a venue owner is refused. Prices
    already offered or agreed keep the switches they were priced with.
    """
    setVenuePricingInclusion(venue_doc_id: ID!, input: VenuePricingInclusionInput!): Venue!
    "Admin-only: the venue's monthly host Pod Request limit (null = the default of 10)."
    setVenueHostRequestLimit(venue_doc_id: ID!, limit: Int): Venue!
    "Onboarding review: how long before a pod starts a finance-negative pod at this venue is auto-cancelled, and what its attendees are refunded."
    setVenueCancellationTrigger(venue_doc_id: ID!, trigger_hours: Int!, refund_tiers: [VenueCancellationRefundTierInput!]!): Venue!
    "Owner (or admin) updates operating hours, weekly-off, holidays + booking rules."
    updateVenueSettings(venue_doc_id: ID!, input: VenueSettingsInput!): Venue!
    "Venue owner cancels an UPCOMING pod booked at their venue: refunds every successful attendee payment, emails the audience and deducts the Account Health penalty configured in Admin > Pods > Pod Settings."
    venueCancelPod(pod_id: ID!, reason: String!): VenueCancelPodResult!
    "Developer-only permanent delete. Re-confirm with your own email + password. Cannot be undone; blocked if the venue still has live pods/booked slots."
    deleteVenue(venue_doc_id: ID!, email: String!, password: String!): Boolean!
  }
`;
