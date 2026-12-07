import { useMemo } from 'react';
import { VENUE_APP_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';

import { useTranslation } from '@/hooks/useTranslation';

type TranslateOptions = Parameters<ReturnType<typeof useTranslation>['t']>[1];

/** This app's own words, the fallback for a `venueApp.*` key the server has not sent. */
const venueFallback = createTranslator({
  locale: 'en',
  isRtl: false,
  fallback: flattenCatalogue(VENUE_APP_BUNDLE),
  server: {},
});

/**
 * The member app's translator (server catalogue → bundled fallback → key),
 * with one more fallback step for Venue Studio's own `venueApp.*` keys, which
 * the member app does not bundle. Server-first stays true: a key the server
 * sends always wins, because the member translator answers it first.
 */
export function useVenueCopy() {
  const translator = useTranslation();
  return useMemo(() => {
    const t = (key: string, options?: TranslateOptions): string => {
      const text = translator.t(key, options);
      return text === key ? venueFallback.t(key, options) : text;
    };
    return { ...translator, t };
  }, [translator]);
}
