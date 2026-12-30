import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { createTranslator, noteReads, resolveLocale, type FlatCatalogue, type Locale } from '@duncit/i18n';
import { LocaleContext } from './context';
import { PUBLIC_LOCALES } from './queries';
import { persistLocale, storedLocale } from './storage';
import { useServerCatalogue } from './useServerCatalogue';

interface ProviderProps {
  /** The surface's bundled fallback catalogue — renders before/without the API. */
  fallback: FlatCatalogue;
  /** The signed-in user's saved language; wins over any local choice. */
  userLocale?: string | null;
  /** Persist the choice server-side (wire to the setMyLocale mutation). */
  onLocaleChange?: (code: string) => void;
  /**
   * Told every key a component looks up. A server render uses it to send the
   * page only the copy it drew, not the whole catalogue.
   */
  onKeyRead?: (key: string) => void;
  children: React.ReactNode;
}

/**
 * Localization for a React surface.
 *
 * Locale precedence: the signed-in user's saved language, then a local choice,
 * then the device language, then the platform default. Text precedence is the
 * translator's: server text -> default locale -> the surface's bundled fallback
 * -> the key. So a screen renders real copy offline and before the API answers.
 */
export function LocaleProvider({
  fallback,
  userLocale,
  onLocaleChange,
  onKeyRead,
  children,
}: Readonly<ProviderProps>) {
  const [override, setOverride] = useState<string | null>(null);
  const { data: localeData } = useQuery<any>(PUBLIC_LOCALES, { fetchPolicy: 'cache-first' });
  const locales: Locale[] = useMemo(() => localeData?.publicLocales ?? [], [localeData]);

  const deviceLocale =
    globalThis.navigator === undefined ? null : globalThis.navigator.language;
  const requested = override ?? userLocale ?? storedLocale() ?? deviceLocale;
  const active = resolveLocale(requested, locales);
  const code = active?.code ?? 'en-IN';

  // Nothing to fetch until the platform has told us which locales exist.
  const { server, noteKey } = useServerCatalogue(fallback, code, locales.length === 0);

  const translator = useMemo(
    () => createTranslator({ locale: code, isRtl: active?.is_rtl === true, fallback, server }),
    [code, active?.is_rtl, fallback, server],
  );
  const lookups = useMemo(
    () =>
      noteReads(translator, (key) => {
        noteKey(key);
        onKeyRead?.(key);
      }),
    [translator, noteKey, onKeyRead],
  );

  // Tell the DOCUMENT what language it is in. `dir` is what actually flips the
  // layout for a right-to-left locale — an admin can mark a locale RTL, and
  // without this nothing would happen — and `lang` is what screen readers and
  // hyphenation read. Guarded for non-DOM hosts (SSR, tests).
  useEffect(() => {
    const root = globalThis.document?.documentElement;
    if (!root) return;
    root.dir = translator.isRtl ? 'rtl' : 'ltr';
    root.lang = translator.locale;
  }, [translator.isRtl, translator.locale]);

  const setLocale = useCallback(
    (next: string) => {
      setOverride(next);
      persistLocale(next);
      onLocaleChange?.(next);
    },
    [onLocaleChange],
  );

  const value = useMemo(
    () => ({
      t: lookups.t,
      has: lookups.has,
      locale: translator.locale,
      isRtl: translator.isRtl,
      locales,
      setLocale,
    }),
    [lookups, translator, locales, setLocale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
