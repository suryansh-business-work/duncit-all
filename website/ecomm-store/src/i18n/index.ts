import { useTranslation } from '@duncit/app-settings';
import { CAPTCHA_BUNDLE, ECOMM_STORE_BUNDLE, ONBOARDING_MEETING_BUNDLE, flattenCatalogue, mergeCatalogues } from '@duncit/i18n';

/**
 * The storefront's bundled copy: its own `ecommStore` namespace plus the shared
 * captcha words its newsletter form shows and the onboarding-meeting role cards
 * every Duncit website draws. Renders before (and without) the Localization API.
 */
export const STORE_FALLBACK = mergeCatalogues(
  flattenCatalogue(ECOMM_STORE_BUNDLE),
  // Disjoint namespaces, so one flatten covers both.
  flattenCatalogue({ ...CAPTCHA_BUNDLE, ...ONBOARDING_MEETING_BUNDLE }),
);

/** `t()` for the store, with the bundle supplied for provider-less renders. */
export function useStoreT() {
  return useTranslation(STORE_FALLBACK);
}
