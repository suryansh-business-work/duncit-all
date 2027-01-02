// Type surface for the framework-agnostic design tokens in tokens.js.

export type ColorScale = {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
};

/**
 * Mode-less status colours, for a component that does not know its colour mode.
 * Each value is 4.5:1 as text on a white card and under white text as a fill, and
 * 3:1 as an icon or graphic on every light AND dark ground. It cannot also be
 * 4.5:1 text on the page ground or in dark mode — for status TEXT read
 * `light`/`dark` (or the theme: MUI `palette.success`, Tamagui `$success`).
 * `secondary` and `accent` are decorative hues, not text colours.
 */
export interface SemanticColors {
  success: string;
  warning: string;
  error: string;
  info: string;
  secondary: string;
  accent: string;
}

export interface SurfaceColors {
  bg: string;
  paper: string;
  soft: string;
  border: string;
}

/**
 * One colour mode. Every text/fill pair here clears WCAG 2.2 AA — checked by
 * `node scripts/verify-contrast.mjs`, which fails CI when a value regresses.
 */
export interface ModeColors {
  bg: string;
  surface: string;
  soft: string;
  ink: string;
  /** Secondary text — at least 4.5:1 on `bg`, `surface` and `soft`. */
  muted: string;
  /** Hairline dividers and card edges. Decorative — NOT a field boundary. */
  border: string;
  /** A form field's outline — at least 3:1 against `bg`, `surface` and `soft` (WCAG 1.4.11). */
  inputBorder: string;
  /** Call-to-action FILL, always under `onPrimary` text. Not for red text on a page. */
  primary: string;
  /** Darker than `primary`; `onPrimary` still clears 4.5:1. */
  primaryHover: string;
  /** Darker than `primaryHover`; `onPrimary` still clears 4.5:1. */
  primaryActive: string;
  onPrimary: string;
  /** Red TEXT — links, "See all", active tab, focus ring. At least 4.5:1 on every ground of its mode. */
  accent: string;
  /** Text on an `accent` fill (a dark ink in dark mode, where `accent` is light). */
  onAccent: string;
  /** The exact brand red — decoration only (logo, illustrations, large display type). Never body text or a text fill. */
  brand: string;
  /** Status colours for this mode, each readable as text on every ground and under `onSemantic`. */
  success: string;
  warning: string;
  error: string;
  info: string;
  /** Text on a filled status colour. */
  onSemantic: string;
}

/** The four steps `@duncit/theme`'s `modeColors` derives a console palette from (CRM app + portal). */
export interface ThemeAccent {
  /** A pale tint of the theme colour. */
  light: string;
  /** The theme colour as a fill under white text (4.5:1). */
  main: string;
  hover: string;
  active: string;
}

/** The colour themes a member can pick in Sidebar → Appearance. */
export type ColorThemeId =
  | 'violet'
  | 'duncitRed'
  | 'coral'
  | 'saffron'
  | 'emerald'
  | 'teal'
  | 'ocean'
  | 'indigo'
  | 'berry';

/** One colour theme: a full palette per mode, plus its accent for console-styled apps. */
export interface ColorTheme {
  accent: ThemeAccent;
  light: ModeColors;
  dark: ModeColors;
}

/** What a member sees before choosing. Admin → Branding can override both. */
export interface ColorThemeDefaults {
  theme: ColorThemeId;
  mode: 'light' | 'dark';
}

export interface GradientPair {
  light: [string, string, string];
  dark: [string, string, string];
}

/**
 * One mode's fade from the admin-chosen login hero into the page. `clear` is
 * the ground colour at zero alpha and `ground` the same colour solid — a
 * gradient stop written as `transparent` fades through black on iOS, which is
 * why the clear end is spelled out rather than assumed.
 */
export interface HeroFade {
  clear: string;
  ground: string;
}

/** The Branding image/video drawn as a hero at the top of every auth screen. */
export interface AuthHero {
  light: HeroFade;
  dark: HeroFade;
  /** mWeb: the hero's height in px. */
  height: number;
  /** Native: the hero's height as a 0–1 fraction of the window height. */
  heightRatio: number;
  /** Where the fade into the ground begins, as a 0–1 fraction of the hero. */
  fadeStart: number;
  /** Where the logo and heading start over the hero, as a 0–1 fraction of it. */
  contentStart: number;
  /** The radius of the landing step's feature chips. */
  chipRadius: number;
  /**
   * The darkening under the logo and heading where they sit on the photo.
   * `ground` is the dark ground at 90%, so the DARK palette's ink, muted and
   * accent clear AA on it over any photo, light or dark — the heading on the
   * hero is drawn in the dark theme in both modes.
   */
  scrim: HeroFade;
}

