import { createTheme, alpha } from '@mui/material/styles';
import type { PaletteMode } from '@mui/material';
import { brand, neutral, semantic, light, dark, layout, motion, radii, typography, type ModeColors } from '@duncit/auth-tokens';
import { focusVisibleGlobalCss, reducedMotionGlobalCss, withPress } from '@duncit/buttons';
import { EASE_STANDARD } from './theme/motion';

// Design-system tokens now come from the shared @duncit/auth-tokens package so
// the mobile app (NativeWind) and mWeb (MUI) draw from one source. Re-exported
// here under the same shape used across the app — no visual change.
export const tokens = { brand, neutral, semantic };

/**
 * Two palette entries beyond MUI's own — the same names `@duncit/theme` gives
 * the portals, so a package rendered on both can use them:
 * - `accent` — red TEXT: links, "See all", active tab, focus ring. 4.5:1 on every
 *   ground of the mode. `sx={{ color: 'accent.main' }}`.
 * - `brand` — the exact brand red #F82C2E, for decoration only (logo,
 *   illustration, large display type). Never body text, never a fill under text.
 * `primary.main` stays the call-to-action FILL, always under `primary.contrastText`.
 */
declare module '@mui/material/styles' {
  interface Palette {
    accent: { main: string; contrastText: string };
    brand: { main: string };
  }
  interface PaletteOptions {
    accent?: { main: string; contrastText: string };
    brand?: { main: string };
  }
}

// The single source of white used across contrastText/chip/button colours below
// — `light.surface` is `@duncit/auth-tokens`' canonical white, so this stays in
// lock-step with the token package instead of a repeated hex literal.
const WHITE = light.surface;

// mWeb's own corner-radius scale, layered on top of the shared `radii` bucket
// tokens: values that already exist upstream (base/surface/tooltip/pill/hairline)
// are re-read from `radii` so they can't drift; `dialog`/`input` are
// mWeb-specific steps the shared scale doesn't cover. `base` stays 16 because
// it is `shape.borderRadius` — every numeric `sx` radius is a multiplier of it,
// so moving it would silently rescale hundreds of call sites.
export const RADIUS = {
  base: radii.lg, // 16 — shape.borderRadius (the sx multiplier)
  surface: radii.xl, // 24 — Paper/Card/Accordion
  dialog: 28,
  input: 14, // OutlinedInput/Alert/ToggleButton/Menu/ListItemButton
  tooltip: radii.md, // 10
  pill: radii.pill, // 999 — Button/IconButton/Chip/LinearProgress
  hairline: radii.sm, // 8 — scrollbar thumb
} as const;
/** A 44px touch area round a control drawn smaller, without changing how it looks. */
const HIT_AREA = {
  '&::after': {
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: '100%',
    height: '100%',
    minWidth: layout.touchTargetIos,
    minHeight: layout.touchTargetIos,
    transform: 'translate(-50%, -50%)',
  },
} as const;
const SCROLLBAR_SIZE = 8;
// Outlined field block padding — medium (~52px, native FIELD_HEIGHT) and small.
const FIELD_PAD = 15;
const FIELD_PAD_SMALL = 8.5;

/**
 * The card look for surfaces drawn with a `Box`/`Stack` rather than `<Card>` —
 * the same radius, border and shadow the themed Card gets, read from CSS
 * variables the theme sets per mode. Spread it: `sx={{ ...SURFACE_SX, p: 2 }}`.
 * Native twin: components/SurfaceCard.
 */
export const SURFACE_SX = {
  bgcolor: 'background.paper',
  borderRadius: `${RADIUS.surface}px`,
  border: '1px solid var(--duncit-card-border)',
  boxShadow: 'var(--duncit-card-shadow)',
} as const;

/**
 * `palette` is the mode's colour tokens — the bundled ones unless Admin →
 * Branding → Theme tokens is set to Server (see `useThemeTokens`).
 */
