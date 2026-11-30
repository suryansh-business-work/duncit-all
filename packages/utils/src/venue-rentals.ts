/**
 * Rented items — the contract every surface shares: the GraphQL documents, the
 * row shapes, the label keys and the client-side price of a selection (rule 40).
 *
 * The SERVER prices a rental (rentalCheckout.ts) and refuses anything it would
 * not sell; the math here only mirrors it so a guest sees the same number
 * before paying. Copy is the `venueRentals` namespace.
 */

import { formatMoney } from './format-money';

/** Where a member's rented-items history lives on mWeb (the sidebar's Shop row). */
export const MY_RENTED_ITEMS_PATH = '/rented-items';

export type RentalUnit = 'SLOT' | 'HOUR';
export type RentalBookingStatus = 'BOOKED' | 'UNAVAILABLE' | 'CANCELLED' | 'RELEASED' | 'RETURNED' | 'DAMAGED';
export type RentalRefundStatus = 'NONE' | 'DUE' | 'PAID' | 'IN_PAYMENT';
export type RentalClosedReason = 'DISABLED' | 'NO_VENUE' | 'CUTOFF';

export interface PodRentalItem {
  id: string;
  name: string;
  description: string;
  images: string[];
  unit: RentalUnit;
  rate: number;
  deposit: number;
  available: number;
  per_guest_limit: number;
}

export interface PodRentalCatalogue {
  open: boolean;
  closed_reason: RentalClosedReason | null;
  hours: number;
  currency_symbol: string;
  /** The venue's own rental terms (rich-text HTML, written by the venue): sanitise before rendering. */
  venue_terms_html: string;
  items: PodRentalItem[];
}

export interface PublicRentalSettings {
  enabled: boolean;
  terms_html: string;
  rent_refundable_on_backout: boolean;
  deposit_refundable: boolean;
  booking_cutoff_hours: number;
}

export interface RentalBookingRow {
  id: string;
  currency_symbol: string;
  payment_ref: string;
  pod_id: string;
  pod_title: string;
  guest_name: string;
  venue_id: string;
  item_id: string;
  name: string;
  image_url: string;
  unit: RentalUnit;
  rate: number;
  units: number;
  quantity: number;
  rent_amount: number;
  deposit_amount: number;
  status: RentalBookingStatus;
  damage_claim: number;
  damage_note: string;
  refund_due: number;
  refund_status: RentalRefundStatus;
  refund_ref: string;
  refunded_at: string | null;
  /** Cash a venue handed back at the venue: bookings closed before 2026-11-22 only (Duncit refunds deposits since). */
  deposit_at_venue: number;
  commission_pct: number;
  commission_amount: number;
  venue_amount: number;
  release_id: string | null;
  marked_at: string | null;
  auto_released: boolean;
  created_at: string;
  // Optional: older servers do not send them, and a client's generated types read nullable fields as optional.
  /** Where the refund stands (see RentalRefundState). */
  refund_state?: string | null;
  /** What the booking is owed back. */
  refund_eligible?: number | null;
  /** Queued or in flight on Razorpay. */
  refund_pending?: number | null;
  /** Confirmed processed by Razorpay. */
  refunded_amount?: number | null;
  /** Owed and not yet confirmed. */
  refund_outstanding?: number | null;
  /** Why the refund waits for Finance. */
  refund_review_reason?: string | null;
  refund_gateway_status?: string | null;
  /** DUNCIT_REFUND, or VENUE_CASH for older bookings. */
  deposit_policy?: string | null;
}

export interface RentalVenueStats {
  currency_symbol: string;
  bookings: number;
  open: number;
  rent_total: number;
  deposits_held: number;
  earned: number;
  paid_out: number;
}

/** What a checkout sends for one item: the server prices it. */
export interface RentalSelection {
  item_id: string;
  quantity: number;
}

export const RENTAL_BOOKING_STATUSES: readonly RentalBookingStatus[] = [
  'BOOKED',
  'UNAVAILABLE',
  'CANCELLED',
  'RELEASED',
  'RETURNED',
  'DAMAGED',
];
export const RENTAL_REFUND_STATUSES: readonly RentalRefundStatus[] = ['NONE', 'DUE', 'PAID', 'IN_PAYMENT'];

/** Rental money as every surface prints it: the platform symbol, paise only when there are some. */
export const rentalMoney = (symbol: string, amount: number): string =>
  formatMoney(amount, { symbol, decimals: Number.isInteger(amount) ? 0 : 2 });

