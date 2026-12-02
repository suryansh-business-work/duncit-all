/**
 * Sidebar → Appearance: the colour theme and the light/dark mode a person sees.
 *
 * The palettes themselves live in `@duncit/auth-tokens` (`colorThemes`); this
 * file only decides WHICH one applies, so mWeb, the member app and the CRM app
 * resolve a saved choice the same way. Admin → Branding sets the defaults and
 * which themes are offered; a saved choice that is no longer offered falls back
 * to the default instead of painting a theme the admin switched off.
 *
 * Generic over the palette shape so this package stays dependency-free.
 */

/** What a person picks: a fixed mode, or follow the device. */
export type ColorModePreference = 'light' | 'dark' | 'system';

/** The mode actually painted. */
export type ColorScheme = 'light' | 'dark';

/** The Branding fields that steer the picker — the `branding` query answers these. */
export interface ColorThemeBranding {
  /** A theme id from the catalogue; blank or unknown = the bundled default. */
  default_color_theme?: string | null;
  /** `LIGHT`, `DARK` or `SYSTEM`; blank or unknown = the bundled default. */
  default_color_mode?: string | null;
  /** The ids offered in the picker, in catalogue order; empty = every theme. */
  enabled_color_themes?: readonly string[] | null;
}

const MODES: readonly ColorModePreference[] = ['light', 'dark', 'system'];

export function isColorModePreference(value: unknown): value is ColorModePreference {
  return typeof value === 'string' && (MODES as readonly string[]).includes(value);
}

/**
 * The theme ids offered, in catalogue order. The bundled default is always kept
 * so the picker can never be emptied by a bad admin list.
 */
export function availableColorThemes(
  catalogue: readonly string[],
  fallbackId: string,
  branding?: ColorThemeBranding | null,
): string[] {
  const enabled = branding?.enabled_color_themes?.filter((id) => catalogue.includes(id)) ?? [];
  if (enabled.length === 0) return [...catalogue];
  return catalogue.filter((id) => id === fallbackId || enabled.includes(id));
}

/** The theme someone sees before choosing: the admin's pick when it is offered, else the bundled one. */
export function defaultColorTheme(
  catalogue: readonly string[],
  fallbackId: string,
  branding?: ColorThemeBranding | null,
): string {
  const offered = availableColorThemes(catalogue, fallbackId, branding);
  const chosen = branding?.default_color_theme?.trim();
  return chosen && offered.includes(chosen) ? chosen : fallbackId;
}

/** The mode someone sees before choosing: the admin's pick, else the bundled one. */
export function defaultColorMode(
  fallback: ColorModePreference,
  branding?: ColorThemeBranding | null,
): ColorModePreference {
  const chosen = branding?.default_color_mode?.trim().toLowerCase();
  return isColorModePreference(chosen) ? chosen : fallback;
}

/** A saved theme id when it is still offered, else the default. */
export function resolveColorThemeId(
  saved: string | null | undefined,
  catalogue: readonly string[],
  fallbackId: string,
  branding?: ColorThemeBranding | null,
): string {
  const offered = availableColorThemes(catalogue, fallbackId, branding);
  return saved && offered.includes(saved) ? saved : defaultColorTheme(catalogue, fallbackId, branding);
}

/** A saved mode when it is a known one, else the default. */
export function resolveColorModePreference(
  saved: string | null | undefined,
  fallback: ColorModePreference,
  branding?: ColorThemeBranding | null,
): ColorModePreference {
  return isColorModePreference(saved) ? saved : defaultColorMode(fallback, branding);
}

/** The mode to paint. `system` follows the device, and light when the device says nothing. */
export function resolveColorScheme(
  preference: ColorModePreference,
  deviceScheme?: string | null,
): ColorScheme {
  if (preference === 'system') return deviceScheme === 'dark' ? 'dark' : 'light';
  return preference;
}

/** The four accent steps console-styled surfaces (the CRM app and portal) theme from. */
export interface ColorThemeAccent {
  light: string;
  main: string;
  hover: string;
  active: string;
}

/**
 * A theme by id, or the fallback theme. Both missing is a programming error
 * (a caller passed a fallback that is not in its own catalogue), never a
 * person's mistake, so it throws a code for the logs rather than copy.
 */
function pickColorTheme<T>(themes: Readonly<Record<string, T>>, id: string, fallbackId: string): T {
  const theme = themes[id] ?? themes[fallbackId];
  if (!theme) throw new RangeError(`COLOR_THEME_MISSING:${fallbackId}`);
  return theme;
}

/** The slice of a catalogue theme `colorThemeAccent` reads. */
interface AccentSource {
  accent: ColorThemeAccent;
  dark: { primary: string; primaryHover: string; primaryActive: string };
}

/**
 * A theme's accent for a mode; an unknown id gives the fallback theme's. Dark
 * mode takes the theme's dark-mode fill, which still carries white text at
 * 4.5:1 and stands 3:1 off a dark page — the light fill of a deep theme
 * (Violet, Indigo) would sink into it.
 */
export function colorThemeAccent(
  themes: Readonly<Record<string, AccentSource>>,
  id: string,
  fallbackId: string,
  mode: ColorScheme = 'light',
): ColorThemeAccent {
  const theme = pickColorTheme(themes, id, fallbackId);
  if (mode === 'light') return theme.accent;
  const { primary, primaryHover, primaryActive } = theme.dark;
  return { light: theme.accent.light, main: primary, hover: primaryHover, active: primaryActive };
}

/** A theme's light + dark pair, or the fallback theme's when the id is unknown. */
export function colorThemePalettes<T>(
  themes: Readonly<Record<string, { light: T; dark: T }>>,
  id: string,
  fallbackId: string,
): { light: T; dark: T } {
  const theme = pickColorTheme(themes, id, fallbackId);
  return { light: theme.light, dark: theme.dark };
}