export const buildTheme = (mode: PaletteMode = 'light', palette?: ModeColors) => {
  const isDark = mode === 'dark';
  const m = palette ?? (isDark ? dark : light);
  const INK = m.ink;
  const MUTED = m.muted;
  const BORDER = m.border;
  const BG = m.bg;
  const SURFACE = m.surface;
  const PRIMARY = m.primary;
  const PRIMARY_HOVER = m.primaryHover;
  const PRIMARY_ACTIVE = m.primaryActive;
  const ON_PRIMARY = m.onPrimary;
  const ACCENT = m.accent;
  const ON_ACCENT = m.onAccent;
  const SOFT = m.soft;
  // A form field's outline — 3:1 against every ground (WCAG 1.4.11). BORDER
  // stays the decorative hairline for dividers and card edges.
  const INPUT_BORDER = m.inputBorder;
  // Calm, flat page: the warm off-white (or near-black) ground IS the design —
  // cards read by contrast against it, not by a glow behind them.
  const APP_BG = 'none';
  // Near-flat, like the native cards (which carry no shadow at all).
  const CARD_SHADOW = isDark ? 'none' : `0 1px 2px ${alpha(INK, 0.05)}`;
  // Cards are borderless in both modes: the fill against the page is what
  // separates them. The border stays 1px (transparent) so no box changes size.
  const CARD_BORDER_COLOR = 'transparent';
  const CARD_BORDER = `1px solid ${CARD_BORDER_COLOR}`;
  return createTheme({
  palette: {
    mode,
    primary: {
      main: PRIMARY,
      dark: PRIMARY_ACTIVE,
      contrastText: ON_PRIMARY,
    },
    secondary: { main: ACCENT, contrastText: ON_ACCENT },
    // Mode-aware status colours: readable as text on every ground, and under
    // `onSemantic` as a fill (dark ink in dark mode, where they are light).
    success: { main: m.success, contrastText: m.onSemantic },
    warning: { main: m.warning, contrastText: m.onSemantic },
    error: { main: m.error, contrastText: m.onSemantic },
    info: { main: m.info, contrastText: m.onSemantic },
    accent: { main: ACCENT, contrastText: ON_ACCENT },
    brand: { main: m.brand },
    background: { default: BG, paper: SURFACE },
    text: { primary: INK, secondary: MUTED },
    divider: BORDER,
  },
  shape: { borderRadius: RADIUS.base },
  typography: {
    fontFamily:
      '"Quicksand", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    // Quicksand ships 300–700 — anything heavier renders as ugly synthesized
    // faux-bold. Headings sit at 600: the calm look comes from size and the
    // ink/muted two-tone, not from weight.
    h1: { fontWeight: 600, letterSpacing: '-0.02em' },
    h2: { fontWeight: 600, letterSpacing: '-0.02em' },
    h3: { fontWeight: 600, letterSpacing: '-0.02em' },
    h4: { fontWeight: 600, letterSpacing: '-0.015em' },
    h5: { fontWeight: 600, letterSpacing: '-0.01em' },
    h6: { fontWeight: 600, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 600, lineHeight: 1.3 },
    subtitle2: { fontWeight: 600, lineHeight: 1.3 },
    button: { fontWeight: 600, textTransform: 'none', letterSpacing: 0 },
    // Body text at the shared Studio body size (15), as the native app draws it.
    body1: { fontSize: typography.size.body, lineHeight: 1.4 },
    body2: { fontSize: '0.875rem', lineHeight: 1.4 },
    caption: { fontSize: '0.75rem', lineHeight: 1.35 },
  },
  // Every pressable answers to the shared press system — the one place that
  // says what "being touched right now" looks like, and the same numbers the
  // native app reads through @duncit/buttons-native (rule 27).
  components: withPress(
    {
      MuiCssBaseline: {
        styleOverrides: {
          html: { width: '100%', overflowX: 'hidden' },
          body: {
            '--duncit-app-bg': APP_BG,
            '--duncit-card-border': CARD_BORDER_COLOR,
            '--duncit-card-shadow': CARD_SHADOW,
            // The native app's `$soft`: discs, tracks and thumbnail grounds.
            '--duncit-soft': SOFT,
            backgroundColor: BG,
            backgroundImage: 'var(--duncit-app-bg)',
            backgroundAttachment: 'fixed',
            backgroundSize: '180% 180%',
            // Static, like the native AppBackground. An infinite
            // background-position drift repainted the full-screen gradient on
            // every frame (60 paints/s while idle, measured), under the blurred
            // header and bottom bar, and competed with every page transition.
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            position: 'relative',
            overflowX: 'hidden',
            width: '100%',
          },
          '#root': { width: '100%', minHeight: '100dvh' },
          '@keyframes duncit-soft-enter': {
            '0%': { opacity: 0.72 },
            '100%': { opacity: 1 },
          },
          '.MuiPaper-root, .MuiButtonBase-root, .MuiChip-root': {
            transitionDuration: '180ms',
            transitionTimingFunction: 'ease',
          },
          // Only under a mouse: on a phone a drawn scrollbar takes 8px of width from
          // the page, and its right edge no longer lines up with the header's.
          '@media (pointer: fine)': {
            '*::-webkit-scrollbar': { width: SCROLLBAR_SIZE, height: SCROLLBAR_SIZE },
            '*::-webkit-scrollbar-thumb': {
              background: alpha(INK, 0.18),
              borderRadius: RADIUS.hairline,
            },
            '*::-webkit-scrollbar-thumb:hover': { background: alpha(INK, 0.28) },
          },
          // Accessibility: a visible 2px focus ring for keyboard users, in the
          // red TEXT colour (4.5:1 on every ground of both modes), and
          // prefers-reduced-motion honoured once for the whole page.
          ...focusVisibleGlobalCss(ACCENT),
          ...reducedMotionGlobalCss,
          // Touch target minimum (WCAG 2.5.5 / iOS HIG).
          '@media (pointer: coarse)': {
            'button, a[role="button"], [role="button"]': {
              minHeight: 44,
            },
          },
        },
      },
      MuiButtonBase: {
        defaultProps: { disableTouchRipple: false },
      },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: 'default' },
        styleOverrides: {
          root: {
            backgroundColor: BG,
            color: INK,
            borderBottom: '1px solid transparent',
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: { backgroundImage: 'none' },
          rounded: { borderRadius: RADIUS.surface },
          outlined: { borderColor: BORDER },
        },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            borderRadius: RADIUS.surface,
            border: CARD_BORDER,
            backgroundColor: SURFACE,
            boxShadow: CARD_SHADOW,
            // A card that is tapped as a whole gives a little under the finger.
            '&:has(> .MuiCardActionArea-root)': { transition: ['transform', `${motion.press}ms`, EASE_STANDARD].join(' ') },
            '&:has(> .MuiCardActionArea-root:active)': { transform: `scale(${motion.pressScale})` },
          },
        },
      },
      MuiCardActionArea: {
        styleOverrides: { focusHighlight: { borderRadius: RADIUS.surface } },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        // Was containedPrimary / outlinedPrimary / textPrimary — MUI 9 dropped
        // those class slots, so the same rules match on props instead.
        variants: [
          {
            props: { variant: 'contained', color: 'primary' },
            style: {
              backgroundColor: PRIMARY,
              color: ON_PRIMARY,
              '&:hover': { backgroundColor: PRIMARY_HOVER },
              '&:active': { backgroundColor: PRIMARY_ACTIVE },
            },
          },
          {
            props: { variant: 'outlined', color: 'primary' },
            style: {
              borderColor: PRIMARY,
              // A label is text: the AA red, not the CTA fill (4.32:1 on the page).
              color: ACCENT,
              '&:hover': { borderColor: PRIMARY_HOVER, backgroundColor: alpha(PRIMARY, 0.06) },
            },
          },
          {
            props: { variant: 'text', color: 'primary' },
            style: {
              color: ACCENT,
              '&:hover': { backgroundColor: alpha(PRIMARY, 0.06) },
            },
          },
        ],
        styleOverrides: {
          root: {
            ...HIT_AREA,
            borderRadius: RADIUS.pill,
            paddingInline: 20,
            paddingBlock: 10,
            fontWeight: 600,
            lineHeight: 1.1,
            minWidth: 0,
            whiteSpace: 'nowrap',
            '& .MuiButton-startIcon, & .MuiButton-endIcon': {
              flexShrink: 0,
            },
          },
          // One line, until a full-width button has less room than its label
          // needs (a 320px screen, a large font): then it wraps, never spills.
          fullWidth: { whiteSpace: 'normal', textAlign: 'center' },
          sizeLarge: { paddingInline: 24, paddingBlock: 15, fontSize: '0.95rem' },
          sizeSmall: { paddingInline: 12, paddingBlock: 6, fontSize: '0.78rem' },
          outlined: {
            borderColor: BORDER,
            color: INK,
            '&:hover': { borderColor: alpha(INK, 0.4), backgroundColor: alpha(INK, 0.03) },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            ...HIT_AREA,
            borderRadius: RADIUS.pill,
            '&.Mui-focusVisible': { outline: `2px solid ${ACCENT}` },
          },
        },
      },
      MuiChip: {
        defaultProps: { size: 'small' },
        variants: [
          { props: { variant: 'filled', color: 'primary' }, style: { backgroundColor: PRIMARY, color: ON_PRIMARY } },
          {
            props: { variant: 'filled', color: 'secondary' },
            style: { backgroundColor: ACCENT, color: ON_ACCENT },
          },
          { props: { variant: 'filled', color: 'default' }, style: { backgroundColor: SOFT } },
        ],
        styleOverrides: {
          root: {
            borderRadius: RADIUS.pill,
            fontWeight: 600,
            // The shared chip height (36), a comfortable touch target on every surface.
            height: layout.chipHeight,
            paddingInline: 6,
            fontSize: '0.8125rem',
          },
          outlined: { borderColor: BORDER, backgroundColor: SURFACE },
          clickable: HIT_AREA,
        },
      },
      // Medium fields, trimmed to the calm design's ~52px (native FIELD_HEIGHT)
      // by the input padding below. `size="small"` stays available for dense rows.
      MuiTextField: {
        defaultProps: { variant: 'outlined', size: 'medium' },
      },
      MuiInputBase: {
        styleOverrides: {
          /**
           * MUI's default placeholder is `currentColor` at `opacity: .42` — on
           * our ink that lands around 3:1 against the field, under the 4.5:1
           * WCAG floor, and on a filled grey field it reads as a disabled
           * control rather than a hint. The muted ink at full opacity is the
           * same colour every helper line uses, so a hint now looks like a hint.
           * `input` covers `<textarea>` too — both carry `.MuiInputBase-input`.
           */
          input: {
            '&::placeholder': { color: MUTED, opacity: 1 },
          },
        },
      },
      MuiFormControl: {
        styleOverrides: { root: { minWidth: 0 } },
      },
      MuiFormLabel: {
        // The `required` asterisk is rendered red so every required field carries a
        // clear `Label *` marker on the label (matches the mobile app's red `*`).
        styleOverrides: {
          asterisk: { color: m.error },
          // A focused label is text on the field: the AA red, not the CTA fill.
          root: { '&.Mui-focused:not(.Mui-error)': { color: ACCENT } },
        },
      },
      MuiFormHelperText: {
        styleOverrides: {
          root: {
            marginTop: 5,
            marginBottom: 6,
            lineHeight: 1.35,
            minHeight: '1.35em',
            overflowWrap: 'anywhere',
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: RADIUS.input,
            backgroundColor: SURFACE,
            '& fieldset': { borderColor: INPUT_BORDER },
            '&:hover fieldset': { borderColor: INK },
            '&.Mui-focused fieldset': { borderColor: PRIMARY, borderWidth: 1.5 },
          },
          // MUI's medium is 16.5px each side (~55px tall); 15px lands on ~52.
          // MUI 9 dropped `.MuiInputBase-inputSizeSmall`, so small is keyed off
          // the root's `sizeSmall` class (covers <input>, <textarea> and Select).
          input: {
            paddingBlock: FIELD_PAD,
            '.MuiInputBase-sizeSmall > &': { paddingBlock: FIELD_PAD_SMALL },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          // The resting label shares the input's line box, so its top offset is
          // the input's block padding — vertically centred in single-line fields
          // and selects. MUI's 16px / 9px assume its own 16.5px / 8.5px padding.
          outlined: {
            '&:not(.MuiInputLabel-shrink)': { transform: `translate(14px, ${FIELD_PAD}px) scale(1)` },
            '&.MuiInputLabel-sizeSmall:not(.MuiInputLabel-shrink)': {
              transform: `translate(14px, ${FIELD_PAD_SMALL}px) scale(1)`,
            },
          },
        },
      },
      MuiAlert: {
        variants: [
          {
            props: { variant: 'standard', severity: 'info' },
            style: { backgroundColor: alpha(tokens.semantic.info, 0.1), color: INK },
          },
          {
            props: { variant: 'standard', severity: 'success' },
            style: { backgroundColor: alpha(tokens.semantic.success, 0.12), color: INK },
          },
          {
            props: { variant: 'standard', severity: 'warning' },
            style: { backgroundColor: alpha(tokens.semantic.warning, 0.14), color: INK },
          },
          {
            props: { variant: 'standard', severity: 'error' },
            style: { backgroundColor: alpha(tokens.semantic.error, 0.12), color: INK },
          },
        ],
        styleOverrides: {
          root: { borderRadius: RADIUS.input, border: `1px solid ${BORDER}` },
        },
      },
      // A rounded avatar is a picture (a logo, a cover): it takes a photo's corners.
      // Circular avatars are untouched.
      MuiAvatar: { styleOverrides: { root: { fontWeight: 700 }, rounded: { borderRadius: `${radii.xs}px` } } },
      MuiDivider: { styleOverrides: { root: { borderColor: BORDER } } },
      MuiAccordion: {
        styleOverrides: {
          root: {
            borderRadius: RADIUS.surface,
            border: CARD_BORDER,
            backgroundColor: SURFACE,
            boxShadow: 'none',
            '&:before': { display: 'none' },
            '&.Mui-expanded': { margin: 0 },
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: RADIUS.input,
            '&:hover': { backgroundColor: alpha(PRIMARY, 0.08) },
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            borderRadius: RADIUS.input,
            textTransform: 'none',
            fontWeight: 600,
            paddingInline: 14,
            border: `1px solid ${BORDER}`,
            color: INK,
            '&.Mui-selected': {
              backgroundColor: PRIMARY,
              color: ON_PRIMARY,
              '&:hover': { backgroundColor: PRIMARY_HOVER },
            },
          },
        },
      },
      MuiBottomNavigation: {
        styleOverrides: {
          root: { borderTop: `1px solid ${BORDER}`, backgroundColor: SURFACE },
        },
      },
      MuiBottomNavigationAction: {
        styleOverrides: {
          root: {
            color: MUTED,
            '&.Mui-selected': { color: ACCENT },
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          // Always a near-black surface regardless of mode — a tooltip needs to
          // read the same in both, and neutral[900] contrasts with white text
          // either way (dark mode adds a hairline border since its page bg is
          // close in tone to this fill).
          tooltip: {
            backgroundColor: tokens.neutral[900],
            color: WHITE,
            border: `1px solid ${isDark ? 'rgba(255,255,255,0.14)' : 'transparent'}`,
            borderRadius: RADIUS.tooltip,
            fontSize: '0.75rem',
            fontWeight: 600,
            paddingInline: 8,
            paddingBlock: 6,
          },
          arrow: {
            color: tokens.neutral[900],
          },
        },
      },
      MuiSnackbarContent: { styleOverrides: { root: { borderRadius: RADIUS.input } } },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: RADIUS.dialog },
          // `paper` is composed AFTER MUI's own `paperFullScreen`, so without this
          // every fullScreen dialog keeps 20px corners against the backdrop — and
          // since the paper also carries `overflowY: auto`, content is clipped at
          // those corners.
          paperFullScreen: { borderRadius: 0 },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            borderRadius: RADIUS.input,
            border: `1px solid ${BORDER}`,
            boxShadow: `0 8px 32px -12px ${alpha(INK, 0.18)}`,
      /**
       * Every dropdown in the app, capped.
       *
       * MUI's own cap is `calc(100% - 96px)` where 100% is the LARGE viewport (the
       * Menu is a portalled Popover on document.body, so it can never be clipped by
       * the dialog it was opened from). Below the `sm` breakpoint MenuItem also has
       * a hard `minHeight: 48` — and mWeb is entirely below `sm`. So a 15-option
       * select is 15x48+16 = 736px against a 748px cap on a 390x844 phone: the cap
       * never engages, and the list runs under the browser toolbar and straight
       * across whatever dialog opened it. `dvh` tracks the collapsible toolbar;
       * 336px is 7 rows, which reads as a list rather than a takeover.
       */
            maxHeight: 'min(calc(100% - 96px), 45dvh, 336px)',
          },
        },
      },
      // The Autocomplete popup is a Popper, not a Menu, so the cap above misses
      // it. MUI's default is `40vh` — the LARGE viewport, which also does not
      // shrink when the keyboard opens, and an Autocomplete always has focus.
      MuiAutocomplete: {
        styleOverrides: { listbox: { maxHeight: 'min(40dvh, 320px)' } },
      },
      MuiTab: {
        styleOverrides: {
          // The active tab's label is text — the AA red, not the CTA fill.
          root: { textTransform: 'none', fontWeight: 600, minHeight: 44, '&.Mui-selected': { color: ACCENT } },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: { backgroundColor: ACCENT, height: 3, borderRadius: 3 },
        },
      },
      // `color="primary"` on text means red TEXT, so it renders in the AA accent
      // (the CTA fill #d92d2d reads 4.32:1 on the page ground, 3.59:1 on a dark card).
      MuiLink: {
        // A link that acts as a button ("Resend", "Change") is drawn as small
        // text; the touch area round it is still a full target.
        styleOverrides: { button: HIT_AREA },
        variants: [{ props: { color: 'primary' }, style: { color: ACCENT } }],
      },
      MuiTypography: {
        variants: [{ props: { color: 'primary' }, style: { color: ACCENT } }],
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: { borderRadius: RADIUS.pill, height: 6, backgroundColor: alpha(PRIMARY, 0.12) },
          bar: { backgroundColor: PRIMARY },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          switchBase: {
            '&.Mui-checked': {
              color: WHITE,
              '& + .MuiSwitch-track': { backgroundColor: PRIMARY, opacity: 1 },
            },
          },
        },
      },
    },
    // `accent` is the focus-ring colour: the AA red text value, so the ring
    // clears 4.5:1 on every ground (the CTA fill only reaches 3.16:1 on a dark card).
    { ink: INK, accent: ACCENT }
  ),
  });
};

export const theme = buildTheme('light');
