import type { VenuePricingInclusionDefaults } from '@duncit/utils';
import type { HostDetail } from '../queries';
import { podRequestOverrideText } from '../../shared/podRequestLimit';
import { pricingInclusionValues } from '../../shared/pricingInclusion';
import { blankHostValues, type HostFormValues } from './types';
import { commissionText, commissionValue } from '@duncit/utils';

/**
 * The two directions between the stored host record and the form.
 *
 * As with the venue mapper, a `??` here is reserved for a field the query can
 * actually answer null for — `dob`, `bank_account.payout_method`,
 * `host_commission_pct`, and the three category ids. Everything else the query
 * selects is non-null, so a fallback on it would be a branch nothing reaches.
 */
/**
 * `inherited` is Finance's venue-offer pricing defaults — what a switch the
 * host left to follow shows (null until they answer; see `pricingInclusionValues`).
 */
export function hostToValues(
  host: HostDetail,
  inherited: VenuePricingInclusionDefaults | null = null,
): HostFormValues {
  return {
    id: host.id,
    user_id: host.user_id,
    full_name: host.full_name,
    email: host.email,
    phone: host.phone,
    dob: host.dob ?? '',
    aadhar_number: host.aadhar_number,
    pan_number: host.pan_number,
    passport_photo_url: host.passport_photo_url,
    police_verification_url: host.police_verification_url,
    full_address: host.full_address,
    bank_account: {
      payout_method: host.bank_account.payout_method ?? '',
      account_holder_name: host.bank_account.account_holder_name,
      account_number: host.bank_account.account_number,
      ifsc_code: host.bank_account.ifsc_code,
      upi_id: host.bank_account.upi_id,
    },
    tags: host.tags,
    categories: host.host_categories.map((category) => ({
      super_id: category.super_category_id ?? '',
      super_name: category.super_category_name,
      category_id: category.category_id ?? '',
      category_name: category.category_name,
      sub_id: category.sub_category_id ?? '',
      sub_name: category.sub_category_name,
    })),
    status: host.status,
    is_active: host.is_active,
    // Null and 0 both mean "inherit the platform default", and the form shows
    // that as 0 — so an unset commission reads the same as one set to inherit.
    host_commission_pct: commissionText(host.host_commission_override),
    own_venue_commission_pct: commissionText(host.own_venue_commission_override),
    venue_requests_limit_override: podRequestOverrideText(host.venue_requests_limit_override),
    // The same text-box convention: empty means "not set", never 0.
    pod_min_advance_days_override: podRequestOverrideText(host.pod_min_advance_days_override),
    pricing_inclusion: pricingInclusionValues(host, inherited, 'HOST'),
  };
}

/**
 * The `setHostDeductions` variables for the commissions that moved — the rate on
 * a Duncit approved venue and the one on the host's own venue — or null when
 * neither did. An unsent rate stays as stored.
 */
export function hostRateChanges(values: HostFormValues, host: HostDetail | null) {
  const commission = commissionValue(values.host_commission_pct);
  const ownVenue = commissionValue(values.own_venue_commission_pct);
  const changes = {
    ...(commission === (host?.host_commission_override ?? null) ? {} : { host_commission_pct: commission, exact: true }),
    ...(ownVenue === (host?.own_venue_commission_override ?? null) ? {} : { own_venue_commission_pct: ownVenue }),
  };
  return Object.keys(changes).length > 0 ? { user_id: values.user_id, ...changes } : null;
}

/** Step 1 — who they are. */
export const valuesToHostStep1 = (values: HostFormValues) => ({
  full_name: values.full_name,
  email: values.email,
  phone: values.phone,
  dob: values.dob || undefined,
});

/** Step 2 — their identity documents. */
export const valuesToHostStep2 = (values: HostFormValues) => ({
  aadhar_number: values.aadhar_number,
  pan_number: values.pan_number,
  passport_photo_url: values.passport_photo_url,
});

/** Step 3 — verification, address, payout and tags. */
export const valuesToHostStep3 = (values: HostFormValues) => ({
  police_verification_url: values.police_verification_url,
  full_address: values.full_address,
  // `BankPayoutMethod` is an enum: an unchosen method is omitted, never sent as
  // the select's empty "None" value, which the server rejects outright.
  bank_account: {
    ...values.bank_account,
    payout_method: values.bank_account.payout_method || undefined,
  },
  tags: values.tags,
});

/**
 * The operating categories, as the server's triple.
 *
 * Rows with an incomplete triple are dropped rather than sent: the server
 * rejects a partial one outright, which would fail the whole save over a row
 * somebody started and abandoned — or over one the server itself stored that
 * way, which is why the form schema allows them through.
 */
export const valuesToHostCategories = (values: HostFormValues) =>
  values.categories
    .filter((category) => category.super_id && category.category_id && category.sub_id)
    .map((category) => ({
      super_category_id: category.super_id,
      category_id: category.category_id,
      sub_category_id: category.sub_id,
    }));
