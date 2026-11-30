/**
 * Loyalty commission offers as a host or a venue owner reads them — ONE
 * builder for mWeb and the native app, so the banner on Create a Pod, the Host
 * and Venue Studio and the note on the earnings panel say the same words.
 *
 * Every figure (the discount, the pods left, what the host gains) is the
 * server's; this module only puts it into words.
 */

/** A Duncit charge an offer reduces, in the order the waterfall takes them. */
export const COMMISSION_OFFER_CHARGES = ['PLATFORM_FEE', 'HOST_COMMISSION', 'VENUE_COMMISSION', 'CLUB_ADMIN'] as const;
export type CommissionOfferCharge = (typeof COMMISSION_OFFER_CHARGES)[number];

export type CommissionOfferKind = 'HOST' | 'VENUE';

/** One row of `myCommissionOffers`. */
export interface MyCommissionOffer {
  id: string;
  kind: CommissionOfferKind;
  venue_id?: string | null;
  venue_name: string;
  name: string;
  description: string;
  discount_pct: number;
  components: readonly string[];
  pods_limit: number;
  pods_left: number;
  starts_at: string;
  ends_at: string;
  /** RUNNING now, or SCHEDULED to start. */
  state: string;
}

type CommissionOfferTranslate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** An offer as the banner prints it. */
export interface CommissionOfferCopy {
  id: string;
  title: string;
  /** What Duncit does not charge, and on how many pods. */
  benefit: string;
  /** How many of those pods are left. */
  remaining: string;
  /** When it ends, or when it starts. */
  when: string;
  description: string;
}

const CHARGE_KEYS: Record<CommissionOfferCharge, string> = {
  PLATFORM_FEE: 'mweb.commissionOffer.chargePlatformFee',
  HOST_COMMISSION: 'mweb.commissionOffer.chargeHostCommission',
  VENUE_COMMISSION: 'mweb.commissionOffer.chargeVenueCommission',
  CLUB_ADMIN: 'mweb.commissionOffer.chargeClubAdmin',
};

/** "platform fee, host commission and club admin cut". */
function chargeList(components: readonly string[], t: CommissionOfferTranslate): string {
  const names = COMMISSION_OFFER_CHARGES.filter((charge) => components.includes(charge)).map((charge) => t(CHARGE_KEYS[charge]));
  if (names.length < 2) return names.join('');
  return t('mweb.commissionOffer.listAnd', { vars: { list: names.slice(0, -1).join(', '), last: names.slice(-1).join('') } });
}

/** Where the pods it covers are: the host's own next ones, or those at the venue. */
function podsText(offer: MyCommissionOffer, t: CommissionOfferTranslate): string {
  const vars = { count: offer.pods_left, venue: offer.venue_name };
  if (offer.kind === 'HOST') {
    return offer.pods_left === 1 ? t('mweb.commissionOffer.nextPod') : t('mweb.commissionOffer.nextPods', { vars });
  }
  return offer.pods_left === 1 ? t('mweb.commissionOffer.nextVenuePod', { vars }) : t('mweb.commissionOffer.nextVenuePods', { vars });
}

/** One offer in words. `formatDate` is the surface's admin-configured date format. */
export function describeCommissionOffer(
  offer: MyCommissionOffer,
  t: CommissionOfferTranslate,
  formatDate: (iso: string) => string
): CommissionOfferCopy {
  const vars = { charges: chargeList(offer.components, t), pods: podsText(offer, t), pct: offer.discount_pct };
  return {
    id: offer.id,
    title: offer.name,
    benefit: offer.discount_pct >= 100 ? t('mweb.commissionOffer.free', { vars }) : t('mweb.commissionOffer.off', { vars }),
    remaining: t('mweb.commissionOffer.left', { vars: { left: offer.pods_left, limit: offer.pods_limit } }),
    when:
      offer.state === 'SCHEDULED'
        ? t('mweb.commissionOffer.starts', { vars: { date: formatDate(offer.starts_at) } })
        : t('mweb.commissionOffer.ends', { vars: { date: formatDate(offer.ends_at) } }),
    description: offer.description,
  };
}

/** The offers one screen shows: a host's own, or one venue's. */
export function commissionOffersFor(
  offers: readonly MyCommissionOffer[] | null | undefined,
  kind: CommissionOfferKind,
  venueId?: string | null
): MyCommissionOffer[] {
  return (offers ?? []).filter((offer) => offer.kind === kind && (kind === 'HOST' || offer.venue_id === venueId));
}

/** The projection fields the earnings panel's note reads. */
export interface CommissionOfferProjection {
  commission_offers?: readonly { name: string }[] | null;
  commission_saving?: number | null;
}

/** "Offer applied: Diwali — it adds ₹500 to your earnings", or null when no offer is on this pod. */
export function appliedCommissionOfferNote(
  projection: CommissionOfferProjection,
  t: CommissionOfferTranslate,
  money: (value: number) => string
): string | null {
  const names = (projection.commission_offers ?? []).map((offer) => offer.name).join(', ');
  if (!names) return null;
  const saving = projection.commission_saving ?? 0;
  return saving > 0
    ? t('mweb.commissionOffer.appliedSaving', { vars: { name: names, amount: money(saving) } })
    : t('mweb.commissionOffer.applied', { vars: { name: names } });
}
