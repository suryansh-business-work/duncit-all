import { createTranslator, flattenCatalogue, PARTNERS_BUNDLE, SHELL_BUNDLE, VENUE_FOOD_OWNER_BUNDLE } from '@duncit/i18n';

/** The shipped English, so a rule's test reads the message an owner reads. */
export const t = createTranslator({
  locale: 'en-IN',
  fallback: { ...flattenCatalogue(SHELL_BUNDLE), ...flattenCatalogue(PARTNERS_BUNDLE), ...flattenCatalogue(VENUE_FOOD_OWNER_BUNDLE) },
}).t;
