import { gql } from '@apollo/client';
import type { VenueSpaceLimits, VenueTaxRates } from '@duncit/forms/schemas';
import type { VenueFoodDiet, VenueFoodSpiceLevel } from '../detail/queries';

/**
 * Everything the venue editor reads and writes.
 *
 * The record is read through the SAME `venue(venue_doc_id:)` query the detail
 * page uses (`../detail/queries`), so the editor can never open a field the
 * detail page cannot show. Only the extra pieces the editor needs live here:
 * the owner picker, the option catalogues, and the four writes.
 */

/** The option catalogues — never hardcoded in a client (rule 2). */
export const VENUE_REGISTRATION_CONFIG = gql`
  query VenueEditorRegistrationConfig {
    venueRegistrationConfig {
      venue_types
      doc_types
      capacity_item_limit
      space_kinds
      space_kind_other_max_length
      space_label_max_length
      space_capacity_max
      table_label_max_length
      table_seats_max
      category_limit
      amenities
      facilities
      security
      food_diets
      food_spice_levels
      food_menu_limit
      food_image_limit
      food_price_max
      food_discount_max_pct
      food_video_limit
      food_table_limit
      venue_video_limit
      tax_rates {
        standard_food_gst_pct
        specified_premises_gst_pct
        tariff_threshold
      }
    }
  }
`;

export const ADMIN_CREATE_VENUE = gql`
  mutation VenueEditorCreate(
    $owner_user_id: ID!
    $step1: VenueStep1Input!
    $step2: VenueStep2Input!
    $step3: VenueStep3Input!
    $submit: Boolean
  ) {
    adminCreateVenue(
      owner_user_id: $owner_user_id
      step1: $step1
      step2: $step2
      step3: $step3
      submit: $submit
    ) {
      id
      status
    }
  }
`;

export const ADMIN_UPDATE_VENUE = gql`
  mutation VenueEditorUpdate(
    $venue_doc_id: ID!
    $step1: VenueStep1Input!
    $step2: VenueStep2Input!
    $step3: VenueStep3Input!
    $status: VenueStatus
  ) {
    adminUpdateVenue(
      venue_doc_id: $venue_doc_id
      step1: $step1
      step2: $step2
      step3: $step3
      status: $status
    ) {
      id
      status
    }
  }
`;

/** Hours, weekly-off, holidays, booking rules, auto-extend, cancellation. */
export const UPDATE_VENUE_SETTINGS = gql`
  mutation VenueEditorSettings($venue_doc_id: ID!, $input: VenueSettingsInput!) {
    updateVenueSettings(venue_doc_id: $venue_doc_id, input: $input) {
      id
    }
  }
`;

export const SET_VENUE_DEDUCTIONS = gql`
  mutation VenueEditorDeductions(
    $venue_doc_id: ID!
    $venue_share_pct: Float!
    $venue_commission_pct: Float
    $exact: Boolean
  ) {
    setVenueDeductions(
      venue_doc_id: $venue_doc_id
      venue_share_pct: $venue_share_pct
      venue_commission_pct: $venue_commission_pct
      exact: $exact
    ) {
      id
    }
  }
`;

/** Admin-only monthly host Pod Request limit of the venue; null = the default of 10. */
export const SET_VENUE_HOST_REQUEST_LIMIT = gql`
  mutation VenueEditorHostRequestLimit($venue_doc_id: ID!, $limit: Int) {
    setVenueHostRequestLimit(venue_doc_id: $venue_doc_id, limit: $limit) {
      id
      host_requests_limit_override
    }
  }
`;

/**
 * The venue's own venue-offer pricing switches (venue governance + Finance on
 * the server). Each switch sent is written — null = follow Finance's default —
 * and one left out is left alone.
 */
export const SET_VENUE_PRICING_INCLUSION = gql`
  mutation SetVenuePricingInclusion($venue_doc_id: ID!, $input: VenuePricingInclusionInput!) {
    setVenuePricingInclusion(venue_doc_id: $venue_doc_id, input: $input) {
      id
      venue_gst_inclusive
      venue_commission_inclusive
    }
  }
`;

export const SET_VENUE_ACTIVE = gql`
  mutation VenueEditorActive($venue_doc_id: ID!, $active: Boolean!) {
    setVenueActive(venue_doc_id: $venue_doc_id, active: $active) {
      id
      is_active
    }
  }
`;

export interface VenueRegistrationConfig extends VenueSpaceLimits {
  venue_types: string[];
  doc_types: string[];
  /** The most categories one venue may belong to. */
  category_limit: number;
  amenities: string[];
  facilities: string[];
  security: string[];
  food_diets: VenueFoodDiet[];
  food_spice_levels: VenueFoodSpiceLevel[];
  food_menu_limit: number;
  food_image_limit: number;
  food_price_max: number;
  /** The most a venue may take off a QR order. */
  food_discount_max_pct: number;
  food_video_limit: number;
  food_table_limit: number;
  /** The most videos the venue page may carry. */
  venue_video_limit: number;
  /** Finance's rates a GST declaration is billed by. Absent until the config has answered. */
  tax_rates?: VenueTaxRates | null;
}