// Every key written out whole: the translation gate finds keys by their literal text.
const STATUS_KEY: Record<RentalBookingStatus, string> = {
  BOOKED: 'venueRentals.status.BOOKED',
  UNAVAILABLE: 'venueRentals.status.UNAVAILABLE',
  CANCELLED: 'venueRentals.status.CANCELLED',
  RELEASED: 'venueRentals.status.RELEASED',
  RETURNED: 'venueRentals.status.RETURNED',
  DAMAGED: 'venueRentals.status.DAMAGED',
};
const REFUND_KEY: Record<RentalRefundStatus, string> = {
  NONE: 'venueRentals.refund.NONE',
  DUE: 'venueRentals.refund.DUE',
  PAID: 'venueRentals.refund.PAID',
  IN_PAYMENT: 'venueRentals.refund.IN_PAYMENT',
};
const UNIT_KEY: Record<RentalUnit, string> = {
  SLOT: 'venueRentals.unit.SLOT',
  HOUR: 'venueRentals.unit.HOUR',
};

/** Read as the server sends them (plain strings, or a client's generated enum); an unknown value reads as the first. */
const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
  list.find((item) => item === String(value)) ?? fallback;

export const rentalStatusKey = (status: unknown) => STATUS_KEY[pick(RENTAL_BOOKING_STATUSES, status, 'BOOKED')];
export const rentalRefundKey = (status: unknown) => REFUND_KEY[pick(RENTAL_REFUND_STATUSES, status, 'NONE')];
export const rentalUnitKey = (unit: unknown) => UNIT_KEY[pick(['SLOT', 'HOUR'] as const, unit, 'SLOT')];

/**
 * The sentence that says why renting is closed for a pod, or null when there is
 * nothing to say: renting is open, or the cut-off's hours are not known yet (the
 * settings are still loading) and a made-up "0 hours" would be wrong.
 *
 * A cut-off of 0 hours is a real setting — renting runs up to the start — and
 * reads as that. On an expired pod only the cut-off is worth saying: "not
 * available right now" speaks of a pod that is still to come.
 */
export function rentalClosedKey(
  catalogue: Pick<PodRentalCatalogue, 'open' | 'closed_reason'>,
  cutoffHours: number | null | undefined,
  expired = false,
): string | null {
  if (catalogue.open) return null;
  if (catalogue.closed_reason === 'CUTOFF') {
    if (typeof cutoffHours !== 'number') return null;
    return cutoffHours > 0 ? 'venueRentals.guest.closedCutoff' : 'venueRentals.guest.closedAtStart';
  }
  if (expired) return null;
  if (catalogue.closed_reason === 'DISABLED') return 'venueRentals.guest.closedDisabled';
  return 'venueRentals.guest.none';
}

/** One item of a pod's Pod Rent list, ready for either app's row. */
export interface PodRentalRow {
  item: PodRentalItem;
  quantity: number;
  max: number;
  readOnly: boolean;
  disabled: boolean;
  isExpired: boolean;
}

export interface PodRentalListInput {
  /** What this guest picked: item id to quantity. */
  picks: Record<string, number>;
  seats: number;
  /** Show only the first few: the Pod Details card. */
  limit?: number;
  /** The viewer already holds this pod, so nothing more can be rented on it. */
  joined: boolean;
  /** The pod is over: a listing, with nothing to pick or pay. */
  isExpired: boolean;
  cutoffHours: number | null | undefined;
}

/**
 * A pod's Pod Rent list, the same on mWeb and in the app: its rows, the note
 * that says why renting is closed, and what the picks come to. Picks left over
 * from before the viewer joined, or before the pod ended, can no longer be paid
 * for, so they count for nothing.
 */
export function podRentalList(catalogue: PodRentalCatalogue, input: PodRentalListInput) {
  const { joined, isExpired, limit, seats } = input;
  const chosen = joined || isExpired ? {} : input.picks;
  const items = limit ? catalogue.items.slice(0, limit) : catalogue.items;
  const rows: PodRentalRow[] = items.map((item) => ({
    item,
    quantity: chosen[item.id] ?? 0,
    max: rentalMaxQuantity(item, seats),
    readOnly: isExpired || !catalogue.open,
    disabled: joined,
    isExpired,
  }));
  return {
    rows,
    // A booked viewer's own note explains the rows.
    closedKey: joined ? null : rentalClosedKey(catalogue, input.cutoffHours, isExpired),
    totals: rentalSelectionTotals(catalogue.items, chosen, catalogue.hours),
  };
}

