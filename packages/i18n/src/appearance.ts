/**
 * The words of Sidebar → Appearance, with every key written out once.
 *
 * The Shared Gates translation check only sees LITERAL `t('key')` strings, so a
 * key built from a theme id would leave the names "unrendered". mWeb, the member
 * app, the CRM app, the CRM portal and Admin → Branding all call these instead.
 */
export type AppearanceTranslate = (key: string) => string;

const THEME_NAMES: Record<string, (t: AppearanceTranslate) => string> = {
  violet: (t) => t('ui.colorTheme.violet'),
  duncitRed: (t) => t('ui.colorTheme.duncitRed'),
  coral: (t) => t('ui.colorTheme.coral'),
  saffron: (t) => t('ui.colorTheme.saffron'),
  emerald: (t) => t('ui.colorTheme.emerald'),
  teal: (t) => t('ui.colorTheme.teal'),
  ocean: (t) => t('ui.colorTheme.ocean'),
  indigo: (t) => t('ui.colorTheme.indigo'),
  berry: (t) => t('ui.colorTheme.berry'),
};

const MODE_NAMES: Record<string, (t: AppearanceTranslate) => string> = {
  light: (t) => t('ui.appearance.light'),
  dark: (t) => t('ui.appearance.dark'),
  system: (t) => t('ui.appearance.system'),
};

/**
 * A colour theme's name. A theme this bundle does not know yet (a server ahead
 * of the client) shows its id rather than a raw `ui.colorTheme.x` key.
 */
export function colorThemeName(t: AppearanceTranslate, id: string): string {
  return THEME_NAMES[id]?.(t) ?? id;
}

/** "Light", "Dark" or "System"; an unknown mode shows as given. */
export function colorModeName(t: AppearanceTranslate, mode: string): string {
  return MODE_NAMES[mode]?.(t) ?? mode;
}
