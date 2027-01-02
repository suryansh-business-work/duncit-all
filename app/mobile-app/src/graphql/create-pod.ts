import { gql } from '@/generated/graphql';

/** Host status + the clubs/venue partners/products a host can attach a new
 * pod to, plus finance settings for the pricing panel. */
export const CreatePodOptionsDocument = gql(`
  query MobileCreatePodOptions {
    me {
      user_id
      roles
      selected_location_id
    }
    clubs(filter: { is_active: true }) {
      id
      club_name
      location_id
      locality
      super_category_id
      category_id
      matched_venues_count
      matched_venues {
        id
      }
      club_description
      club_feature_images_and_videos {
        url
        type
      }
    }
    locations(filter: { is_active: true }) {
      id
      location_name
      city
      state
      state_code
      country
      country_code
      location_image
      location_pincode
      active_club_count
      location_zones {
        zone_name
        pincode
        active_club_count
      }
    }
    publicVenues {
      id
      owner_user_id
      location_id
      venue_name
      venue_type
      capacity
      capacity_items {
        label
        capacity
      }
      offer_min_guests
      offer_min_business {
        model
        amount
      }
      offer_min_spend
      offer_free_booking
      venue_categories {
        super_category_id
        category_id
        sub_category_id
      }
      cover_image_url
      city
      locality
      address_line1
      state
      postal_code
      country
      owner_name
      owner_phone
      owner_email
      is_active
    }
    myHost {
      id
      status
      is_active
      host_categories {
        super_category_id
        category_id
        sub_category_id
        super_category_name
        category_name
        sub_category_name
      }
    }
    # What lists every active sub the host is granted, under its Super and Category.
    superCategories: categories(filter: { level: SUPER }) {
      id
      name
      is_active
    }
    subCategories: categories(filter: { level: SUB }) {
      id
      name
      parent_id
      is_active
      min_pax
      icon
    }
    # The category chips on What fall back to the parent category's icon.
    parentCategories: categories(filter: { level: CATEGORY }) {
      id
      name
      parent_id
      is_active
      icon
    }
    availablePodProducts {
      id
      product_name
      unit_cost
      available_count
      brand_name
      sku
      short_description
      description
      image_url
      images
      unit_type
      weight_volume
      tags
      super_category_id
      sub_category_id
      categories {
        super_category_id
        sub_category_id
      }
    }
    publicFinanceSettings {
      platform_fee_pct
      gst_pct
      currency_symbol
    }
  }
`);

/** Server-computed potential-earnings waterfall for the pricing panel —
 * amount is the GST-inclusive ticket price, venue_amount the picked slot's price.
 * A venue offer also sends its money at the venue's minimum guests (`min_spots`,
 * `offerEarningsArgs`), and the answer carries the take-home there (`minimum`);
 * its model and hours (`venue_offer_model`, `venue_hours`) hold it to the
 * venue's minimum business. `viable` is the create guard's verdict. mWeb twin. */
export const PotentialPodEarningsDocument = gql(`
  query MobilePotentialPodEarnings(
    $pod_amount: Float!
    $no_of_spots: Int!
    $venue_id: ID
    $venue_amount: Float
    $venue_commission_on_top: Float
    $min_spots: Int
    $venue_amount_at_min: Float
    $venue_commission_on_top_at_min: Float
    $venue_offer_model: VenueOfferModel
    $venue_hours: Float
    $own_venue: Boolean
  ) {
    potentialPodEarnings(
      pod_amount: $pod_amount
      no_of_spots: $no_of_spots
      venue_id: $venue_id
      venue_amount: $venue_amount
      venue_commission_on_top: $venue_commission_on_top
      min_spots: $min_spots
      venue_amount_at_min: $venue_amount_at_min
      venue_commission_on_top_at_min: $venue_commission_on_top_at_min
      venue_offer_model: $venue_offer_model
      venue_hours: $venue_hours
      own_venue: $own_venue
    ) {
      total_spots
      payable_spots
      viable
      viability_reason
      minimum_viable_ticket_price
      venue_min_business
      commission_saving
      commission_offers {
        offer_id
        name
      }
      minimum {
        total_spots
        waterfall {
          host_receives
        }
      }
      waterfall {
        amount
        gst_pct
        gst_amount
        net_amount
        platform_fee_pct
        platform_fee_amount
        pool_amount
        club_admin_pct
        club_admin_amount
        venue_amount
        venue_commission_pct
        venue_commission_amount
        venue_receives
        host_amount
        host_commission_pct
        host_commission_amount
        host_receives
        host_earn_pct
      }
    }
  }
`);