/**
 * The deposit Duncit refunds to the guest through Razorpay when the venue marks
 * an item back — the twin of the server's `settleRentalOutcome`: the deposit
 * less any damage claim, or nothing when Finance made deposits non-refundable
 * (the venue keeps it then, in its payout).
 */
export function rentalDepositRefund(deposit: number, claim: number, depositRefundable: boolean): number {
  if (!depositRefundable) return 0;
  const safeDeposit = Math.max(0, deposit);
  const safeClaim = Math.min(safeDeposit, Math.max(0, Number.isFinite(claim) ? claim : 0));
  return Math.round((safeDeposit - safeClaim) * 100) / 100;
}

/** @deprecated The deposit is no longer handed back at the venue: use {@link rentalDepositRefund}. Same math. */
export const rentalHandBack = rentalDepositRefund;

/** Only a booking still out can be marked returned or damaged. */
export const canMarkRental = (row: { status: unknown }) => String(row.status) === 'BOOKED';

/** The most of one item a booking may take: the venue's per-guest limit for every seat, never past what is left. */
export function rentalMaxQuantity(item: Pick<PodRentalItem, 'available' | 'per_guest_limit'>, seats: number): number {
  return Math.max(0, Math.min(item.available, item.per_guest_limit * Math.max(1, Math.floor(seats))));
}

export interface RentalSelectionTotals {
  rent: number;
  deposit: number;
  /** rent + deposit: charged in full, never couponed or paid in coins. */
  total: number;
  /** Units picked across every item. */
  count: number;
}

export interface RentalLinePrice {
  /** Hours charged for an HOUR item (the pod's length, rounded up by the server); 1 for a SLOT item. */
  units: number;
  quantity: number;
  /** rate × units × quantity. */
  rent: number;
  /** deposit × quantity: refundable, shown apart from the rent. */
  deposit: number;
}

/**
 * One item's price, the server's way (rentalCheckout.ts `priceLine`): a SLOT
 * item's rate covers the pod, an HOUR item's rate is per hour of it; the
 * deposit is per unit. A quantity of 0 or less prices at nothing.
 */
export function rentalLinePrice(
  item: Pick<PodRentalItem, 'unit' | 'rate' | 'deposit'>,
  quantity: number,
  hours: number
): RentalLinePrice {
  const whole = Math.max(0, Math.floor(quantity));
  const units = item.unit === 'HOUR' ? Math.max(1, hours) : 1;
  return { units, quantity: whole, rent: item.rate * units * whole, deposit: item.deposit * whole };
}

export type RentalTranslate = (
  key: string,
  options?: { count?: number; vars?: Record<string, string | number> }
) => string;

/** One picked item's breakdown sentences, or null when none is picked. */
export interface RentalLineCopy {
  /** "₹50 × 5 hrs × 1 qty = ₹250" (an HOUR item) or "₹50 × 1 qty = ₹50" (a SLOT item). */
  rent: string;
  /** "Deposit (refundable): ₹30 × 1 qty = ₹30", or null when the item takes no deposit. */
  deposit: string | null;
}

/** How one picked item's price is made, in words: what Pod Rent prints under the row on mWeb and the app. */
export function rentalLineCopy(
  t: RentalTranslate,
  item: Pick<PodRentalItem, 'unit' | 'rate' | 'deposit'>,
  quantity: number,
  catalogue: Pick<PodRentalCatalogue, 'hours' | 'currency_symbol'>
): RentalLineCopy | null {
  const line = rentalLinePrice(item, quantity, catalogue.hours);
  if (line.quantity <= 0) return null;
  const money = (amount: number) => rentalMoney(catalogue.currency_symbol, amount);
  const vars = { rate: money(item.rate), quantity: line.quantity, amount: money(line.rent) };
  const rent =
    item.unit === 'HOUR'
      ? t('venueRentals.guest.rentMathHour', { count: line.units, vars })
      : t('venueRentals.guest.rentMathSlot', { vars });
  const deposit =
    line.deposit > 0
      ? t('venueRentals.guest.depositMath', {
          vars: { rate: money(item.deposit), quantity: line.quantity, amount: money(line.deposit) },
        })
      : null;
  return { rent, deposit };
}

