import { Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { ClubAdminProfileModel } from '@modules/clubs/clubAdminProfile/clubAdminProfile.model';
import type { BankCheckSource } from '@modules/access/verification/bankCheckAttempt.model';
import type { BankAccountInput } from '@modules/finance/finance/bankAccount';
import { brandBank } from './bankCheck.razorpay';

/** The partner records that hold a payout account. */
export type BankRecordSource = Exclude<BankCheckSource, 'USER'>;
export const BANK_RECORD_SOURCES: readonly BankRecordSource[] = ['HOST', 'VENUE', 'ECOMM_BRAND', 'CLUB_ADMIN'];

export interface BankRecord {
  ownerUserId: Types.ObjectId;
  label: string;
  bank: BankAccountInput;
}

const loaders: Record<BankRecordSource, (id: string) => Promise<BankRecord | null>> = {
  HOST: async (id) => {
    const doc = await HostModel.findById(id).select('user_id full_name bank_account').lean();
    return doc ? { ownerUserId: doc.user_id, label: doc.full_name ?? '', bank: doc.bank_account } : null;
  },
  VENUE: async (id) => {
    const doc = await VenueModel.findById(id).select('owner_user_id venue_name bank_account').lean();
    return doc?.owner_user_id ? { ownerUserId: doc.owner_user_id, label: doc.venue_name ?? '', bank: doc.bank_account } : null;
  },
  ECOMM_BRAND: async (id) => {
    const doc = await EcommBrandModel.findById(id)
      .select('owner_user_id brand_name account_holder_name account_number ifsc_code upi_id')
      .lean();
    return doc?.owner_user_id ? { ownerUserId: doc.owner_user_id, label: doc.brand_name ?? '', bank: brandBank(doc) } : null;
  },
  CLUB_ADMIN: async (id) => {
    const doc = await ClubAdminProfileModel.findById(id).select('user_id full_name bank_account').lean();
    return doc ? { ownerUserId: doc.user_id, label: doc.full_name ?? '', bank: doc.bank_account } : null;
  },
};

/** The record's saved payout account and owner, or null when there is no such record. */
export async function loadBankRecord(source: BankRecordSource, recordId: string): Promise<BankRecord | null> {
  if (!Types.ObjectId.isValid(recordId)) return null;
  return loaders[source](recordId);
}
