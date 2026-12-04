import { create } from 'zustand';
import { fireAndForget, logs } from '@duncit/logs';
import { colorThemeDefaults } from '@duncit/auth-tokens';
import {
  isColorModePreference,
  resolveColorModePreference,
  resolveColorScheme,
  resolveColorThemeId,
  type ColorModePreference,
} from '@duncit/utils';

import { readValue, removeValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';
import { CRM_THEME_IDS, DEFAULT_CRM_THEME } from '@/theme/colorThemes';

export type ColorMode = 'light' | 'dark';

interface AppearanceState {
  /** The person's mode; null = nothing saved yet, so the app opens on the default (dark). */
  mode: ColorModePreference | null;
  /** The person's colour theme; null = the default (Violet). */
  colorTheme: string | null;
  hydrate: () => Promise<void>;
  /** Flip from the mode on screen now, and remember it — the portal's light/dark switch. */
  toggle: (current: ColorMode) => void;
  /** Settings › Appearance: light, dark or follow the phone; null forgets the choice. */
  choose: (mode: ColorModePreference | null) => void;
  /** Settings › Appearance: a colour theme id. */
  chooseTheme: (id: string) => void;
}

const save = (
  key: typeof STORAGE_KEYS.colorMode | typeof STORAGE_KEYS.colorTheme,
  value: string | null,
) =>
  fireAndForget(
    value ? writeValue(key, value) : removeValue(key),
    logs.crmApp,
    'crm-app/appearance',
    'save',
  );

export const useAppearanceStore = create<AppearanceState>((set, get) => ({
  mode: null,
  colorTheme: null,
  hydrate: async () => {
    const [savedMode, savedTheme] = await Promise.all([
      readValue(STORAGE_KEYS.colorMode),
      readValue(STORAGE_KEYS.colorTheme),
    ]);
    set({ mode: isColorModePreference(savedMode) ? savedMode : null, colorTheme: savedTheme });
  },
  toggle: (current) => get().choose(current === 'dark' ? 'light' : 'dark'),
  choose: (mode) => {
    set({ mode });
    save(STORAGE_KEYS.colorMode, mode);
  },
  chooseTheme: (id) => {
    set({ colorTheme: id });
    save(STORAGE_KEYS.colorTheme, id);
  },
}));

/** The mode the app shows: the saved choice ("system" = the phone's), else dark. */
export const resolveColorMode = (
  saved: ColorModePreference | null,
  system: string | null | undefined,
): ColorMode =>
  resolveColorScheme(resolveColorModePreference(saved, colorThemeDefaults.mode), system);

/** The colour theme the app shows: the saved one while it still exists, else Violet. */
export const resolveCrmTheme = (saved: string | null): string =>
  resolveColorThemeId(saved, CRM_THEME_IDS, DEFAULT_CRM_THEME);