/** The selection's price: every listed item's line summed. Items no longer listed count for nothing. */
export function rentalSelectionTotals(
  items: readonly PodRentalItem[],
  picks: Readonly<Record<string, number>>,
  hours: number
): RentalSelectionTotals {
  let rent = 0;
  let deposit = 0;
  let count = 0;
  for (const item of items) {
    const line = rentalLinePrice(item, picks[item.id] ?? 0, hours);
    rent += line.rent;
    deposit += line.deposit;
    count += line.quantity;
  }
  return { rent, deposit, total: rent + deposit, count };
}

/** The picks as the checkout input sends them, dropping zero lines. */
export const rentalSelections = (picks: Readonly<Record<string, number>>): RentalSelection[] =>
  Object.entries(picks)
    .filter(([, quantity]) => quantity > 0)
    .map(([item_id, quantity]) => ({ item_id, quantity }));

const ITEM_FIELDS = 'id name description images unit rate deposit available per_guest_limit';

/** Every field of a RentalBooking row, as every rental document selects it. */
export const RENTAL_BOOKING_FIELDS = `id currency_symbol payment_ref pod_id pod_title guest_name venue_id item_id name image_url unit rate units quantity
  rent_amount deposit_amount status damage_claim damage_note refund_due refund_status refund_ref refunded_at
  deposit_at_venue commission_pct commission_amount venue_amount release_id marked_at auto_released created_at
  refund_state refund_eligible refund_pending refunded_amount refund_outstanding refund_review_reason refund_gateway_status deposit_policy`;
const BOOKING_FIELDS = RENTAL_BOOKING_FIELDS;

export const POD_RENTALS_QUERY = `query PodRentals($pod_id: ID!) {
  podRentals(pod_id: $pod_id) { open closed_reason hours currency_symbol venue_terms_html items { ${ITEM_FIELDS} } }
}`;

export const PUBLIC_RENTAL_SETTINGS_QUERY = `query PublicRentalSettings {
  publicRentalSettings { enabled terms_html rent_refundable_on_backout deposit_refundable booking_cutoff_hours }
}`;

export const MY_RENTAL_BOOKINGS_QUERY = `query MyRentalBookings($limit: Int, $offset: Int) {
  myRentalBookings(limit: $limit, offset: $offset) { ${BOOKING_FIELDS} }
}`;

export const RENTAL_BOOKINGS_TABLE_QUERY = `query RentalBookingsTable($query: TableQueryInput) {
  rentalBookingsTable(query: $query) { total page page_size rows { ${BOOKING_FIELDS} } }
}`;

export const VENUE_RENTAL_BOOKINGS_TABLE_QUERY = `query VenueRentalBookingsTable($venue_id: ID!, $query: TableQueryInput) {
  venueRentalBookingsTable(venue_id: $venue_id, query: $query) { total page page_size rows { ${BOOKING_FIELDS} } }
}`;

export const VENUE_RENTAL_STATS_QUERY = `query VenueRentalStats($venue_id: ID!) {
  venueRentalStats(venue_id: $venue_id) { currency_symbol bookings open rent_total deposits_held earned paid_out }
}`;

export const MARK_RENTAL_BOOKING_MUTATION = `mutation MarkRentalBooking($id: ID!, $input: MarkRentalBookingInput!) {
  markRentalBooking(id: $id, input: $input) { ${BOOKING_FIELDS} }
}`;

/* ------------------------------------------------------------------ *
 * The venue's own list: what the rented-items editor loads and saves.
 * ------------------------------------------------------------------ */

/** One Super → Category → Sub row a rented item is offered under, ids and names as the server stores them. */
export interface RentalItemCategory {
  // Optional: a client's generated types read nullable ids as optional.
  super_category_id?: string | null;
  category_id?: string | null;
  sub_category_id?: string | null;
  super_category_name: string;
  category_name: string;
  sub_category_name: string;
}

export interface VenueRentalItem {
  id: string;
  name: string;
  description: string;
  images: string[];
  unit: RentalUnit;
  rate: number;
  deposit: number;
  stock: number;
  per_guest_limit: number;
  is_available: boolean;
  /** A pod offers the item only when its club's category is one of these. */
  categories: RentalItemCategory[];
}

export interface RentalsVenue {
  id: string;
  venue_name: string;
  status: string;
  offers_rentals: boolean;
  rental_items: VenueRentalItem[];
  /** The venue's own rental terms (rich-text HTML), shown with Duncit's. */
  rental_terms_html: string;
  /** Whether its refundable deposits are taxed with the rent — the Venues console decides. */
  rental_deposit_gst: boolean;
}

