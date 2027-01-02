/**
 * Finance › GST & tax: one GST rate per kind of payment, each with its own
 * switch. A switch that is off changes nothing — that payment keeps the rule it
 * had before this setup existed — so no bill moves until an admin turns one on.
 *
 * The rates below are only what a new settings record is filled with; Finance
 * edits every one of them. A CA must confirm them: GST rates change.
 * Sources: Notification 11/2017-Central Tax (Rate) (services, as amended by
 * 15/2025 and 6/2026) and Notification 9/2025-Central Tax (Rate) (goods).
 *
 * This file imports nothing, so the settings model can build its schema from it.
 */
/** TAN: 4 letters, 5 digits, 1 letter. @duncit/regex TAN, restated because server/src imports no @duncit/*. */
export const TAN_PATTERN = /^[A-Z]{4}\d{5}[A-Z]$/;

export const GST_TYPE_KEYS = [
  'pod_booking',
  'venue_rent',
  'restaurant_order',
  'shop_product',
  'platform_commission',
  'delivery_fee',
] as const;
export type GstTypeKey = (typeof GST_TYPE_KEYS)[number];

export const GST_TYPE_DEFAULT_RATES: Readonly<Record<GstTypeKey, number>> = {
  pod_booking: 18,
  venue_rent: 18,
  restaurant_order: 5,
  shop_product: 18,
  platform_commission: 18,
  delivery_fee: 18,
};

/**
 * Types whose rate reaches a bill. Commission's rate is the one its tax invoice
 * to a seller states (finance/commissionInvoice.service): the GST is inside the
 * commission already taken, so no payout changes.
 */
export const GST_APPLIED_TYPES: ReadonlySet<GstTypeKey> = new Set(GST_TYPE_KEYS);

/** A rate for one category: `code` is its SAC (events) or HSN (shop goods). */
export interface IGstCategoryRate {
  /** The event category's id; empty on a shop row, which is matched by HSN. */
  category_id: string;
  label: string;
  code: string;
  rate: number;
}

export interface IGstTypeRate {
  enabled: boolean;
  rate: number;
}

/**
 * Restaurant service inside "specified premises" (a hotel whose room rate passed
 * the threshold in the previous financial year, or that opted in) is billed at
 * its own rate, with input tax credit. Notification 11/2017-CT(Rate) Sl. 7 as
 * amended by 05/2025. Only a venue that declares itself a hotel is priced by it.
 */
export interface IGstSpecifiedPremises {
  /** Rupees per room per day; a value above it makes the premises specified. */
  tariff_threshold: number;
  restaurant_rate: number;
}

export const GST_DEFAULT_SPECIFIED_PREMISES: Readonly<IGstSpecifiedPremises> = {
  tariff_threshold: 7500,
  restaurant_rate: 18,
};

export interface IGstSetup {
  /** Absent on a record saved before it existed: the defaults above. */
  specified_premises?: IGstSpecifiedPremises;
  /** The SAC on Duncit's commission invoices; none is issued while it is empty. */
  commission_sac?: string;
  /** Charge the commission's GST on top of it, out of the seller's payout; absent or false: it is inside the commission. */
  commission_gst_on_top?: boolean;
  types: Record<GstTypeKey, IGstTypeRate>;
  event_rates: IGstCategoryRate[];
  shop_rates: IGstCategoryRate[];
  /** The slabs a rate is checked against; one outside them is warned about. */
  valid_slabs: number[];
}

const shopRow = (label: string, code: string, rate: number): IGstCategoryRate => ({ category_id: '', label, code, rate });

/** Pet-store goods under Notification 9/2025-Central Tax (Rate). */
export const GST_DEFAULT_SHOP_RATES: readonly IGstCategoryRate[] = [
  shopRow('Dog and cat food', '2309', 18),
  shopRow('Toys (not electronic)', '9503', 5),
  shopRow('Collars, leads and harnesses', '4201', 18),
  shopRow('Grooming and toilet preparations', '3307', 18),
  shopRow('Medicines, veterinary included', '3004', 5),
  shopRow('Plastic bowls and household articles', '3924', 18),
  shopRow('Pet beds and cushions', '9404', 18),
];

export const GST_DEFAULT_SLABS: readonly number[] = [0, 0.25, 1.5, 3, 5, 18, 40];
