/**
 * What a Pod Shop buyer is told about returns, delivery and the seller before
 * paying. mWeb and native word it from here, off the server's `pod_shop_terms`.
 */

export interface PodShopTermsView {
  returnable?: boolean | null;
  return_window_days?: number | null;
  ships?: boolean | null;
  delivery_fee?: number | null;
  free_delivery_above?: number | null;
  country_of_origin?: string | null;
  importer_details?: string | null;
  warranty_terms?: string | null;
  return_shipping?: string | null;
  seller?: {
    business_name?: string | null;
    address?: string | null;
    gstin?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
  } | null;
  grievance_officer?: {
    name?: string | null;
    designation?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
}

export interface PodShopTermsFormat {
  t: (key: string, options?: { vars: Record<string, string | number> }) => string;
  formatPrice: (amount: number) => string;
}

const KEY = 'mweb.podShopTerms';

export function podShopReturnText(terms: PodShopTermsView, { t }: PodShopTermsFormat): string {
  const days = terms.returnable ? Math.max(0, Math.floor(Number(terms.return_window_days) || 0)) : 0;
  if (days === 0) return t(`${KEY}.notReturnable`);
  return days === 1 ? t(`${KEY}.returnWithinOneDay`) : t(`${KEY}.returnWithinDays`, { vars: { days } });
}

/**
 * What is known about delivery before an address is quoted; '' for a courier
 * product with no fee or free-delivery offer on record.
 */
export function podShopDeliveryText(terms: PodShopTermsView, { t, formatPrice }: PodShopTermsFormat): string {
  if (!terms.ships) return t(`${KEY}.collect`);
  const fee = terms.delivery_fee;
  const from = terms.free_delivery_above;
  if (fee === 0 || from === 0) return t(`${KEY}.freeDelivery`);
  const parts = [
    fee == null ? '' : t(`${KEY}.deliveryFee`, { vars: { price: formatPrice(fee) } }),
    from == null ? '' : t(`${KEY}.freeFrom`, { vars: { price: formatPrice(from) } }),
  ];
  return parts.filter(Boolean).join(' · ');
}

/** The one line under a product in a pod's shop: returns, then delivery. */
export function podShopRowText(terms: PodShopTermsView, format: PodShopTermsFormat): string {
  const delivery = podShopDeliveryText(terms, format) || format.t(`${KEY}.atCheckout`);
  return `${podShopReturnText(terms, format)} · ${delivery}`;
}

const joined = (values: (string | null | undefined)[]) => values.map((value) => value?.trim()).filter(Boolean).join(', ');

export interface PodShopDisclosureRow {
  key: string;
  label: string;
  value: string;
}

/** Seller, origin, warranty, return shipping and Grievance Officer rows. Only what is on record; nothing is filled in. */
export function podShopDisclosureRows(
  terms: PodShopTermsView | null | undefined,
  { t }: Pick<PodShopTermsFormat, 't'>,
): PodShopDisclosureRow[] {
  if (!terms) return [];
  const { seller, grievance_officer: officer } = terms;
  const values: [string, string | null | undefined][] = [
    ['seller', seller?.business_name],
    ['address', seller?.address],
    ['gstin', seller?.gstin],
    ['customerCare', seller?.phone],
    ['email', seller?.email],
    ['website', seller?.website],
    ['countryOfOrigin', terms.country_of_origin],
    ['importer', terms.importer_details],
    ['warranty', terms.warranty_terms],
    ['returnShipping', terms.return_shipping],
    ['grievanceOfficer', officer ? joined([officer.name, officer.designation, officer.email, officer.phone, officer.address]) : ''],
  ];
  return values.flatMap(([key, value]) => {
    const text = value?.trim() ?? '';
    return text ? [{ key, label: t(`${KEY}.${key}`), value: text }] : [];
  });
}
