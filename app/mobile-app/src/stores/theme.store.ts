import { create } from 'zustand';
import { logs } from '@duncit/logs';
import { colorThemeDefaults, colorThemes } from '@duncit/auth-tokens';
import {
  availableColorThemes,
  resolveColorModePreference,
  resolveColorScheme,
  resolveColorThemeId,
  type ColorModePreference,
  type ColorScheme,
  type ColorThemeBranding,
} from '@duncit/utils';

import {
  getColorThemePref,
  getThemePref,
  setColorThemePref,
  setThemePref,
  type ThemePref,
} from '@/services/theme';

const CATALOGUE = Object.keys(colorThemes);

/** What the choice is resolved from: the saved values, the device, Admin → Branding. */
interface ThemeInputs {
  savedMode: string | null;
  savedTheme: string | null;
  device: string | null;
  branding: ColorThemeBranding | null;
}

/** What the app paints from those inputs. */
interface ThemeResolved {
  /** The mode to paint before a festive look has its say. */
  scheme: ColorScheme;
  preference: ColorModePreference;
  themeId: string;
  /** The themes Sidebar → Appearance offers, in catalogue order. */
  themeIds: string[];
}

interface ThemeState extends ThemeInputs, ThemeResolved {
  hydrated: boolean;
  /** Restore the persisted mode and colour theme on launch. */
  hydrate: () => Promise<void>;
  /** Flip what is on screen into the other fixed mode and persist it. */
  toggle: () => void;
  setPreference: (preference: ThemePref) => void;
  setTheme: (id: string) => void;
  /** The device's own scheme, for "System". */
  syncDevice: (scheme: string | null | undefined) => void;
  /** Admin → Branding's defaults and offered themes. */
  syncBranding: (branding: ColorThemeBranding | null | undefined) => void;
}

const resolve = (inputs: ThemeInputs): ThemeResolved => {
  const preference = resolveColorModePreference(
    inputs.savedMode,
    colorThemeDefaults.mode,
    inputs.branding,
  );
  return {
    preference,
    scheme: resolveColorScheme(preference, inputs.device),
    themeId: resolveColorThemeId(
      inputs.savedTheme,
      CATALOGUE,
      colorThemeDefaults.theme,
      inputs.branding,
    ),
    themeIds: availableColorThemes(CATALOGUE, colorThemeDefaults.theme, inputs.branding),
  };
};

const INITIAL: ThemeInputs = { savedMode: null, savedTheme: null, device: null, branding: null };

const persistFailed = (what: string) => (error: unknown) =>
  logs.mobileApp.error('theme', what, { error });

/**
 * Sidebar → Appearance on the member app: the saved mode (light, dark or
 * follow the device) and colour theme, over Admin → Branding's defaults, over
 * the bundled ones (Violet, dark). Persisted in expo-secure-store. `scheme`,
 * `themeId` and the rest are re-resolved whenever an input changes, so a reader
 * never resolves anything itself. mWeb twin: hooks/useColorThemeChoice.
 */
export const useThemeStore = create<ThemeState>((set, get) => {
  /** Write some inputs and re-resolve everything from the result. */
  const update = (patch: Partial<ThemeInputs>) => {
    const { savedMode, savedTheme, device, branding } = { ...get(), ...patch };
    const inputs = { savedMode, savedTheme, device, branding };
    set({ ...inputs, ...resolve(inputs) });
  };

  return {
    ...INITIAL,
    ...resolve(INITIAL),
    hydrated: false,
    hydrate: async () => {
      const [savedMode, savedTheme] = await Promise.all([getThemePref(), getColorThemePref()]);
      update({ savedMode, savedTheme });
      set({ hydrated: true });
    },
    toggle: () => get().setPreference(get().scheme === 'dark' ? 'light' : 'dark'),
    setPreference: (preference) => {
      update({ savedMode: preference });
      setThemePref(preference).catch(persistFailed('persistPref'));
    },
    setTheme: (id) => {
      update({ savedTheme: id });
      setColorThemePref(id).catch(persistFailed('persistColorTheme'));
    },
    syncDevice: (scheme) => update({ device: scheme ?? null }),
    syncBranding: (branding) => update({ branding: branding ?? null }),
  };
});
