import { useMemo } from 'react';
import { STUDIO_APP_BUNDLE, createTranslator, flattenCatalogue } from '@duncit/i18n';

import { useTranslation } from '@/hooks/useTranslation';

type TranslateOptions = Parameters<ReturnType<typeof useTranslation>['t']>[1];

/** This app's own words, the fallback for a `studioApp.*` key the server has not sent. */
const studioFallback = createTranslator({
  locale: 'en',
  isRtl: false,
  fallback: flattenCatalogue(STUDIO_APP_BUNDLE),
  server: {},
});

/**
 * The member app's translator (server catalogue → bundled fallback → key),
 * with one more fallback step for the studio apps' own `studioApp.*` keys,
 * which the member app does not bundle. Server-first stays true: a key the
 * server sends always wins, because the member translator answers it first.
 */
export function useStudioCopy() {
  const translator = useTranslation();
  return useMemo(() => {
    const t = (key: string, options?: TranslateOptions): string => {
      const text = translator.t(key, options);
      return text === key ? studioFallback.t(key, options) : text;
    };
    return { ...translator, t };
  }, [translator]);
}
