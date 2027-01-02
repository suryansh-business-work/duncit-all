import type { PublishedDetail } from './grievance';
import type { TranslateOptions } from './translator';

/** The `t` either app hands in. Structural, so neither owns this module. */
export type BookingTermsTranslate = (key: string, options?: TranslateOptions) => string;

/** The `BookingTerms` fields the words need. Structural: @duncit/utils owns the type. */
export interface BookingTermsFacts {
  host_names: readonly string[];
  venue_name: string;
  venue_address: string;
  booked_through: string;
  booked_through_address: string;
  support_email: string;
  support_phone: string;
  refund_days: number;
  backout_deduction_pct: number;
  min_paid_guests: number;
  suppliers: readonly {
    brand_id: string;
    brand_name: string;
    legal_name: string;
    address: string;
    gstin: string;
  }[];
}

export interface BookingTermsRule {
  key: 'cancelled' | 'minimum' | 'backoutFilled' | 'backoutUnfilled';
  text: string;
}

export interface BookingTermsCopy {
  title: string;
  /** Who the guest deals with. Blank ones are left out. */
  parties: PublishedDetail[];
  /** What happens to the money. Empty when no spot is being paid for. */
  rules: BookingTermsRule[];
  policyLink: string;
  agree: string;
}

export interface BookingTermsSpot {
  /** One spot's price and what comes back of it, already formatted. */
  price: string;
  refund: string;
  /** When the minimum is checked, already formatted. Blank when nobody set a time. */
  minimumCheckedAt: string;
}

const lines = (...parts: string[]) => parts.filter(Boolean).join(', ');

function parties(t: BookingTermsTranslate, terms: BookingTermsFacts): PublishedDetail[] {
  const known: PublishedDetail[] = [
    { field: 'host', label: t('bookingTerms.party.hostedBy'), value: terms.host_names.join(', ') },
    { field: 'venue', label: t('bookingTerms.party.venue'), value: lines(terms.venue_name, terms.venue_address) },
    ...terms.suppliers.map((supplier) => ({
      field: `supplier-${supplier.brand_id}`,
      label: t('bookingTerms.party.suppliedBy', { vars: { brand: supplier.brand_name } }),
      value: lines(
        supplier.legal_name || supplier.brand_name,
        supplier.address,
        supplier.gstin ? t('bookingTerms.party.gstin', { vars: { gstin: supplier.gstin } }) : '',
      ),
    })),
    {
      field: 'bookedThrough',
      label: t('bookingTerms.party.bookedThrough'),
      value: lines(terms.booked_through, terms.booked_through_address),
    },
    { field: 'contact', label: t('bookingTerms.party.contact'), value: lines(terms.support_email, terms.support_phone) },
  ];
  return known.filter((party) => party.value);
}

function rules(t: BookingTermsTranslate, terms: BookingTermsFacts, spot: BookingTermsSpot): BookingTermsRule[] {
  const list: BookingTermsRule[] = [
    { key: 'cancelled', text: t('bookingTerms.rule.cancelled', { count: terms.refund_days }) },
  ];
  if (terms.min_paid_guests > 0) {
    const guests = terms.min_paid_guests;
    list.push({
      key: 'minimum',
      text: spot.minimumCheckedAt
        ? t('bookingTerms.rule.minimumBy', { vars: { guests, when: spot.minimumCheckedAt } })
        : t('bookingTerms.rule.minimum', { vars: { guests } }),
    });
  }
  const pct = terms.backout_deduction_pct;
  list.push(
    {
      key: 'backoutFilled',
      text:
        pct > 0
          ? t('bookingTerms.rule.backoutFilled', { vars: { pct, price: spot.price, refund: spot.refund } })
          : t('bookingTerms.rule.backoutFilledFull'),
    },
    { key: 'backoutUnfilled', text: t('bookingTerms.rule.backoutUnfilled') },
  );
  return list;
}

/**
 * The "Before you pay" card in the reader's language. `spot` is null when no
 * spot is paid for (a pod shop order, rentals on a free pod): the back-out
 * rules say nothing there.
 */
export function bookingTermsCopy(
  t: BookingTermsTranslate,
  terms: BookingTermsFacts,
  spot: BookingTermsSpot | null,
): BookingTermsCopy {
  return {
    title: t('bookingTerms.title'),
    parties: parties(t, terms),
    rules: spot ? rules(t, terms, spot) : [],
    policyLink: t('bookingTerms.policyLink'),
    agree: t('bookingTerms.agree'),
  };
}

export interface GrievanceContactFacts {
  name?: string | null;
  designation?: string | null;
  email?: string | null;
  phone?: string | null;
}

