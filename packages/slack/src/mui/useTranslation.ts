import { useMemo } from 'react';
import {
  SLACK_ALERTS_BUNDLE,
  createTranslator,
  flattenCatalogue,
  useTranslation as useSharedTranslation,
} from '@duncit/app-settings';

/** The `slackAlerts.*` local fallback, held once in @duncit/i18n. */
export const SLACK_ALERTS_FALLBACK_FLAT = flattenCatalogue(SLACK_ALERTS_BUNDLE);

/**
 * Translate inside the Slack alert components.
 *
 * Inside a LocaleProvider the shared hook returns the PROVIDER's translator and
 * ignores the fallback handed to it, and no portal's own bundle knows
 * `slackAlerts.*`. So the provider answers first (an admin translation still
 * wins) and this package's bundle answers only keys the provider has never heard of.
 */
export function useTranslation() {
  const outer = useSharedTranslation(SLACK_ALERTS_FALLBACK_FLAT);

  return useMemo(() => {
    const local = createTranslator({ locale: outer.locale, fallback: SLACK_ALERTS_FALLBACK_FLAT });
    return {
      ...outer,
      has: (key: string) => outer.has(key) || local.has(key),
      t: (key: string, options?: Parameters<typeof outer.t>[1]) =>
        outer.has(key) ? outer.t(key, options) : local.t(key, options),
    };
  }, [outer]);
}
