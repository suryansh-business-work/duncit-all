/**
 * A venue's Fees & Minimum Spend as a host weighs it before picking the venue
 * for a pod — the Venues list cards and Venue Details on mWeb and the app.
 *
 * Only an active host sees it (the rule Create Pod itself enforces,
 * `activeHostStatus`); anyone else gets an empty list, so a member browsing
 * venues sees the page they always had. Only APPROVED, active venues answer —
 * the ones Create Pod can offer.
 *
 * `suits_host` says whether the venue hosts any category the host is granted:
 * only then may they pick it for a pod (Create Pod refuses the rest — the club
 * category check in `pod.venue`).
 *
 * Never put the query that serves this on the shared response cache: what it
 * returns depends on who is asking.
 */
import { Types } from 'mongoose';
import { activeHostStatus } from '@modules/pods/pod/pod.validation';
import { HostModel } from '@modules/venues/host/host.model';
import { pricingOf } from '@modules/venues/venuePricing/venuePricing.service';
import { VenueModel } from './venue.model';
import { VENUE_CATEGORY_PATHS, venueSuitsCategories, type VenueCategoryRef } from './venue.categories';
import { effectiveOfferSettings, toOfferSettingsPub, type IVenueMinBusiness, type VenueOfferDefaults } from './venue.offerSettings';

/** More than any one screen lists (the Venues page shows at most 200, the app pages it). */
export const VENUE_HOST_TERMS_MAX_IDS = 200;

export interface VenueHostTerms {
  venue_id: string;
  min_guests: number;
  min_business: IVenueMinBusiness[];
  min_spend: number;
  cleaning_fee: number;
  pet_fee: number;
  deposit: number;
  gst_enabled: boolean;
  /** The venue hosts a category the host is granted — they may pick it for a pod. */
  suits_host: boolean;
}

const cleanIds = (ids: readonly unknown[] | null | undefined): Types.ObjectId[] => {
  const unique = [...new Set((ids ?? []).map(String))].filter((id) => Types.ObjectId.isValid(id));
  return unique.slice(0, VENUE_HOST_TERMS_MAX_IDS).map((id) => new Types.ObjectId(id));
};

/**
 * The terms of each venue asked for that a host may book, in the order asked.
 * `defaults` is the platform's offer defaults (min guests when a venue set none).
 */
export async function venueHostTermsFor(
  userId: string,
  venueIds: readonly unknown[] | null | undefined,
  defaults: () => Promise<VenueOfferDefaults>
): Promise<VenueHostTerms[]> {
  const ids = cleanIds(venueIds);
  if (ids.length === 0 || (await activeHostStatus(userId)) !== 'ACTIVE') return [];
  const [docs, platform, host] = await Promise.all([
    VenueModel.find({ _id: { $in: ids }, status: 'APPROVED', is_active: { $ne: false } })
      .select(['settings.offers', 'pricing', ...VENUE_CATEGORY_PATHS].join(' '))
      .lean(),
    defaults(),
    HostModel.findOne({ user_id: new Types.ObjectId(userId) })
      .select('host_categories')
      .lean<{ host_categories?: VenueCategoryRef[] }>(),
  ]);
  const grants = host?.host_categories ?? [];
  const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
  return ids.flatMap((id) => {
    const doc = byId.get(String(id));
    if (!doc) return [];
    const offers = doc.settings?.offers;
    const pub = toOfferSettingsPub(offers);
    const pricing = pricingOf(doc);
    return [
      {
        venue_id: String(id),
        min_guests: effectiveOfferSettings(offers, platform).min_guests,
        min_business: pub.min_business,
        min_spend: pub.min_spend,
        cleaning_fee: pricing.cleaning_fee,
        pet_fee: pricing.pet_fee,
        deposit: pricing.deposit,
        gst_enabled: pricing.gst_enabled,
        suits_host: venueSuitsCategories(doc, grants),
      },
    ];
  });
}