/** The editor's caps, from venueRegistrationConfig — never hardcoded in a client. */
export interface RentalItemsConfig {
  rental_units: RentalUnit[];
  rental_item_limit: number;
  rental_image_limit: number;
  rental_rate_max: number;
  rental_deposit_max: number;
  rental_stock_max: number;
  rental_per_guest_max: number;
  rental_terms_max: number;
  rental_category_limit: number;
}

/**
 * One category row as the forms hold it — the shape `@duncit/category`'s
 * picker emits (super_id / category_id / sub_id, names alongside), so the MUI
 * rows field and the app's twin read and write the same thing.
 */
export interface RentalCategoryValue {
  super_id: string;
  super_name: string;
  category_id: string;
  category_name: string;
  sub_id: string;
  sub_name: string;
}

/** One item as the form holds it: numbers stay as typed until they are checked. */
export interface RentalItemValues {
  id: string | null;
  name: string;
  description: string;
  images: string[];
  unit: RentalUnit;
  rate: number | string;
  deposit: number | string;
  stock: number | string;
  per_guest_limit: number | string;
  is_available: boolean;
  categories: RentalCategoryValue[];
}

export interface RentalItemsValues {
  offers_rentals: boolean;
  items: RentalItemValues[];
  /** The venue's own rental terms, as rich-text HTML. */
  rental_terms_html: string;
}

export const emptyRentalCategory = (): RentalCategoryValue => ({
  super_id: '',
  super_name: '',
  category_id: '',
  category_name: '',
  sub_id: '',
  sub_name: '',
});

export const emptyRentalItem = (): RentalItemValues => ({
  id: null,
  name: '',
  description: '',
  images: [],
  unit: 'SLOT',
  rate: '',
  deposit: 0,
  stock: 1,
  per_guest_limit: 1,
  is_available: true,
  categories: [emptyRentalCategory()],
});

/** A stored row as the form's picker value. */
export const rentalCategoryToValue = (row: RentalItemCategory): RentalCategoryValue => ({
  super_id: row.super_category_id ?? '',
  super_name: row.super_category_name ?? '',
  category_id: row.category_id ?? '',
  category_name: row.category_name ?? '',
  sub_id: row.sub_category_id ?? '',
  sub_name: row.sub_category_name ?? '',
});

export const rentalItemsToValues = (
  venue: Pick<RentalsVenue, 'offers_rentals' | 'rental_items' | 'rental_terms_html'>
): RentalItemsValues => ({
  offers_rentals: venue.offers_rentals,
  items: venue.rental_items.map((item) => {
    const rows = (item.categories ?? []).map(rentalCategoryToValue);
    // An item saved before categories existed opens on one empty row to fill.
    return { ...item, images: [...item.images], categories: rows.length > 0 ? rows : [emptyRentalCategory()] };
  }),
  rental_terms_html: venue.rental_terms_html ?? '',
});

/** The item's rows as the names a card or list prints: "Sports › Racquet › Badminton". */
export const rentalCategoryLabels = (rows: readonly RentalCategoryValue[]): string[] =>
  rows
    .filter((row) => row.sub_id)
    .map((row) => [row.super_name, row.category_name, row.sub_name].filter(Boolean).join(' › '));

/** What updateApprovedVenue is sent: the whole list, with each kept item's id so its bookings stay linked. */
export function toVenueRentalsInput(values: RentalItemsValues) {
  return {
    offers_rentals: values.offers_rentals,
    rental_terms_html: values.rental_terms_html,
    rental_items: values.items.map((item) => ({
      ...(item.id ? { id: item.id } : {}),
      name: item.name.trim(),
      description: item.description.trim(),
      images: item.images,
      unit: item.unit,
      rate: Number(item.rate),
      deposit: Number(item.deposit),
      stock: Number(item.stock),
      per_guest_limit: Number(item.per_guest_limit),
      is_available: item.is_available,
      categories: item.categories.map((row) => ({
        super_category_id: row.super_id,
        category_id: row.category_id,
        sub_category_id: row.sub_id,
      })),
    })),
  };
}

/** Only an approved venue edits its live listing. */
export const isRentalListEditable = (venue: Pick<RentalsVenue, 'status'>): boolean => venue.status === 'APPROVED';

const RENTALS_VENUE_FIELDS = `id venue_name status offers_rentals rental_terms_html rental_deposit_gst
  rental_items { id name description images unit rate deposit stock per_guest_limit is_available
    categories { super_category_id category_id sub_category_id super_category_name category_name sub_category_name } }`;

