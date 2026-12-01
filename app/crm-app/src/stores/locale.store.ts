import { create } from 'zustand';
import { logs } from '@duncit/logs';
import type { Locale } from '@duncit/i18n';

import { CrmAppLocalesDocument, CrmAppTranslationsDocument } from '@/graphql/localization';
import { gqlRequest } from '@/services/graphql.client';

interface LocaleState {
  locale: string;
  isRtl: boolean;
  /** Every active language, for the profile's language switcher; empty until the server answers. */
  locales: Locale[];
  /** The server's catalogue for `locale`; empty until it answers (the bundled copy shows meanwhile). */
  catalogue: Record<string, string>;
  /** Load the account's language (or the platform default) and its catalogue. */
  load: (preferred?: string | null) => Promise<void>;
  /** Show another of the active languages now; throws when its catalogue cannot be read. */
  setLocale: (code: string) => Promise<void>;
}

const FALLBACK_LOCALE = 'en-IN';

/** One language's catalogue from the server, by key. */
async function readCatalogue(locale: string): Promise<Record<string, string>> {
  const { publicTranslations } = await gqlRequest(
    CrmAppTranslationsDocument,
    { locale },
    { auth: false },
  );
  const catalogue: Record<string, string> = {};
  for (const row of publicTranslations) catalogue[row.key] = row.value;
  return catalogue;
}

/**
 * Server-first localisation (rule 24): the catalogue the server holds for the
 * reader's language, over the bundled fallback. A failed load keeps the
 * bundled copy on screen and is logged — never a blank or a key.
 */
export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: FALLBACK_LOCALE,
  isRtl: false,
  locales: [],
  catalogue: {},
  load: async (preferred) => {
    // Already showing it (the person just picked it on their profile).
    if (preferred === get().locale && get().locales.length > 0) return;
    try {
      const { publicLocales } = await gqlRequest(CrmAppLocalesDocument, undefined, { auth: false });
      const chosen =
        publicLocales.find((l) => l.code === preferred) ??
        publicLocales.find((l) => l.is_default) ??
        publicLocales[0];
      const locale = chosen?.code ?? FALLBACK_LOCALE;
      const catalogue = await readCatalogue(locale);
      set({ locale, isRtl: chosen?.is_rtl ?? false, locales: publicLocales, catalogue });
    } catch (error) {
      logs.crmApp.warn('crm-app', 'locale-load', {
        error,
        msg: 'Server translations unavailable; bundled copy in use',
      });
    }
  },
  setLocale: async (code) => {
    const chosen = get().locales.find((l) => l.code === code);
    if (!chosen || code === get().locale) return;
    const catalogue = await readCatalogue(code);
    set({ locale: code, isRtl: chosen.is_rtl ?? false, catalogue });
  },
}));