/**
 * Fitting the login landing into the window without scrolling (see
 * `fitScale` in @duncit/utils). Sizes are px at scale 1; the `*MinSize`
 * floors keep a heading a heading on a short window.
 */
export interface AuthFit {
  /** The landing's height at scale 1, safe-area insets excluded. */
  designHeight: number;
  /** The part of it that never scales — buttons, chips, the social row, the toggle. */
  fixedHeight: number;
  minScale: number;
  maxScale: number;
  /** How much of the photo shows above the logo. */
  heroRoom: number;
  /** The square logo tile's side. */
  logoSize: number;
  titleSize: number;
  titleMinSize: number;
  subtitleSize: number;
  subtitleMinSize: number;
  /** The vertical rhythm between the screen's blocks. */
  gap: number;
  /** A provider mark's share of its round button's diameter. */
  socialIconRatio: number;
}

export interface AuthVisuals {
  accent: string;
  avatars: [string, string, string];
  avatarRing: string;
  bgGradient: GradientPair;
  cardGradient: GradientPair;
  hero: AuthHero;
  fit: AuthFit;
  /** One height for an auth input row and the button under it: nothing typed or said grows it. */
  fieldHeight: number;
  legal: {
    termsUrl: string;
    privacyUrl: string;
  };
}

/** The 8pt grid and the named gaps the Studio screens share (px). */
export interface Spacing {
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  xxl: number;
  /** Page padding. */
  screen: number;
  /** Padding inside a card. */
  card: number;
  cardGap: number;
  sectionGap: number;
  labelField: number;
  fieldField: number;
}

/** Minimum sizes: menu rows, touch targets and chips (px / dp). */
export interface Layout {
  menuRowMinHeight: number;
  touchTargetIos: number;
  touchTargetAndroid: number;
  chipHeight: number;
  chipGap: number;
  /** Below this screen width (px / dp) side-by-side choice cards stack one under the other. */
  compactWidth: number;
}

/** The floating bar at the foot of the app: where it sits and how it is drawn. */
export interface Dock {
  /** Space under the bar and between its edges and the screen (px / dp). */
  gap: number;
  inset: number;
  height: number;
  radius: number;
  padding: number;
  /** The highlight that slides behind the open tab. */
  pillRadius: number;
  /** A tab's glyph, the box it sits in, and its name: together shorter than the highlight. */
  icon: number;
  iconBox: number;
  labelSize: number;
  labelLine: number;
  /** Opacity of the bar's fill, and of the highlight per mode. */
  surfaceAlpha: number;
  pillAlphaLight: number;
  pillAlphaDark: number;
  blur: number;
}

/** A cubic-bezier as its four control numbers, for CSS and `Easing.bezier` alike. */
export type Bezier = [number, number, number, number];

/** How the app moves: durations in ms, distances in px / dp. */
export interface Motion {
  press: number;
  fast: number;
  base: number;
  slide: number;
  stagger: number;
  rise: number;
  pressScale: number;
  /** How small and faint a sideways card is while it is off the reading place. */
  depthScale: number;
  depthFade: number;
  standard: Bezier;
  spring: Bezier;
}

export interface Radii {
  /** A photo's corners: nothing that shows a picture is rounder than this. */
  xs: number;
  sm: number;
  md: number;
  lg: number;
  xl: number;
  pill: number;
}

export interface Typography {
  fontFamily: string;
  /** Font sizes (px): page title, uppercase section header, body, hint, and the floor. */
  size: {
    title: number;
    sectionHeader: number;
    body: number;
    hint: number;
    min: number;
  };
  weight: {
    regular: number;
    medium: number;
    semibold: number;
    bold: number;
    extrabold: number;
    black: number;
  };
}

export const brand: ColorScale;
export const neutral: ColorScale;
export const semantic: SemanticColors;
export const surface: SurfaceColors;
export const light: ModeColors;
export const dark: ModeColors;
export const colorThemes: Record<ColorThemeId, ColorTheme>;
export const colorThemeDefaults: ColorThemeDefaults;
export const auth: AuthVisuals;
export const spacing: Spacing;
export const layout: Layout;
export const radii: Radii;
export const typography: Typography;
export const dock: Dock;
export const motion: Motion;

declare const tokens: {
  brand: ColorScale;
  neutral: ColorScale;
  semantic: SemanticColors;
  surface: SurfaceColors;
  light: ModeColors;
  dark: ModeColors;
  colorThemes: Record<ColorThemeId, ColorTheme>;
  colorThemeDefaults: ColorThemeDefaults;
  auth: AuthVisuals;
  spacing: Spacing;
  layout: Layout;
  radii: Radii;
  typography: Typography;
  dock: Dock;
  motion: Motion;
};
export default tokens;
