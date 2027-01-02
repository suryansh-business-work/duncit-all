import { gql } from '@apollo/client';
import type { VenueSpaceSource, VenueTaxProfileRecord } from '@duncit/forms/schemas';
import type { VenueFoodLicences, VenueFoodTaxMode, VenueSetupProgressView } from '@duncit/utils';

/** The whole venue record, read-only. The admin console never writes a venue —
 * approvals and edits live in the Onboarding portal — so this is one query with
 * no mutations beside it. */
export const VENUE_DETAIL = gql`
  query AdminVenueDetail($venue_doc_id: ID!) {
    venue(venue_doc_id: $venue_doc_id) {
      id
      venue_no
      owner_user_id
      step_completed
      setup_progress {
        percent
        ready
        sections {
          key
          required
          done
          total
          missing
        }
      }
      venue_name
      venue_type
      status
      is_active
      pod_count
      capacity
      capacity_items {
        label
        capacity
        kind
        kind_other
        photo_url
        ai_enabled
        table_id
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
        discount_pct
        razorpay_linked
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
      tags
      cover_image_url
      gallery
      videos
      country
      country_code
      state_code
      location_id
      address_line1
      address_line2
      city
      state
      locality
      postal_code
      lat
      lng
      owner_name
      owner_email
      owner_phone
      owner_dob
      owner_address
      gstin
      tax_profile {
        registration
        category
        room_tariff
        specified_premises_opted_in
      }
      pan
      bank_account {
        payout_method
        account_holder_name
        account_number
        ifsc_code
        upi_id
      }
      venue_share_pct
      venue_commission_pct
      venue_commission_override
      venue_gst_inclusive
      venue_commission_inclusive
      host_requests_limit_override
      offer_min_guests
      offer_response_hours
      settings {
        operating_hours {
          open
          close
        }
        weekly_off_days
        holidays
        rules {
          buffer_minutes
          min_notice_minutes
          max_advance_days
          max_bookings_per_slot
          allow_instant_booking
          allow_waitlist
          booking_approval_required
          allow_multiple_bookings
        }
        auto_extend {
          enabled
          template_id
          horizon_days
          until
        }
        cancellation {
          reschedule_only
          tiers {
            hours_before
            charge_type
            value
          }
          trigger_hours
          refund_tiers {
            hours_before
            refund_pct
          }
        }
        offers {
          min_guests
          response_hours
          min_business {
            model
            amount
          }
          min_spend
          free_booking
          auto_accept
        }
      }
      documents {
        type
        url
        uploaded_at
      }
      reviewer_notes
      submitted_at
      approved_at
      rejected_at
      created_at
      updated_at
    }
  }
`;

export type VenueStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';

/** One Super → Category → Sub the venue is filed under. The ids are null on a
 * record whose category was since deleted; the names it was approved under stay. */
export interface VenueCategoryRecord {
  super_category_id?: string | null;
  category_id?: string | null;
  sub_category_id?: string | null;
  super_category_name: string;
  category_name: string;
  sub_category_name: string;
}

export type VenueFoodDiet = 'VEG' | 'NON_VEG' | 'EGG' | 'VEGAN';

export type VenueFoodSpiceLevel = 'NONE' | 'MILD' | 'MEDIUM' | 'HOT' | 'EXTRA_HOT';

/** One dish on the venue's menu. `category` is the owner's own menu heading. */
export interface VenueFoodItem {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  images: string[];
  diet: VenueFoodDiet;
  spice_level: VenueFoodSpiceLevel;
  is_available: boolean;
  videos?: string[];
  original_price?: number | null;
  saving_display?: string | null;
  /** The barcode a Venue Smart register scans to add the dish. */
  barcode?: string | null;
}

/** Scan-and-order, as far as a console may see it — the linked Razorpay account
 * is the owner's, so only WHETHER one is linked is selected, never which. The
 * GST is what the venue's orders are priced with: its own while `tax_override`,
 * otherwise Finance's default (the server resolves it). */
export interface VenueFoodOrdering {
  enabled: boolean;
  discount_pct: number;
  razorpay_linked: boolean;
  tax_override: boolean;
  tax_mode: VenueFoodTaxMode;
  gst_pct: number;
}

export interface VenueCancellationTier {
  hours_before: number;
  charge_type: 'PERCENT' | 'AMOUNT';
  value: number;
}

