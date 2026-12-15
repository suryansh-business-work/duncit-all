import type { ClubAdminDetail } from '../queries';
import { blankClubAdminValues, type ClubAdminFormValues } from './types';
import { commissionText, commissionValue } from '@duncit/utils';

/** The stored record as form values. */
export function clubAdminToValues(admin: ClubAdminDetail): ClubAdminFormValues {
  return {
    id: admin.id,
    user_id: admin.user_id,
    // full_name, email, phone and assigned_clubs are non-null in the schema.
    full_name: admin.full_name,
    email: admin.email,
    phone: admin.phone,
    category: {
      super_id: admin.super_category_id ?? '',
      super_name: admin.super_category ?? '',
      category_id: admin.category_id ?? '',
      category_name: admin.category ?? '',
      sub_id: admin.sub_category_id ?? '',
      sub_name: admin.sub_category ?? '',
    },
    status: admin.status,
    is_active: admin.is_active,
    commission_pct: commissionText(admin.commission_pct),
    club_ids: admin.assigned_clubs.map((club) => club.id),
    aadhar_number: admin.aadhar_number,
    pan_number: admin.pan_number,
    aadhar_image_url: admin.aadhar_image_url,
    pan_image_url: admin.pan_image_url,
    passport_photo_url: admin.passport_photo_url,
    bank_account: {
      payout_method: admin.bank_account.payout_method ?? '',
      account_holder_name: admin.bank_account.account_holder_name,
      account_number: admin.bank_account.account_number,
      ifsc_code: admin.bank_account.ifsc_code,
      upi_id: admin.bank_account.upi_id,
    },
  };
}

/**
 * The details mutation's input.
 *
 * `commission_pct` is only included for a governor: the input carries it, so a
 * console-role editor sending their own (unchanged) copy would still be writing a
 * money field through a mutation that does not gate it. Omitting it leaves the
 * stored value exactly as it was.
 */
export const valuesToClubAdminInput = (values: ClubAdminFormValues, canGovern: boolean) => ({
  full_name: values.full_name,
  email: values.email,
  phone: values.phone,
  super_category_id: values.category.super_id || null,
  category_id: values.category.category_id || null,
  sub_category_id: values.category.sub_id || null,
  aadhar_number: values.aadhar_number,
  pan_number: values.pan_number,
  aadhar_image_url: values.aadhar_image_url,
  pan_image_url: values.pan_image_url,
  passport_photo_url: values.passport_photo_url,
  bank_account: {
    ...values.bank_account,
    payout_method: values.bank_account.payout_method || undefined,
  },
  ...(canGovern ? { commission_pct: commissionValue(values.commission_pct) } : {}),
});
