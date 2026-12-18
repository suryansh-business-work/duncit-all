import {
  createBundleTranslation,
  VENUE_SMART_BUNDLE,
  VENUE_SMART_FLOOR_BUNDLE,
  VENUE_SMART_ORDERS_BUNDLE,
  VENUE_SMART_POS_BUNDLE,
  VENUE_SMART_WEB_POS_BUNDLE,
} from '@duncit/app-settings';

/**
 * The words of the owner's Venue Smart counter, kitchen board and POS settings
 * pages. Server copy wins (server-first localization); these bundles answer
 * only the keys the server has not sent yet — the shared Venue Smart words the
 * Venue Studio app speaks too, and the web pages's own `venueSmartWebPos.*`.
 */
export const useVenueSmartCopy = createBundleTranslation({
  ...VENUE_SMART_BUNDLE,
  ...VENUE_SMART_FLOOR_BUNDLE,
  ...VENUE_SMART_POS_BUNDLE,
  ...VENUE_SMART_ORDERS_BUNDLE,
  ...VENUE_SMART_WEB_POS_BUNDLE,
});

export type VenueSmartT = ReturnType<typeof useVenueSmartCopy>['t'];