/** The ₹x99 ticket-price ladder behind Step 4's "Suggested Ticket Prices"
 * modal — same inputs as the earnings preview, minus the price itself. */
export const SuggestedTicketPricesDocument = gql(`
  query MobileSuggestedTicketPrices(
    $no_of_spots: Int!
    $venue_id: ID
    $venue_amount: Float
    $own_venue: Boolean
  ) {
    suggestedTicketPrices(
      no_of_spots: $no_of_spots
      venue_id: $venue_id
      venue_amount: $venue_amount
      own_venue: $own_venue
    ) {
      price
      host_receives
    }
  }
`);

/** Open availability slots on a venue partner's calendar (step 3). */
export const VenueAvailableSlotsDocument = gql(`
  query MobileVenueAvailableSlots($venue_id: ID!, $partner_request_id: ID) {
    venueAvailableSlots(venue_id: $venue_id, partner_request_id: $partner_request_id) {
      id
      start_at
      end_at
      whole_day
      price
      space_label
      capacity
      status
    }
  }
`);

/** A single draft to resume in the stepper. */
export const MyPodDraftDocument = gql(`
  query MobileMyPodDraft($draft_id: ID!) {
    myPodDraft(draft_id: $draft_id) {
      id
      payload
      step
    }
  }
`);

/** Drafts list shown under Host Studio. `expires_at` is the server-owned
 * deletion date the list sorts and highlights on. */
export const MyPodDraftsDocument = gql(`
  query MobileMyPodDrafts {
    myPodDrafts {
      id
      pod_title
      step
      updated_at
      expires_at
    }
  }
`);

/** Upserts the in-progress draft (autosave). */
export const SavePodDraftDocument = gql(`
  mutation MobileSavePodDraft($draft_id: ID, $input: PodDraftInput!) {
    savePodDraft(draft_id: $draft_id, input: $input) {
      id
    }
  }
`);

/** "Host again" — Create Pod filled from one of the host's own pods (no date,
 * slot or attendees). Read-only: the draft is saved once the host moves on. */
export const HostAgainPrefillDocument = gql(`
  query MobileHostAgainPrefill($pod_doc_id: ID!) {
    hostAgainPrefill(pod_doc_id: $pod_doc_id) {
      source_pod_id
      source_title
      payload
      step
      notices
    }
  }
`);

/** Removes a draft. */
export const DeletePodDraftDocument = gql(`
  mutation MobileDeletePodDraft($draft_id: ID!) {
    deletePodDraft(draft_id: $draft_id)
  }
`);

/** Validates + creates the real pod, then deletes the draft. The venue-approval
 * status routes the host: PENDING → waiting screen, else Host Management. */
export const PublishPodDraftDocument = gql(`
  mutation MobilePublishPodDraft($draft_id: ID!, $input: CreatePodInput!) {
    publishPodDraft(draft_id: $draft_id, input: $input) {
      id
      venue_approval_status
    }
  }
`);

/** AI + rules moderation preflight run when the host taps "Create Pod". */
export const ModeratePodContentDocument = gql(`
  mutation MobileModeratePodContent($input: ModeratePodContentInput!) {
    moderatePodContent(input: $input) {
      allowed
      violations {
        field
        step
        type
        message
        evidence
      }
    }
  }
`);

/** The selected club's "View club details" sheet — rating, WhatsApp chats and
 * the admins' contact details, read on demand for one club. mWeb twin:
 * CREATE_POD_CLUB_DETAILS (rule 27). */
export const CreatePodClubDetailsDocument = gql(`
  query MobileCreatePodClubDetails($club_doc_id: ID!) {
    club(club_doc_id: $club_doc_id) {
      id
      rating
      ratings_count
      club_whats_app_community_link
      club_whats_app_group_link
      club_admins {
        id
        name
        avatar_url
        email
        phone
        whatsapp
      }
    }
  }
`);

/** The Start screen's "Repeat a pod you hosted": the host's latest pods, a few
 * fields each — tapping one opens Host Again on it. mWeb twin: CREATE_POD_RECENT_PODS. */
export const CreatePodRecentPodsDocument = gql(`
  query MobileCreatePodRecentPods {
    myHostPodsTable(query: { page_size: 3 }) {
      rows { id pod_title locality no_of_spots pod_amount pod_type pod_images_and_videos { url type } }
    }
  }
`);
