import { createBundleTranslation, createTranslator, flattenCatalogue, NOTETAKER_BUNDLE } from '@duncit/app-settings';

/**
 * Translate inside the package: `notetaker.*` is layered over the host portal's
 * copy, which does not ship it. The server's copy wins when it has one; the
 * bundle lives in @duncit/i18n so Admin › Localization can translate every key.
 */
export const useTranslation = createBundleTranslation(NOTETAKER_BUNDLE);

export type Translate = ReturnType<typeof useTranslation>['t'];

/** A provider-free translator over the bundled copy, for code outside the React tree (demos, tests). */
export const notetakerFallbackT: Translate = createTranslator({ locale: 'en-IN', fallback: flattenCatalogue(NOTETAKER_BUNDLE) }).t;