export const OWNER_RENTAL_ITEMS_QUERY = `query OwnerVenueRentalItems($venue_id: ID!) {
  myVenue(venue_id: $venue_id) { ${RENTALS_VENUE_FIELDS} }
}`;

/** Any venue, for a Venues console editor. */
export const ADMIN_RENTAL_ITEMS_QUERY = `query AdminVenueRentalItems($venue_id: ID!) {
  venue(venue_doc_id: $venue_id) { ${RENTALS_VENUE_FIELDS} }
}`;

export const RENTAL_ITEMS_CONFIG_QUERY = `query VenueRentalItemsConfig {
  venueRegistrationConfig { rental_units rental_item_limit rental_image_limit rental_rate_max
    rental_deposit_max rental_stock_max rental_per_guest_max rental_terms_max rental_category_limit }
}`;

export const UPDATE_VENUE_RENTALS_MUTATION = `mutation UpdateVenueRentals($venue_id: ID!, $input: UpdateApprovedVenueInput!) {
  updateApprovedVenue(venue_id: $venue_id, input: $input) { ${RENTALS_VENUE_FIELDS} }
}`;

/** An upcoming pod a guest can still rent items for — Pod Rent on /shop. */
export interface RentablePod {
  id: string;
  /** Public ids: the pod page is /club/<club_id>/pod/<pod_id>. */
  pod_id: string;
  club_id: string;
  pod_title: string;
  pod_date_time: string | null;
  cover_url: string;
  venue_name: string;
  item_count: number;
  from_rate: number;
  currency_symbol: string;
}

export const RENTABLE_PODS_QUERY = `query RentablePods($limit: Int) {
  rentablePods(limit: $limit) { id pod_id club_id pod_title pod_date_time cover_url venue_name item_count from_rate currency_symbol }
}`;

/**
 * What a pod checkout carries for rented items: only picks the venue still
 * lists while renting is open, priced the server's way, and the selections the
 * pay input sends. One rule for mWeb's and the app's checkout.
 */
export function checkoutRentalLines(
  catalogue: PodRentalCatalogue | null | undefined,
  picks: Readonly<Record<string, number>>
): { totals: RentalSelectionTotals; selections: RentalSelection[]; lines: RentalSummaryLine[] } {
  if (!catalogue?.open) return { totals: rentalSelectionTotals([], {}, 1), selections: [], lines: [] };
  const ids = new Set(catalogue.items.map((item) => item.id));
  const listed = Object.fromEntries(Object.entries(picks).filter(([id]) => ids.has(id)));
  const lines = catalogue.items
    .map((item) => ({ item, price: rentalLinePrice(item, listed[item.id] ?? 0, catalogue.hours) }))
    .filter(({ price }) => price.quantity > 0)
    .map(({ item, price }) => ({ id: item.id, name: item.name, quantity: price.quantity, rent: price.rent, deposit: price.deposit }));
  return {
    totals: rentalSelectionTotals(catalogue.items, listed, catalogue.hours),
    selections: rentalSelections(listed),
    lines,
  };
}

/** One rented item as a bill lists it: what, how many, its rent and its refundable deposit. */
export interface RentalSummaryLine {
  id: string;
  name: string;
  quantity: number;
  rent: number;
  deposit: number;
}

/** A paid pod payment's rented items, as the server froze them at checkout (`Payment.rental_lines`). */
export interface PaymentRentalLine {
  item_id: string;
  name: string;
  quantity: number;
  rent: number;
  deposit: number;
}

/** The selection for `Payment.rental_lines` — what a confirmation lists. */
export const PAYMENT_RENTAL_LINE_FIELDS = 'rental_lines { item_id name quantity rent deposit }';

/** A payment's lines in the bill's shape, so the confirmation lists them like the checkout did. */
export const paymentRentalSummary = (lines: readonly PaymentRentalLine[] | null | undefined): RentalSummaryLine[] =>
  (lines ?? []).map((line) => ({ id: line.item_id, name: line.name, quantity: line.quantity, rent: line.rent, deposit: line.deposit }));

/** Venues console: whether the venue's refundable deposits are taxed with the rent. */
export const SET_VENUE_RENTAL_DEPOSIT_GST_MUTATION = `mutation SetVenueRentalDepositGst($venue_id: ID!, $charge_gst: Boolean!) {
  setVenueRentalDepositGst(venue_id: $venue_id, charge_gst: $charge_gst) { venue_id rental_deposit_gst }
}`;
