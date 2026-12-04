import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from '@react-navigation/native';
import { useThemeName } from 'tamagui';
import type { ConsoleMode } from '@duncit/theme/mode-colors';
import type { ThemeAccent } from '@duncit/auth-tokens';

import { RADII } from '@/constants/design';
import { crmTheme } from '../../tamagui.config';
import { DEFAULT_CRM_THEME, accentOf, parseCrmThemeName } from '@/theme/colorThemes';

/**
 * The navigation chrome: the app bar in the colour theme's accent (white title
 * and icons — white on every accent fill clears 4.5:1 in both modes), and a tab
 * bar on the surface colour whose current tab's icon sits in a soft accent pill. The active
 * tab's colour is checked against that pill, not just the bar (see chrome.test).
 */
export function consoleChrome(
  mode: ConsoleMode,
  accent: ThemeAccent = accentOf(DEFAULT_CRM_THEME, mode),
) {
  const t = crmTheme(mode, accent);
  const header = {
    headerStyle: { backgroundColor: t.primary },
    headerTintColor: t.onPrimary,
    headerTitleStyle: { fontWeight: '700' as const, color: t.onPrimary },
  };
  return {
    /** Native-stack screens: their header takes a background colour only. */
    stackHeader: { ...header, headerShadowVisible: false },
    /** The tabs' header: the same red bar, flat. */
    tabsHeader: {
      ...header,
      headerStyle: { ...header.headerStyle, elevation: 0, shadowOpacity: 0, borderBottomWidth: 0 },
    },
    /**
     * Material 3's navigation bar: the current tab's ICON sits in a soft red
     * pill (`tabIndicator`), its label underneath; the item itself is never
     * filled, so nothing is clipped against the bar's edge.
     */
    tabBar: {
      tabBarActiveTintColor: t.onPrimarySoft,
      tabBarInactiveTintColor: t.muted,
      tabBarLabelStyle: { fontWeight: '600' as const, fontSize: 12, marginTop: 4 },
      tabBarIconStyle: { width: TAB_INDICATOR.width, height: TAB_INDICATOR.height },
      tabBarStyle: {
        backgroundColor: t.surface,
        borderTopColor: t.borderColor,
        borderTopWidth: 1,
      },
    },
    tabIndicator: t.primarySoft,
  };
}

/** The pill behind the current tab's icon (Material 3: 64 × 32; a little narrower for five tabs). */
export const TAB_INDICATOR = { width: 56, height: 32, radius: RADII.pill } as const;

/** The bar's own height above the system navigation bar: indicator, label and breathing room. */
export const TAB_BAR_HEIGHT = 72;

/** Room the bar leaves above and below its items, inside TAB_BAR_HEIGHT. */
export const TAB_BAR_PADDING = 8;

/**
 * The current tab's icon and label colour: the theme's colour for content on
 * the soft red pill behind it (the accent text colour falls under 4.5:1 there).
 */
export function activeTabInk(
  mode: ConsoleMode,
  accent: ThemeAccent = accentOf(DEFAULT_CRM_THEME, mode),
): string {
  return crmTheme(mode, accent).onPrimarySoft;
}

/**
 * React Navigation's own theme in the mode's colours. Without it the navigator
 * paints its light default page behind every screen, so a dark screen showed a
 * light ground around its cards.
 */
export function navigationTheme(
  mode: ConsoleMode,
  accent: ThemeAccent = accentOf(DEFAULT_CRM_THEME, mode),
): NavigationTheme {
  const t = crmTheme(mode, accent);
  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  return {
    ...base,
    colors: {
      primary: t.accentText,
      background: t.background,
      card: t.surface,
      text: t.color,
      border: t.borderColor,
      notification: t.danger,
    },
  };
}

const CHROME = new Map<string, ReturnType<typeof consoleChrome>>();

/** The chrome for a Tamagui theme name (`dark_ocean`), built once per name. */
export function chromeFor(themeName: string) {
  const { mode, id } = parseCrmThemeName(themeName);
  const key = `${mode}_${id}`;
  let chrome = CHROME.get(key);
  if (!chrome) {
    chrome = consoleChrome(mode, accentOf(id, mode));
    CHROME.set(key, chrome);
  }
  return chrome;
}

/** The chrome for the theme the navigator renders in: its mode and colour theme. */
export function useConsoleChrome() {
  return chromeFor(String(useThemeName()));
}
