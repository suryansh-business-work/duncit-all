import type { Translate } from '../translate';
import type { RegisterVenueValues } from './values';

/** What Review & Submit says about the parts of an application that take a sentence, '' where nothing is given yet. */
export function venueReviewLines(values: RegisterVenueValues, t: Translate) {
  const ordering = values.food_ordering.enabled ? 'foodReviewOrderingOn' : 'foodReviewOrderingOff';
  const capacity = values.capacity_items.reduce((sum, item) => sum + (Number(item.capacity) || 0), 0);
  return {
    address: [values.address_line1, values.locality, values.city, values.state, values.postal_code].filter(Boolean).join(', '),
    capacity: capacity ? String(capacity) : '',
    food: values.offers_food
      ? t('partners.registerVenuePage.foodReviewYes', {
          vars: { items: values.food_menu.length, ordering: t(`partners.registerVenuePage.${ordering}`) },
        })
      : t('partners.registerVenuePage.foodReviewNo'),
    documents: values.documents
      .filter((doc) => doc.url)
      .map((doc) => doc.type)
      .join(', '),
    payout:
      values.payout_method === 'UPI' ? values.upi_id : [values.account_number, values.ifsc_code].filter(Boolean).join(' · '),
  };
}

/** One line per category the rows name, primary first; a repeated row is still one category.
 * `nameOf` reads the live catalogue, falling back to the name stored on the row. */
export function venueCategoryPaths(
  rows: RegisterVenueValues['venue_categories'],
  nameOf: (id: string, stored: string) => string = (_id, stored) => stored,
): string[] {
  const paths = rows
    .map((row) =>
      [nameOf(row.super_id, row.super_name), nameOf(row.category_id, row.category_name), nameOf(row.sub_id, row.sub_name)]
        .filter(Boolean)
        .join(' › '),
    )
    .filter(Boolean);
  return [...new Set(paths)];
}
