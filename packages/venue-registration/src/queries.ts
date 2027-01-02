import { gql } from '@apollo/client';
import { VENUE_SETTINGS_FRAGMENT } from '@duncit/availability-calendar';

export const MY_VENUE = gql`
  query MyVenue($venue_id: ID) {
    me {
      user_id
      full_name
      first_name
      last_name
      email
    }
    myVenue(venue_id: $venue_id) {
      id
      step_completed
      status
      created_at
      updated_at
      is_active
      venue_name
      venue_type
      capacity
      capacity_items {
        label
        capacity
      }
      offers_food
      food_menu {
        id
        name
        description
        category
        price
        images
        diet
        spice_level
        is_available
        videos
        original_price
        saving_display
        barcode
      }
      food_licences {
        fssai_number
        fssai_document_url
        liquor_licence_number
        liquor_document_url
      }
      food_tables
      food_ordering {
        enabled
        razorpay_integration_id
        discount_pct
        tax_override
        tax_mode
        gst_pct
      }
      venue_category {
        super_category_id
        category_id
        sub_category_id
        super_category_name
        category_name
        sub_category_name
      }
      # Every category, primary first — what the form's category rows hydrate
      # from; venue_category above is the legacy single, read only as a fallback.
      venue_categories {
        super_category_id
        category_id
        sub_category_id
        super_category_name
        category_name
        sub_category_name
      }
      description
      amenities
      facilities
      security
      location_id
      country
      country_code
      state
      state_code
      city
      locality
      postal_code
      address_line1
      address_line2
      cover_image_url
      gallery
      videos
      gstin
      tax_profile {
        registration
        category
        room_tariff
        specified_premises_opted_in
      }
      pan
      documents { type url }
      owner_name
      owner_email
      owner_phone
      owner_dob
      owner_address
      bank_account {
        payout_method
        account_holder_name
        account_number
        ifsc_code
        upi_id
      }
      reviewer_notes
      # Leaves & Holidays section edits settings.holidays
      settings {
        holidays
      }
    }
    locations(filter: { is_active: true }) {
      id
      country
      country_code
      state
      state_code
      city
      location_name
      location_pincode
      location_zones {
        zone_name
        zone_code
        pincode
      }
    }
  }
`;

export const MY_VENUES = gql`
  query MyVenues {
    myVenues {
      id
      status
      created_at
      updated_at
      venue_name
      venue_type
      capacity
      capacity_items {
        label
        capacity
      }
      cover_image_url
      city
      locality
      ${VENUE_SETTINGS_FRAGMENT}
    }
  }
`;

export const REGISTRATION_CONFIG = gql`
  query VenueRegistrationConfig {
    venueRegistrationConfig {
      venue_types
      doc_types
      gstin_doc_type
      pan_doc_type
      tax_rates {
        standard_food_gst_pct
        specified_premises_gst_pct
        tariff_threshold
      }
      capacity_item_limit
      category_limit
      amenities
      facilities
      security
      own_option_limit
      own_option_max_length
      food_diets
      food_spice_levels
      food_menu_limit
      food_image_limit
      food_price_max
      food_discount_max_pct
      food_video_limit
      food_table_limit
      venue_video_limit
    }
  }
`;

export const STEP1 = gql`
  mutation V1($input: VenueStep1Input!, $venue_id: ID) {
    submitVenueStep1(input: $input, venue_id: $venue_id) { id step_completed status }
  }
`;

export const STEP2 = gql`
  mutation V2($input: VenueStep2Input!, $venue_id: ID) {
    submitVenueStep2(input: $input, venue_id: $venue_id) { id step_completed }
  }
`;

export const STEP3 = gql`
  mutation V3($input: VenueStep3Input!, $venue_id: ID) {
    submitVenueStep3(input: $input, venue_id: $venue_id) { id step_completed }
  }
`;

export const FINAL = gql`
  mutation VFinal($venue_id: ID) { submitVenueFinal(venue_id: $venue_id) { id status } }
`;

export const UPDATE_APPROVED_VENUE = gql`
  mutation UpdateApprovedVenue($venue_id: ID!, $input: UpdateApprovedVenueInput!) {
    updateApprovedVenue(venue_id: $venue_id, input: $input) { id status updated_at }
  }
`;

export const UPDATE_VENUE_HOLIDAYS = gql`
  mutation UpdateVenueHolidays($venue_doc_id: ID!, $input: VenueSettingsInput!) {
    updateVenueSettings(venue_doc_id: $venue_doc_id, input: $input) {
      id
      settings { holidays }
    }
  }
`;