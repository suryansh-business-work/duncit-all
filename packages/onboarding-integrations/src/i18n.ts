import { createBundleTranslation, createTranslator, flattenCatalogue, ONBOARDING_INTEGRATIONS_BUNDLE } from '@duncit/app-settings';

/**
 * This package's local fallback copy. It lives in @duncit/i18n so Admin ›
 * Localization can translate every key; the server's copy wins when it has one.
 */
export const ONBOARDING_INTEGRATIONS_FALLBACK_FLAT = flattenCatalogue(ONBOARDING_INTEGRATIONS_BUNDLE);

/**
 * Translate inside the workspace. The bundle is layered over the host
 * portal's, because neither the Onboarding nor the Developers bundle knows
 * `onboardingIntegrations.*`.
 */
export const useTranslation = createBundleTranslation(ONBOARDING_INTEGRATIONS_BUNDLE);

/** The `t` a component or a schema factory in this package receives. */
export type Translate = ReturnType<typeof useTranslation>['t'];

/** A provider-free translator over the bundled copy, for code outside the React tree. */
export const fallbackT: Translate = createTranslator({ locale: 'en-IN', fallback: ONBOARDING_INTEGRATIONS_FALLBACK_FLAT }).t;
