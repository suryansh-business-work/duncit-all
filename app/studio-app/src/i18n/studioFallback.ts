import {
  STUDIO_APP_BUNDLE,
  VENUE_SMART_BUNDLE,
  VENUE_SMART_CAMERAS_BUNDLE,
  VENUE_SMART_FLOOR_BUNDLE,
  VENUE_SMART_ORDERS_BUNDLE,
  VENUE_SMART_POS_BUNDLE,
  createTranslator,
  flattenCatalogue,
} from '@duncit/i18n';

/**
 * This app's own words, the fallback for a `studioApp.*` or Venue Smart
 * (`venueSmart*.*`) key the server has not sent.
 */
export const studioFallback = createTranslator({
  locale: 'en',
  isRtl: false,
  fallback: {
    ...flattenCatalogue(STUDIO_APP_BUNDLE),
    ...flattenCatalogue(VENUE_SMART_BUNDLE),
    ...flattenCatalogue(VENUE_SMART_POS_BUNDLE),
    ...flattenCatalogue(VENUE_SMART_ORDERS_BUNDLE),
    ...flattenCatalogue(VENUE_SMART_FLOOR_BUNDLE),
    ...flattenCatalogue(VENUE_SMART_CAMERAS_BUNDLE),
  },
  server: {},
});
