import { Types } from 'mongoose';
import { loadUserActors } from '@modules/access/user/user.loaders';
import { legalInfoService } from '@modules/content/legalInfo/legalInfo.service';
import { getFinanceSettings, refundProcessingDaysOf } from '@modules/finance/finance/finance.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { resolvePodPlace } from '@modules/pods/pod/pod.place';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { isPodHidden } from '@utils/hidden';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';

export interface BookingSupplier {
  brand_id: string;
  brand_name: string;
  legal_name: string;
  address: string;
  gstin: string;
}

export interface BookingTerms {
  host_names: string[];
  venue_name: string;
  venue_address: string;
  booked_through: string;
  booked_through_address: string;
  support_email: string;
  support_phone: string;
  refund_days: number;
  backout_deduction_pct: number;
  min_paid_guests: number;
  min_guests_checked_at: string | null;
  suppliers: BookingSupplier[];
}

export interface FoodSellerTerms {
  venue_name: string;
  venue_address: string;
  venue_gstin: string;
  venue_fssai: string;
  booked_through: string;
  booked_through_address: string;
  support_email: string;
  support_phone: string;
}

const POD_FIELDS =
  'pod_hosts_id venue_id pod_mode meeting_platform zone_name location_id min_paid_guests venue_agreement is_hidden hidden_by_club';

const joined = (parts: (string | null | undefined)[]) =>
  parts.map((part) => part?.trim()).filter(Boolean).join(', ');

const validIds = (ids: readonly unknown[]) => [...new Set(ids.map(String))].filter((id) => Types.ObjectId.isValid(id));

/** The brands behind these products. Duncit's own stock has no brand, so it adds nobody. */
async function suppliersOf(productIds: readonly unknown[]): Promise<BookingSupplier[]> {
  const ids = validIds(productIds);
  if (ids.length === 0) return [];
  const brandIds = await InventoryProductModel.distinct('brand_id', { _id: { $in: ids }, brand_id: { $ne: null } });
  if (brandIds.length === 0) return [];
  const brands = await EcommBrandModel.find({ _id: { $in: brandIds } })
    .select('brand_name registered_business_name gstin address_line1 city state postal_code country')
    .sort({ brand_name: 1 })
    .lean();
  return brands.map((brand) => ({
    brand_id: String(brand._id),
    brand_name: brand.brand_name,
    legal_name: brand.registered_business_name,
    // A GST registration makes the address public already; without one it may be somebody's home.
    address: brand.gstin
      ? joined([brand.address_line1, brand.city, brand.state, brand.postal_code, brand.country])
      : joined([brand.city, brand.state]),
    gstin: brand.gstin,
  }));
}

const NO_POD = { host_names: [], venue_name: '', venue_address: '', min_paid_guests: 0, min_guests_checked_at: null };

/** The hosts, the place and the minimum of one pod. */
async function podSide(podId?: string | null) {
  const pod = podId && Types.ObjectId.isValid(podId) ? await PodModel.findById(podId).select(POD_FIELDS).lean() : null;
  if (!pod || isPodHidden(pod)) return NO_POD;
  const hostIds = validIds(pod.pod_hosts_id ?? []);
  // Only a venue's address is published: a pod at a private place names none.
  const [actors, place] = await Promise.all([loadUserActors({}, hostIds), pod.venue_id ? resolvePodPlace(pod, {}) : null]);
  const minimum = pod.min_paid_guests ?? 0;
  const checkedAt = minimum > 0 ? pod.venue_agreement?.booking_cutoff_at : null;
  return {
    host_names: hostIds.flatMap((id) => actors.get(id)?.name ?? []),
    venue_name: place?.label ?? '',
    venue_address: place?.detail ?? '',
    min_paid_guests: minimum,
    min_guests_checked_at: checkedAt ? new Date(checkedAt).toISOString() : null,
  };
}

const NO_SELLER = { venue_name: '', venue_address: '', venue_gstin: '', venue_fssai: '' };

/** A venue that sells food to the public, with the details its own invoice prints. */
async function foodVenueSide(venueId: string) {
  if (!Types.ObjectId.isValid(venueId)) return NO_SELLER;
  const venue = await VenueModel.findOne({ _id: venueId, status: 'APPROVED', is_active: { $ne: false }, offers_food: true })
    .select('venue_name gstin food_licences address_line1 address_line2 locality city state postal_code')
    .lean();
  if (!venue) return NO_SELLER;
  const { address_line1, address_line2, locality, city, state, postal_code } = venue;
  return {
    venue_name: venue.venue_name ?? '',
    venue_address: joined([address_line1, address_line2, locality, city, state, postal_code]),
    // A seller shows its GST number before the sale; the invoice prints the same one.
    venue_gstin: venue.gstin ?? '',
    venue_fssai: venue.food_licences?.fssai_number ?? '',
  };
}

/** The company the sale is made through, as the Legal portal publishes it. */
async function companySide() {
  const [company, finance] = await Promise.all([legalInfoService.get(), getFinanceSettings()]);
  return {
    finance,
    facts: {
      booked_through: company.legal_name || finance.business_name,
      booked_through_address: company.registered_address,
      support_email: company.support_email,
      support_phone: company.support_phone,
    },
  };
}

export const bookingTermsService = {
  /** Who sells a food order: the venue, through the company. */
  async foodSeller(venueId: string): Promise<FoodSellerTerms> {
    const [venue, company] = await Promise.all([foodVenueSide(venueId), companySide()]);
    return { ...venue, ...company.facts };
  },

  /** What the guest is shown before paying, and what their payment then keeps a copy of. */
  async get(podId: string | null | undefined, productIds: readonly unknown[]): Promise<BookingTerms> {
    const [pod, suppliers, { facts, finance }] = await Promise.all([
      podSide(podId),
      suppliersOf(productIds),
      companySide(),
    ]);
    return {
      ...pod,
      ...facts,
      refund_days: refundProcessingDaysOf(finance),
      backout_deduction_pct: finance.default_backout_deduction_pct ?? 0,
      suppliers,
    };
  },
};
