import { createBundleTranslation, createTranslator, flattenCatalogue, STRATEGIC_BUNDLE } from '@duncit/app-settings';

/**
 * This package's local fallback copy. It lives in @duncit/i18n so Admin ›
 * Localization can translate every key; the server's copy wins when it has one.
 */
export const STRATEGIC_FALLBACK_FLAT = flattenCatalogue(STRATEGIC_BUNDLE);

/** Translate inside the package: the bundle is layered over the host portal's, which does not know `strategic.*`. */
export const useTranslation = createBundleTranslation(STRATEGIC_BUNDLE);

export type Translate = ReturnType<typeof useTranslation>['t'];

/** A provider-free translator over the bundled copy, for code outside the React tree. */
export const fallbackT: Translate = createTranslator({ locale: 'en-IN', fallback: STRATEGIC_FALLBACK_FLAT }).t;
