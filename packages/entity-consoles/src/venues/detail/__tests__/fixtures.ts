import type { AdminVenueDetail, VenueSettings } from '../queries';

/** A fully-filed venue, as the AdminVenueDetail query returns it. Every card
 * test starts from this and blanks only the fields its branch is about. */
export const venueSettings = (over: Partial<VenueSettings> = {}): VenueSettings => ({
  operating_hours: { open: '09:00', close: '22:00' },
  weekly_off_days: [3, 1],
  holidays: ['2026-10-02T00:00:00.000Z'],
  rules: {
    buffer_minutes: 15,
    min_notice_minutes: 120,
    max_advance_days: 30,
    max_bookings_per_slot: 2,
    allow_instant_booking: true,
    allow_waitlist: false,
    booking_approval_required: true,
    allow_multiple_bookings: false,
  },
  auto_extend: { enabled: true, template_id: 'tpl-1', horizon_days: 14, until: '2026-12-31T00:00:00.000Z' },
  cancellation: {
    reschedule_only: false,
    tiers: [
      { hours_before: 24, charge_type: 'PERCENT', value: 50 },
      { hours_before: 6, charge_type: 'AMOUNT', value: 1500 },
    ],
    trigger_hours: 48,
    refund_tiers: [{ hours_before: 24, refund_pct: 50 }],
  },
  // The venue set its own minimum and left the response time to Duncit — and
  // names the business it hopes for, stored in an order other than the pickers'.
  offers: {
    min_guests: 10,
    response_hours: 0,
    min_business: [
      { model: 'PER_HOUR', amount: 400 },
      { model: 'PER_GUEST', amount: 200 },
    ],
  },
  ...over,
});

export const makeVenue = (over: Partial<AdminVenueDetail> = {}): AdminVenueDetail => ({
  id: 'venue-1',
  venue_no: 'DUN-VEN-2210',
  owner_user_id: 'user-9',
  step_completed: 6,
  setup_progress: null,
  venue_name: 'The Board Room Cafe',
  venue_type: 'Cafe',
  status: 'APPROVED',
  is_active: true,
  pod_count: 18,
  capacity: 40,
  capacity_items: [
    { label: 'Terrace', capacity: 24 },
    { label: 'Loft', capacity: 16 },
  ],
  offers_food: false,
  food_menu: [],
  food_ordering: {
    enabled: false,
    discount_pct: 0,
    razorpay_linked: false,
    tax_override: false,
    tax_mode: 'INCLUSIVE',
    gst_pct: 5,
  },
  food_licences: {
    fssai_number: '',
    fssai_document_url: '',
    liquor_licence_number: '',
    liquor_document_url: '',
  },
  food_tables: [],
  venue_category: {
    super_category_id: 'sc-1',
    category_id: 'c-1',
    sub_category_id: 's-1',
    super_category_name: 'For You',
    category_name: 'Games',
    sub_category_name: 'Board Games',
  },
  // Primary first — entry 0 is the same triple `venue_category` mirrors.
  venue_categories: [
    {
      super_category_id: 'sc-1',
      category_id: 'c-1',
      sub_category_id: 's-1',
      super_category_name: 'For You',
      category_name: 'Games',
      sub_category_name: 'Board Games',
    },
    {
      super_category_id: 'sc-1',
      category_id: 'c-2',
      sub_category_id: 's-2',
      super_category_name: 'For You',
      category_name: 'Quizzes',
      sub_category_name: 'Pub Quiz',
    },
  ],
  description: 'Two floors of board games in Indiranagar.',
  amenities: ['Wi-Fi'],
  facilities: ['Parking'],
  security: ['CCTV'],
  tags: ['cozy'],
  cover_image_url: 'https://ik.imagekit.io/duncit/venue-1.jpg',
  gallery: ['https://ik.imagekit.io/duncit/venue-1-a.jpg'],
  videos: [],
  country: 'India',
  country_code: 'IN',
  state_code: 'KA',
  location_id: 'loc-1',
  address_line1: '12 100 Feet Road',
  address_line2: 'HAL 2nd Stage',
  city: 'Bengaluru',
  state: 'Karnataka',
  locality: 'Indiranagar',
  postal_code: '560038',
  lat: 12.9716,
  lng: 77.6412,
  owner_name: 'Asha Rao',
  owner_email: 'asha@duncit.com',
  owner_phone: '+919876543210',
  owner_dob: '1990-05-14T00:00:00.000Z',
  owner_address: '44 Residency Road, Bengaluru',
  gstin: '29ABCDE1234F1Z5',
  pan: 'ABCDE1234F',
  bank_account: {
    payout_method: 'BANK',
    account_holder_name: 'Asha Rao',
    account_number: '001122334455',
    ifsc_code: 'HDFC0000123',
    upi_id: 'asha@okhdfc',
  },
  venue_share_pct: 70,
  venue_commission_pct: 12,
  venue_commission_override: 12,
  host_requests_limit_override: null,
  offer_min_guests: 10,
  offer_response_hours: 24,
  settings: venueSettings(),
  documents: [
    { type: 'GST Certificate', url: 'https://ik.imagekit.io/duncit/gst.pdf', uploaded_at: '2026-03-04T10:15:00.000Z' },
  ],
  reviewer_notes: 'Checked the lease.',
  submitted_at: '2026-03-01T09:00:00.000Z',
  approved_at: '2026-03-05T11:30:00.000Z',
  rejected_at: null,
  created_at: '2026-02-20T08:00:00.000Z',
  updated_at: '2026-03-06T12:00:00.000Z',
  ...over,
});