/** The Grievance Officer as read before paying; null while nobody is named in the admin settings. */
export function grievanceContactCopy(t: BookingTermsTranslate, officer: GrievanceContactFacts | null | undefined) {
  const value = [officer?.name, officer?.designation, officer?.email, officer?.phone]
    .map((part) => part?.trim() ?? '')
    .filter(Boolean)
    .join(', ');
  if (!value) return null;
  return { label: t('bookingTerms.grievance.title'), value, raise: t('bookingTerms.grievance.raise') };
}

/** What the amount on the Pay button covers, and whether GST is inside it. */
export function payTotalNote(t: BookingTermsTranslate, gstCharged: boolean): string {
  return gstCharged ? t('bookingTerms.price.includesGst') : t('bookingTerms.price.noGst');
}

/** What a pod booking's contact and billing details are used for. */
export function bookingPrivacyCopy(t: BookingTermsTranslate) {
  return { text: t('bookingTerms.privacy.booking'), link: t('bookingTerms.privacy.link') };
}

export interface RentalRefundFacts {
  /** Finance > Rented Items: a guest who backs out in time gets the rent back. */
  rentRefundable: boolean;
  /** The spot itself is paid for; on a free pod, giving it up releases the items at once. */
  paidSpot: boolean;
}

export interface NoticeRule {
  key: string;
  text: string;
}

function leftRule(t: BookingTermsTranslate, { rentRefundable, paidSpot }: RentalRefundFacts): string {
  if (paidSpot) return rentRefundable ? t('bookingTerms.rental.leftRent') : t('bookingTerms.rental.leftNoRent');
  return rentRefundable ? t('bookingTerms.rental.freeRent') : t('bookingTerms.rental.freeNoRent');
}

/** What happens to rental money when plans change, read before paying. */
export function rentalRefundCopy(t: BookingTermsTranslate, facts: RentalRefundFacts) {
  const rules: NoticeRule[] = [
    { key: 'provided', text: t('bookingTerms.rental.provided') },
    { key: 'cancelled', text: t('bookingTerms.rental.cancelled') },
    { key: 'left', text: leftRule(t, facts) },
  ];
  if (facts.paidSpot) rules.push({ key: 'unfilled', text: t('bookingTerms.rental.unfilled') });
  return { title: t('bookingTerms.rental.title'), rules };
}

/** The `FoodSellerTerms` fields the words need. Structural: @duncit/utils owns the type. */
export interface FoodSellerFacts {
  venue_name: string;
  venue_address: string;
  venue_gstin: string;
  venue_fssai: string;
  booked_through: string;
  booked_through_address: string;
  support_email: string;
  support_phone: string;
}

function foodParties(t: BookingTermsTranslate, seller: FoodSellerFacts): PublishedDetail[] {
  const known: PublishedDetail[] = [
    {
      field: 'seller',
      label: t('bookingTerms.food.soldBy'),
      value: lines(
        seller.venue_name,
        seller.venue_address,
        seller.venue_gstin ? t('bookingTerms.party.gstin', { vars: { gstin: seller.venue_gstin } }) : '',
        seller.venue_fssai ? t('mweb.venueFood.fssai', { vars: { number: seller.venue_fssai } }) : '',
      ),
    },
    {
      field: 'bookedThrough',
      label: t('bookingTerms.party.bookedThrough'),
      value: lines(seller.booked_through, seller.booked_through_address),
    },
    { field: 'contact', label: t('bookingTerms.party.contact'), value: lines(seller.support_email, seller.support_phone) },
  ];
  return known.filter((party) => party.value);
}

/**
 * The "Before you pay" block of a food order. The refund and privacy lines hold
 * whether or not the seller has loaded; `seller` only adds who is selling.
 */
export function foodSellerCopy(t: BookingTermsTranslate, seller: FoodSellerFacts | undefined, gstCharged: boolean) {
  const rules: NoticeRule[] = [
    { key: 'payee', text: t('bookingTerms.food.payee') },
    { key: 'noCancel', text: t('bookingTerms.food.noCancel') },
    { key: 'venueCancel', text: t('bookingTerms.food.venueCancel') },
    // A bill that carries GST shows it in its own totals.
    ...(gstCharged ? [] : [{ key: 'noGst', text: t('bookingTerms.food.noGst') }]),
    { key: 'invoice', text: t('bookingTerms.food.invoice') },
  ];
  return {
    title: t('bookingTerms.title'),
    parties: seller ? foodParties(t, seller) : [],
    rules,
    privacy: t('bookingTerms.food.privacy'),
    privacyLink: t('bookingTerms.privacy.link'),
  };
}
