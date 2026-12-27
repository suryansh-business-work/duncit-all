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
