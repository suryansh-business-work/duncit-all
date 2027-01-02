import {
  blankFoodLicences,
  blankFoodOrdering,
  EMPTY_CATEGORY,
  type AdminCategoryValue,
  type FoodDishValues,
  type FoodOrderingFormValues,
  type VenueFoodLicences,
} from '@duncit/utils';
import { blankVenueTaxValues, type VenueTaxRates, type VenueTaxValues } from '../venue-tax';
import type { FoodMenuLimits } from '../food-menu';

/** Location fields shared by the cascading pickers, geocoder finder and the
 * registration form values. */
export interface VenueLocationValues {
  location_id: string;
  country: string;
  country_code: string;
  state: string;
  state_code: string;
  city: string;
  locality: string;
  postal_code: string;
}

/** One named capacity the venue offers (e.g. "Banquet hall" → 120). Number
 * inputs surface as strings while typing, so capacity is a union. */
export interface CapacityRow {
  label: string;
  capacity: number | string;
}

export interface DocRow {
  type: string;
  url: string;
  /** SHA-256 of the uploaded file, set by the picker — lets the form catch the
   * same document being uploaded twice under different headings. Client-only:
   * never sent to the server (see register-venue.mappers.ts). */
  hash?: string;
}

export interface RegisterVenueValues extends VenueLocationValues, VenueTaxValues {
  venue_name: string;
  description: string;
  cover_image_url: string;
  gallery: string[];
  /** Venue videos: uploaded clips or YouTube links. */
  videos: string[];
  /** Every category the venue hosts pods in, primary first — one row of the
   * shared picker each (`RhfAdminCategoryRows`). Never empty: a venue with no
   * category yet holds one blank row. */
  venue_categories: AdminCategoryValue[];
  address_line1: string;
  address_line2: string;
  venue_type: string;
  capacity_items: CapacityRow[];
  offers_food: boolean;
  food_menu: FoodDishValues[];
  food_ordering: FoodOrderingFormValues;
  food_licences: VenueFoodLicences;
  /** The table labels as typed — one QR sticker each. */
  food_tables: string;
  /** A GST number the owner gives an approved venue from the Food section —
   * only while the venue has none (the server locks a saved one). */
  food_gstin: string;
  amenities: string[];
  facilities: string[];
  security: string[];
  documents: DocRow[];
  gstin: string;
  pan: string;
  /** GSTIN and PAN are optional: a switch per number says whether one is given. */
  has_gstin: boolean;
  has_pan: boolean;
  owner_name: string;
  owner_email: string;
  owner_phone: string;
  owner_dob: string;
  owner_address: string;
  payout_method: string;
  account_holder_name: string;
  account_number: string;
  ifsc_code: string;
  upi_id: string;
}

export type VenueSectionKey =
  | 'details'
  | 'type-capacity'
  | 'food'
  | 'amenities'
  | 'documents'
  | 'owner'
  | 'payout'
  | 'leaves'
  | 'review';

/** How the form is being used:
 * - register: new/draft/rejected — everything editable, submit for review.
 * - edit-approved: APPROVED venue — only description, images, capacity,
 *   owner contact and appended documents may change; the rest renders disabled.
 * - view: SUBMITTED — read-only while under review. */
export type RegisterVenueMode = 'register' | 'edit-approved' | 'view';

/** Served by the `venueRegistrationConfig` query — never hardcode these lists. */
export interface VenueRegistrationConfig extends FoodMenuLimits {
  venue_types: string[];
  doc_types: string[];
  /** The doc_types entries uploaded beside the GSTIN / PAN toggles, never from the general list. */
  gstin_doc_type: string;
  pan_doc_type: string;
  capacity_item_limit: number;
  /** The most categories one venue may belong to. Absent until the config has answered. */
  category_limit?: number;
  amenities: string[];
  facilities: string[];
  security: string[];
  /** Entries a venue may add of its own to each of those three lists. Absent until the config has answered. */
  own_option_limit?: number | null;
  /** Characters in one such entry. Absent until the config has answered. */
  own_option_max_length?: number | null;
  food_diets: string[];
  food_spice_levels: string[];
  /** Videos the venue page may carry. Absent until the config has answered. */
  venue_video_limit?: number;
  /** Finance's rates a GST declaration is billed by. Absent until the config has answered. */
  tax_rates?: VenueTaxRates | null;
}

/** The optional tax-id switches. */
export type TaxToggle = 'has_gstin' | 'has_pan';

/** The document type each tax-id switch asks for while it is on ('' = none). */
export type TaxDocTypes = Readonly<Record<TaxToggle, string>>;

export const taxDocTypesOf = (config: VenueRegistrationConfig): TaxDocTypes => ({
  has_gstin: config.gstin_doc_type,
  has_pan: config.pan_doc_type,
});

/** No client-side cap: stands in until the config has answered, so the server's
 * own limit decides rather than a number guessed here (same as NO_FOOD_LIMITS). */
export const NO_CATEGORY_LIMIT = Number.MAX_SAFE_INTEGER;

export const categoryLimitOf = (config: Pick<VenueRegistrationConfig, 'category_limit'>): number =>
  config.category_limit ?? NO_CATEGORY_LIMIT;

export const blankRegisterVenueValues: RegisterVenueValues = {
  venue_name: '',
  description: '',
  cover_image_url: '',
  gallery: [],
  videos: [],
  venue_categories: [{ ...EMPTY_CATEGORY }],
  address_line1: '',
  address_line2: '',
  location_id: '',
  country: 'India',
  country_code: 'IN',
  state: '',
  state_code: '',
  city: '',
  locality: '',
  postal_code: '',
  venue_type: '',
  capacity_items: [],
  offers_food: false,
  food_menu: [],
  food_ordering: blankFoodOrdering,
  food_licences: blankFoodLicences,
  food_tables: '',
  food_gstin: '',
  amenities: [],
  facilities: [],
  security: [],
  documents: [],
  gstin: '',
  pan: '',
  has_gstin: false,
  has_pan: false,
  ...blankVenueTaxValues,
  owner_name: '',
  owner_email: '',
  owner_phone: '',
  owner_dob: '',
  owner_address: '',
  payout_method: '',
  account_holder_name: '',
  account_number: '',
  ifsc_code: '',
  upi_id: '',
};
