import type { Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { ClubAdminProfileModel } from '@modules/clubs/clubAdminProfile/clubAdminProfile.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import type { EngagementPartnerKind } from './partnerEngagement.model';

/**
 * Who counts as an onboarded partner: an APPROVED Host, Venue, Club Admin or
 * Partner Brand record (partners-app ecomm-brand, never the ecomm.duncit.com
 * store). A partner switched off keeps its row, marked `is_active: false`, so
 * the desk can still win them back.
 */
export interface PartnerBase {
  kind: EngagementPartnerKind;
  ref_id: Types.ObjectId;
  ref_no: string;
  user_id: Types.ObjectId | null;
  name: string;
  phone: string;
  email: string;
  city: string;
  is_active: boolean;
  onboarded_at: Date | null;
}

const APPROVED = { status: 'APPROVED' };

interface RawPartner {
  _id: Types.ObjectId;
  approved_at?: Date | null;
  created_at?: Date | null;
  is_active?: boolean;
  [field: string]: unknown;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const idOf = (value: unknown): Types.ObjectId | null => (value ? (value as Types.ObjectId) : null);

interface KindSource {
  kind: EngagementPartnerKind;
  read: () => Promise<RawPartner[]>;
  map: (raw: RawPartner) => Omit<PartnerBase, 'kind' | 'ref_id' | 'is_active' | 'onboarded_at'>;
}

const SOURCES: KindSource[] = [
  {
    kind: 'HOST',
    read: () =>
      HostModel.find(APPROVED)
        .select('user_id host_no full_name phone email is_active approved_at created_at')
        .lean<RawPartner[]>(),
    map: (r) => ({ ref_no: text(r.host_no), user_id: idOf(r.user_id), name: text(r.full_name), phone: text(r.phone), email: text(r.email), city: '' }),
  },
  {
    kind: 'VENUE',
    read: () =>
      VenueModel.find(APPROVED)
        .select('owner_user_id venue_no venue_name owner_phone owner_email city is_active approved_at created_at')
        .lean<RawPartner[]>(),
    map: (r) => ({
      ref_no: text(r.venue_no),
      user_id: idOf(r.owner_user_id),
      name: text(r.venue_name),
      phone: text(r.owner_phone),
      email: text(r.owner_email),
      city: text(r.city),
    }),
  },
  {
    kind: 'CLUB_ADMIN',
    read: () =>
      ClubAdminProfileModel.find(APPROVED)
        .select('user_id club_admin_no full_name phone email is_active approved_at created_at')
        .lean<RawPartner[]>(),
    map: (r) => ({ ref_no: text(r.club_admin_no), user_id: idOf(r.user_id), name: text(r.full_name), phone: text(r.phone), email: text(r.email), city: '' }),
  },
  {
    kind: 'BRAND',
    read: () =>
      EcommBrandModel.find(APPROVED)
        .select('owner_user_id brand_no brand_name contact_phone contact_email city is_active approved_at created_at')
        .lean<RawPartner[]>(),
    map: (r) => ({
      ref_no: text(r.brand_no),
      user_id: idOf(r.owner_user_id),
      name: text(r.brand_name),
      phone: text(r.contact_phone),
      email: text(r.contact_email),
      city: text(r.city),
    }),
  },
];

/** Every onboarded partner, all four kinds, read in parallel. */
export async function readPartners(): Promise<PartnerBase[]> {
  const lists = await Promise.all(
    SOURCES.map(async (source) =>
      (await source.read()).map<PartnerBase>((raw) => ({
        kind: source.kind,
        ref_id: raw._id,
        ...source.map(raw),
        is_active: raw.is_active !== false,
        onboarded_at: raw.approved_at ?? raw.created_at ?? null,
      }))
    )
  );
  return lists.flat();
}
