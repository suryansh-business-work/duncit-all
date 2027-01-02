import { createTheme, type Theme } from '@mui/material/styles';
import { dark, light } from '@duncit/auth-tokens';
import { focusVisibleGlobalCss, reducedMotionGlobalCss, withPress } from '@duncit/buttons';

import { STORE_PALETTES, STORE_TOKENS as T, storeCssVars, type StoreColorMode, type StorePalette } from './tokens';

/** Figtree for the words, Bricolage Grotesque for the headings; both self-hosted in `fonts.css`. */
const FONT_STACK = '"Figtree Store", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';
const HEADING_STACK = `"Bricolage Store", ${FONT_STACK}`;
/** The readable-font preference swaps in the platform's own UI face. */
const SYSTEM_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';

/** The shopper's accessibility choices that change how the theme paints. */
export interface StoreThemePrefs {
  /** 1 = the default size; the html font size scales every rem. */
  textScale: number;
  underlineLinks: boolean;
  reduceMotion: boolean;
  readableFont: boolean;
}

export const DEFAULT_THEME_PREFS: StoreThemePrefs = { textScale: 1, underlineLinks: false, reduceMotion: false, readableFont: false };

const DESKTOP = '@media (min-width:900px)';

/** A heading's size on a phone and, from the desktop layout up, on a wide screen (rem, so the text-size choice scales it). */
const headingSize = (phone: string, desktop: string) => ({ fontSize: phone, [DESKTOP]: { fontSize: desktop } });

/** Kill every transition and animation, as the OS-level reduced-motion query does. */
const FORCED_STILL = {
  '*, *::before, *::after': {
    animationDuration: '0.01ms !important',
    animationIterationCount: '1 !important',
    transitionDuration: '0.01ms !important',
    scrollBehavior: 'auto !important',
  },
} as const;

/**
 * The store's MUI theme for one colour mode and palette (the house palette, or
 * an occasion's look laid over it). `primary` is the call-to-action fill, which
 * always carries white text; red is kept for offers, the wordmark and the cart
 * count.
 * The `--store-*` variables `STORE_TOKENS` reads are declared on `:root`.
 */
export function buildStoreTheme(
  mode: StoreColorMode,
  palette: StorePalette = STORE_PALETTES[mode],
  prefs: StoreThemePrefs = DEFAULT_THEME_PREFS,
): Theme {
  const modeColors = mode === 'dark' ? dark : light;
  const C = palette;
  const fontFamily = prefs.readableFont ? SYSTEM_STACK : FONT_STACK;
  const heading = { fontFamily: prefs.readableFont ? SYSTEM_STACK : HEADING_STACK, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.1, textWrap: 'balance' } as const;
  return createTheme({
    palette: {
      mode,
      primary: { main: C.cta, dark: C.ctaActive, contrastText: C.onBrand },
      secondary: { main: modeColors.accent, contrastText: modeColors.onAccent },
      success: { main: modeColors.success, contrastText: modeColors.onSemantic },
      warning: { main: modeColors.warning, contrastText: modeColors.onSemantic },
      error: { main: modeColors.error, contrastText: modeColors.onSemantic },
      info: { main: modeColors.info, contrastText: modeColors.onSemantic },
      background: { default: C.page, paper: C.surface },
      text: { primary: C.ink, secondary: C.muted },
      divider: C.border,
    },
    shape: { borderRadius: 8 },
    typography: {
      fontFamily,
      h1: { ...heading, ...headingSize('2.375rem', '3.5rem') },
      h2: { ...heading, ...headingSize('1.375rem', '2rem') },
      h3: { ...heading, ...headingSize('1.25rem', '1.5rem'), lineHeight: 1.15 },
      h4: { fontWeight: 600, fontSize: '1.0625rem', lineHeight: 1.35 },
      h5: { fontWeight: 600, fontSize: '1rem' },
      h6: { fontWeight: 600, fontSize: '0.95rem' },
      overline: { fontWeight: 600, fontSize: '0.9375rem', letterSpacing: 0, lineHeight: 1.6, textTransform: 'none' },
      button: { fontWeight: 700, fontSize: '0.9375rem', textTransform: 'none', letterSpacing: 0 },
    },
    components: withPress({
      MuiCssBaseline: {
        styleOverrides: {
          ':root': storeCssVars(C),
          html: { fontSize: `${prefs.textScale * 100}%` },
          body: { backgroundColor: C.page, overflowWrap: 'break-word', WebkitFontSmoothing: 'antialiased' },
          ...(prefs.underlineLinks ? { a: { textDecoration: 'underline !important' } } : {}),
          ...focusVisibleGlobalCss(C.ink),
          ...reducedMotionGlobalCss,
          ...(prefs.reduceMotion ? FORCED_STILL : {}),
          '@media (pointer: coarse)': {
            'button, a[role="button"], [role="button"]': { minHeight: 44 },
          },
        },
      },
      MuiTypography: {
        // `color="text.secondary"` names a palette path, which Typography alone does not resolve.
        variants: [{ props: { color: 'text.secondary' }, style: ({ theme }: { theme: Theme }) => ({ color: theme.palette.text.secondary }) }],
      },
      MuiButton: {
        styleOverrides: {
          root: { borderRadius: T.radius.pill, paddingInline: 22, minHeight: 44, whiteSpace: 'nowrap', boxShadow: 'none', '&:hover, &:active': { boxShadow: 'none' } },
          sizeLarge: { paddingInline: 28, minHeight: 52 },
          outlined: { borderColor: C.ink, color: C.ink, backgroundColor: C.surface },
        },
        // The dark look's red is a fill, too dim for words on a dark panel.
        variants: [{ props: { variant: 'text', color: 'primary' }, style: { color: C.ink } }],
      },
      MuiToggleButton: {
        styleOverrides: { root: { borderRadius: T.radius.pill, textTransform: 'none', fontWeight: 500, fontSize: '1rem' } },
      },
      MuiChip: {
        styleOverrides: { root: { borderRadius: T.radius.pill, fontWeight: 500 } },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: { borderRadius: T.radius.control, backgroundColor: C.surface, minHeight: 52 },
          input: { '&::placeholder': { color: C.subtle, opacity: 1 } },
          // The label sits above the field, so its frame runs unbroken.
          notchedOutline: { borderColor: C.inputBorder, top: 0, '& legend': { display: 'none' } },
        },
      },
      MuiInputLabel: {
        defaultProps: { shrink: true },
        styleOverrides: {
          root: {
            position: 'static',
            transform: 'none',
            maxWidth: '100%',
            marginBottom: 8,
            fontSize: '0.9375rem',
            fontWeight: 600,
            lineHeight: 1.5,
            whiteSpace: 'normal',
            color: C.ink,
            '&.Mui-focused': { color: C.ink },
          },
        },
      },
      MuiLink: {
        defaultProps: { color: 'inherit', underline: prefs.underlineLinks ? 'always' : 'hover' },
        // A link inside running text is told apart by its line, never by colour alone.
        styleOverrides: { root: { 'p &, .MuiAlert-message &': { textDecoration: 'underline' } } },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: { rounded: { borderRadius: T.radius.card } },
      },
      MuiCard: {
        styleOverrides: { root: { borderRadius: T.radius.card, boxShadow: C.shadow } },
      },
      MuiDialog: {
        styleOverrides: { paper: { borderRadius: T.radius.card } },
      },
    }, { ink: C.ink, accent: C.ink }),
  });
}