export interface VenueRefundTier {
  hours_before: number;
  refund_pct: number;
}

export interface VenueSettings {
  operating_hours: { open: string; close: string };
  weekly_off_days: number[];
  holidays: string[];
  rules: {
    buffer_minutes: number;
    min_notice_minutes: number;
    max_advance_days: number;
    max_bookings_per_slot: number;
    allow_instant_booking: boolean;
    allow_waitlist: boolean;
    booking_approval_required: boolean;
    allow_multiple_bookings: boolean;
  };
  auto_extend: {
    enabled: boolean;
    template_id?: string | null;
    horizon_days: number;
    until: string;
  };
  cancellation: {
    reschedule_only: boolean;
    tiers: VenueCancellationTier[];
    trigger_hours: number;
    refund_tiers: VenueRefundTier[];
  };
  /** Booking offers as the venue saved them (0 = Duncit's default); absent on an older record. */
  offers?: VenueOfferSettings | null;
}

/** The fewest guests a host's offer may be for, the hours either side has to answer it, and the business the venue hopes for. */
export interface VenueOfferSettings {
  min_guests: number;
  response_hours: number;
  /** One amount per basis (the least a host may offer on it); absent on an older record. */
  min_business?: { model: string; amount: number }[] | null;
  /** The least one booking's offer must come to (0 = none); absent on an older record. */
  min_spend?: number | null;
  /** Open to free bookings for initiatives; absent on an older record (off). */
  free_booking?: boolean | null;
  /** Accepts at once a host offer that meets the minimums; absent on an older record (off). */
  auto_accept?: boolean | null;
}

export interface VenueDocument {
  type: string;
  url: string;
  uploaded_at: string;
}

export interface AdminVenueDetail {
  id: string;
  venue_no?: string | null;
  owner_user_id: string;
  step_completed: number;
  /** What is filled and what is missing; absent on a fixture or an answer from before it existed. */
  setup_progress?: VenueSetupProgressView | null;
  venue_name: string;
  venue_type: string;
  status: VenueStatus;
  is_active: boolean;
  pod_count: number;
  capacity: number;
  capacity_items: VenueSpaceSource[];
  offers_food: boolean;
  food_menu: VenueFoodItem[];
  food_ordering: VenueFoodOrdering;
  food_licences?: VenueFoodLicences | null;
  food_tables?: string[] | null;
  /** The primary category — always `venue_categories[0]`. Read the list instead
   * (`venueCategoryList` from `@duncit/utils`); this stays for a legacy record. */
  venue_category: VenueCategoryRecord;
  /** Every category the venue belongs to, primary first. */
  venue_categories: VenueCategoryRecord[];
  description: string;
  amenities: string[];
  facilities: string[];
  security: string[];
  tags: string[];
  cover_image_url: string;
  gallery: string[];
  videos?: string[];
  country: string;
  country_code: string;
  state_code: string;
  location_id?: string | null;
  address_line1: string;
  address_line2: string;
  city: string;
  state: string;
  locality: string;
  postal_code: string;
  lat?: number | null;
  lng?: number | null;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  owner_dob?: string | null;
  owner_address: string;
  gstin: string;
  tax_profile?: VenueTaxProfileRecord | null;
  pan: string;
  bank_account: {
    payout_method?: string | null;
    account_holder_name: string;
    account_number: string;
    ifsc_code: string;
    upi_id: string;
  };
  venue_share_pct: number;
  venue_commission_pct: number;
  /** The venue's own commission; null when it follows the default. */
  venue_commission_override?: number | null;
  /** The venue's own venue-offer pricing switches; null = follow Finance's default. */
  venue_gst_inclusive?: boolean | null;
  venue_commission_inclusive?: boolean | null;
  /** Admin override of the owner's monthly Pod Request cap; null = the owner's own. */
  host_requests_limit_override: number | null;
  /** The booking-offer terms in effect: the venue's own, or Duncit's default where it set 0. */
  offer_min_guests?: number;
  offer_response_hours?: number;
  settings: VenueSettings;
  documents: VenueDocument[];
  reviewer_notes: string;
  submitted_at?: string | null;
  approved_at?: string | null;
  rejected_at?: string | null;
  created_at: string;
  updated_at: string;
}