/** A venue as the server sends it — every object carries its typename, which is
 * what `MockedProvider` (default `addTypename`) needs to write it to the cache. */
export const venuePayload = (venue: AdminVenueDetail) => {
  const { settings } = venue;
  // The server always answers every field: a partial read would be asked again on the next cache write.
  const offers = { min_guests: 0, response_hours: 0, min_spend: 0, free_booking: false, auto_accept: false, ...settings.offers };
  return {
    ...venue,
    __typename: 'Venue',
    capacity_items: venue.capacity_items.map((item) => ({
      kind: null,
      kind_other: '',
      photo_url: '',
      ai_enabled: false,
      table_id: null,
      ...item,
      __typename: 'VenueCapacityItem',
    })),
    food_menu: venue.food_menu.map((item) => ({ ...item, __typename: 'VenueFoodItem' })),
    food_ordering: { ...venue.food_ordering, __typename: 'VenueFoodOrdering' },
    food_licences: venue.food_licences ? { ...venue.food_licences, __typename: 'VenueFoodLicences' } : null,
    venue_category: { ...venue.venue_category, __typename: 'VenueCategory' },
    venue_categories: venue.venue_categories.map((entry) => ({ ...entry, __typename: 'VenueCategory' })),
    bank_account: { ...venue.bank_account, __typename: 'VenueBankAccount' },
    tax_profile: venue.tax_profile ? { ...venue.tax_profile, __typename: 'VenueTaxProfile' } : null,
    // A record built before booking offers reads Duncit's defaults (8 guests, 24 hours).
    offer_min_guests: venue.offer_min_guests ?? 8,
    offer_response_hours: venue.offer_response_hours ?? 24,
    // A venue that set neither pricing switch follows Finance's default for both.
    venue_gst_inclusive: venue.venue_gst_inclusive ?? null,
    venue_commission_inclusive: venue.venue_commission_inclusive ?? null,
    settings: {
      ...settings,
      __typename: 'VenueSettings',
      operating_hours: { ...settings.operating_hours, __typename: 'VenueOperatingHours' },
      rules: { ...settings.rules, __typename: 'VenueRules' },
      auto_extend: { ...settings.auto_extend, __typename: 'VenueAutoExtend' },
      cancellation: {
        ...settings.cancellation,
        __typename: 'VenueCancellation',
        tiers: settings.cancellation.tiers.map((tier) => ({ ...tier, __typename: 'VenueCancellationTier' })),
        refund_tiers: settings.cancellation.refund_tiers.map((tier) => ({ ...tier, __typename: 'VenueRefundTier' })),
      },
      offers: {
        ...offers,
        __typename: 'VenueOfferSettings',
        min_business: (offers.min_business ?? []).map((row) => ({ ...row, __typename: 'VenueMinBusiness' })),
      },
    },
    documents: venue.documents?.map((doc) => ({ ...doc, __typename: 'VenueDocument' })) ?? null,
  };
};

/** A GraphQL-shaped nullable read of a field the TS type marks as present —
 * what the cards defend against when an older record lacks it. */
export const missing = <T>() => null as unknown as T;
