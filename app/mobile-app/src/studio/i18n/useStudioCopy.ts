import { useMemo } from 'react';

import { useTranslation } from '@/hooks/useTranslation';
import { studioFallback } from './studioFallback';

type TranslateOptions = Parameters<ReturnType<typeof useTranslation>['t']>[1];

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
