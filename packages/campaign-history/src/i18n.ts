import { CAMPAIGN_HISTORY_BUNDLE, createBundleTranslation } from '@duncit/app-settings';

/**
 * Translate inside this package. Its copy (`campaignHistory.*`) is layered under the host
 * surface's, so it reads right in a console that has not loaded the bundle and in a test with
 * no LocaleProvider, and a translation the server sends still wins.
 */
export const useTranslation = createBundleTranslation(CAMPAIGN_HISTORY_BUNDLE);

/** The `t` a component in this package receives. */
export type Translate = ReturnType<typeof useTranslation>['t'];
