import { gql } from '@apollo/client';
import type { GstRegistration, GstRegistrationInput } from '@duncit/gql-types';

export const DEDUCTION_SETTINGS = gql`
  query DeductionSettings {
    financeSettings {
      platform_fee_pct
      default_host_commission_pct
      default_own_venue_commission_pct
      default_venue_commission_pct
      default_product_commission_pct
      default_club_admin_pct
      default_backout_deduction_pct
      venue_gst_inclusive
      venue_commission_inclusive
      updated_at
    }
  }
`;

export const UPDATE_DEDUCTIONS = gql`
  mutation UpdateDeductions($input: UpdateFinanceSettingsInput!) {
    updateFinanceSettings(input: $input) {
      platform_fee_pct
      default_host_commission_pct
      default_own_venue_commission_pct
      default_venue_commission_pct
      default_product_commission_pct
      default_club_admin_pct
      default_backout_deduction_pct
      venue_gst_inclusive
      venue_commission_inclusive
      updated_at
    }
  }
`;

/** Finance › Default Deductions › GST: Duncit's own GST registration. */
export const GST_REGISTRATION = gql`
  query GstRegistration {
    gstRegistration {
      registered
      gstin
      gst_pct
      effective_gst_pct
      collecting_without_gstin
      updated_at
    }
  }
`;

export const UPDATE_GST_REGISTRATION = gql`
  mutation UpdateGstRegistration($input: GstRegistrationInput!) {
    updateGstRegistration(input: $input) {
      registered
      gstin
      gst_pct
      effective_gst_pct
      collecting_without_gstin
      updated_at
    }
  }
`;

export type GstRegistrationRow = Omit<GstRegistration, '__typename'>;
export type GstRegistrationData = { gstRegistration: GstRegistrationRow };
export type UpdateGstRegistrationData = { updateGstRegistration: GstRegistrationRow };
export type UpdateGstRegistrationVars = { input: GstRegistrationInput };
