import { EMPTY_CATEGORY, type AdminCategoryValue } from '@duncit/category';
import type { ClubAdminStatus } from '../queries';
import { blankBankValues, type VenueBankValues } from '../../venues/editor/types';

/**
 * A Club Admin record, as one form.
 *
 * `club_ids` is not a field of the record: the clubs somebody runs have always
 * lived on `Club.admin_user_ids`, and a second copy here would be a second thing
 * to keep right. The form holds the set it is about to assign, and the save
 * writes it through `assignClubAdminClubs`.
 */
export interface ClubAdminFormValues {
  /** Empty while appointing; the record's doc id while editing. */
  id: string;
  /** The account this record belongs to. */
  user_id: string;

  full_name: string;
  email: string;
  phone: string;
  category: AdminCategoryValue;

  status: ClubAdminStatus;
  is_active: boolean;
  /** 0 inherits the platform default at settlement. */
  /** '' follows the platform default; '0' is a real 0%. */
  commission_pct: string;

  /** The clubs this admin runs, as club ids. */
  club_ids: string[];

  aadhar_number: string;
  pan_number: string;
  aadhar_image_url: string;
  pan_image_url: string;
  passport_photo_url: string;
  bank_account: VenueBankValues;
}

export const blankClubAdminValues: ClubAdminFormValues = {
  id: '',
  user_id: '',
  full_name: '',
  email: '',
  phone: '',
  category: EMPTY_CATEGORY,
  status: 'DRAFT',
  is_active: true,
  commission_pct: '',
  club_ids: [],
  aadhar_number: '',
  pan_number: '',
  aadhar_image_url: '',
  pan_image_url: '',
  passport_photo_url: '',
  bank_account: blankBankValues,
};
