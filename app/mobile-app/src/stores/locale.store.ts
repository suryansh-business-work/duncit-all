import { create } from 'zustand';
import type { ResultOf } from '@graphql-typed-document-node/core';
import { createCatalogueLoader, resolveLocale, type Locale } from '@duncit/i18n';
import { logs } from '@duncit/logs';

import {
  MobileNamespaceTranslationsDocument,
  PublicLocalesDocument,
  PublicTranslationsDocument,
} from '@/graphql/localization';
import { NATIVE_FALLBACK_FLAT } from '@/i18n/fallback';
import { graphqlRequest } from '@/services/graphql.client';
import { getItem, setItem } from '@/services/secure-storage';

type LocalesData = ResultOf<typeof PublicLocalesDocument>;
type TranslationsData = ResultOf<typeof PublicTranslationsDocument>;
type NamespaceData = ResultOf<typeof MobileNamespaceTranslationsDocument>;

const STORAGE_KEY = 'duncit_locale';

interface LocaleState {
  locales: Locale[];
  /** Flat server catalogue for the active locale. */
  catalogue: Record<string, string>;
  /** The locale actually in use, once resolved against what the platform offers. */
  locale: string;
  isRtl: boolean;
  hydrated: boolean;
  /**
   * The account language the last hydrate ran with — `null` when it ran
   * before `me` resolved. Lives here rather than in the hook so N components
   * calling useTranslation cause ONE hydrate, not N.
   */
  appliedUserLocale: string | null;
  /** Restore the saved choice, then load locales + catalogue. */
  hydrate: (userLocale?: string | null) => Promise<void>;
  /** Switch language: persists locally and reloads the catalogue. */
  setLocale: (code: string) => Promise<void>;
}

const DEFAULT_LOCALE = 'en-IN';

/** The server's text for the namespaces the app draws, and any other read later. */
const catalogueLoader = createCatalogueLoader({
  fallback: NATIVE_FALLBACK_FLAT,
  source: {
    some: async (locale, namespaces) => {
      const data: NamespaceData = await graphqlRequest(MobileNamespaceTranslationsDocument, {
        locale,
        namespaces,
      });
      return data.publicTranslations;
    },
    whole: async (locale) => {
      const data: TranslationsData = await graphqlRequest(PublicTranslationsDocument, { locale });
      return data.publicTranslations;
    },
  },
  onMore: (locale, rows) => {
    const state = useLocaleStore.getState();
    if (state.locale === locale) {
      useLocaleStore.setState({ catalogue: { ...state.catalogue, ...rows } });
    }
  },
  onError: (error) => logs.mobileApp.warn('i18n', 'namespace-load', { error }),
});

/** Told each key the app reads, so copy outside the fallback is fetched too. */
export const noteTranslationKey = catalogueLoader.noteKey;

/**
 * The app's language. Kept in a store rather than React context so plain
 * helpers can translate too — the same reason app-formatter reads its settings
 * from a store.
 *
 * Precedence: the signed-in user's saved language, then the choice persisted on
 * this device, then the platform default. The server write is done by the
 * caller (the switcher), so this store never depends on being authenticated.
 */
export const useLocaleStore = create<LocaleState>((set, get) => {
  const loadCatalogue = async (code: string) => {
    try {
      set({ catalogue: await catalogueLoader.load(code) });
    } catch {
      // Offline or the API is down — the bundled fallback still renders.
      set({ catalogue: {} });
    }
  };

  const runHydrate = async (userLocale: string | null) => {
    let stored: string | null = null;
    try {
      stored = await getItem(STORAGE_KEY);
    } catch {
      stored = null;
    }

    let locales: Locale[] = [];
    try {
      const data: LocalesData = await graphqlRequest(PublicLocalesDocument);
      // A REQUEST THAT SUCCEEDS can still omit the field — an older server, or
      // a partial response with errors. That never reaches the catch, so it
      // would crash the app on the very first screen that translates.
      locales = data.publicLocales ?? [];
    } catch {
      locales = [];
    }

    const active = resolveLocale(userLocale ?? stored, locales);
    const code = active?.code ?? DEFAULT_LOCALE;
    set({
      locales,
      locale: code,
      isRtl: active?.is_rtl === true,
      hydrated: true,
      appliedUserLocale: userLocale,
    });
    if (locales.length > 0) await loadCatalogue(code);
  };

  /**
   * Every component using useTranslation asks for a hydrate when it mounts, and
   * a screen's worth of them mount before the first answer lands — `hydrated`
   * cannot guard that window. Without this, opening the app sent the locales
   * and catalogue requests once PER COMPONENT. A call for the same account
   * language joins the one already in flight.
   */
  let inFlight: { userLocale: string | null; done: Promise<void> } | null = null;

  return {
    locales: [],
    catalogue: {},
    locale: DEFAULT_LOCALE,
    isRtl: false,
    hydrated: false,
    appliedUserLocale: null,

    hydrate: (userLocale = null) => {
      if (inFlight?.userLocale === userLocale) return inFlight.done;
      const done = runHydrate(userLocale).finally(() => {
        if (inFlight?.done === done) inFlight = null;
      });
      inFlight = { userLocale, done };
      return done;
    },

    setLocale: async (code) => {
      const active = resolveLocale(code, get().locales);
      const next = active?.code ?? code;
      set({ locale: next, isRtl: active?.is_rtl === true });
      try {
        await setItem(STORAGE_KEY, next);
      } catch {
        // A failed write only costs the choice on next launch.
      }
      await loadCatalogue(next);
    },
  };
});
