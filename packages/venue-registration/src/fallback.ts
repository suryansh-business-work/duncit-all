import { createTranslator, flattenCatalogue, NATIVE_STUDIO_SETUP_SLICE, VENUE_FOOD_OWNER_BUNDLE, type Translator } from '@duncit/i18n';

export type Translate = Translator['t'];

/**
 * The words the registration rules fall back to when a schema is built with no
 * React tree around it; the form itself always hands in the reader's `t`.
 */
export const fallbackT: Translate = createTranslator({
  locale: 'en-IN',
  fallback: { ...flattenCatalogue(NATIVE_STUDIO_SETUP_SLICE), ...flattenCatalogue(VENUE_FOOD_OWNER_BUNDLE) },
}).t;
