import { STUDIO_APP_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';

/** This app's own words, the fallback for a `studioApp.*` key the server has not sent. */
export const studioFallback = createTranslator({
  locale: 'en',
  isRtl: false,
  fallback: flattenCatalogue(STUDIO_APP_BUNDLE),
  server: {},
});
