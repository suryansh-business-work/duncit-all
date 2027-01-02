import { dark, light, radii } from '@duncit/auth-tokens';

export type StoreColorMode = 'light' | 'dark';

/** Every colour the storefront paints with, in one mode. An occasion look overrides some of them. */
export interface StorePalette {
  brand: string;
  cta: string;
  ctaHover: string;
  ctaActive: string;
  /** Red that reads as TEXT on the page, the surface and every tint (the "16% off" chip). */
  ctaInk: string;
  onBrand: string;
  ink: string;
  muted: string;
  /** The quietest text ink: breadcrumbs, hints, struck prices. */
  subtle: string;
  page: string;
  surface: string;
  border: string;
  inputBorder: string;
  navBar: string;
  navBarHover: string;
  brandTint: string;
  /** The light red behind the announcement strip and the tab a shopper is on; `ctaInk` reads on it. */
  soft: string;
  /** The warm panel behind the pet pods banner. */
  sunny: string;
  /** The lighter bar of the price-per-kilo chart. */
  softBar: string;
  /** The hero's fill. Two stops, so an occasion's look may fade between them. */
  heroFrom: string;
  heroTo: string;
  /** Decorative fill for an occasion's ornaments (ribbon, sparkles); never under text. */
  festive: string;
  shadow: string;
  tints: readonly string[];
}

/**
 * The storefront's colours per mode: warm ink on cream, with Duncit red for the
 * calls to action, what is selected, offers and the cart count. Everything is
 * flat, so `shadow` is none.
 *
 * Contrast rules these encode:
 * - `cta` and `navBar` always carry `onBrand` (white) text.
 * - `ctaInk` is red that is itself text: 4.5:1+ on the page, the surface, the
 *   tints, `brandTint` and `soft` (never on the hero, whose small text is `muted`).
 * - `muted` and `subtle` are the two quiet text inks, 4.5:1+ on every fill here.
 * - `inputBorder` draws the edge of a field or chip at 3:1+.
 */
export const STORE_PALETTES: Record<StoreColorMode, StorePalette> = {
  light: {
    brand: '#D92D2D',
    cta: '#D92D2D',
    ctaHover: '#B42323',
    ctaActive: '#931B1F',
    ctaInk: '#B42323',
    onBrand: light.onPrimary,
    ink: '#2A1B1B',
    muted: '#5F524B',
    subtle: '#6F625A',
    page: '#F8F3E8',
    surface: '#FFFDF8',
    border: '#E9DFCB',
    inputBorder: '#8F8171',
    navBar: '#D92D2D',
    navBarHover: '#B42323',
    brandTint: '#F1E8D7',
    soft: '#FFE2DC',
    sunny: '#FFEFC9',
    softBar: '#F6CFC6',
    heroFrom: '#F1E8D7',
    heroTo: '#F1E8D7',
    festive: '#D92D2D',
    shadow: 'none',
    tints: ['#FBF6EC', '#FBF6EC', '#FBF6EC', '#FBF6EC', '#FBF6EC'],
  },
  dark: {
    brand: '#C4262A',
    cta: '#C4262A',
    ctaHover: '#AB2024',
    ctaActive: '#931B1F',
    ctaInk: '#FF9C94',
    onBrand: dark.onPrimary,
    ink: '#F7F1E6',
    muted: '#CFC6B8',
    subtle: '#B9AFA0',
    page: '#17140F',
    surface: '#231F19',
    border: '#3B342A',
    inputBorder: '#93866F',
    navBar: '#0D0B08',
    navBarHover: '#3B342A',
    brandTint: '#2E2820',
    soft: '#4A2324',
    sunny: '#3A301A',
    softBar: '#6B3331',
    heroFrom: '#332B1F',
    heroTo: '#332B1F',
    festive: '#C4262A',
    shadow: 'none',
    tints: ['#2A251D', '#2A251D', '#2A251D', '#2A251D', '#2A251D'],
  },
};

type ColorToken = Exclude<keyof StorePalette, 'tints'>;

const COLOR_TOKENS = Object.keys(STORE_PALETTES.light).filter((key): key is ColorToken => key !== 'tints');
const TINT_COUNT = STORE_PALETTES.light.tints.length;

const cssVar = (name: string) => `--store-${name}`;

/** A palette as the CSS variables every `STORE_TOKENS` colour reads. */
export function storeCssVars(palette: StorePalette): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const key of COLOR_TOKENS) vars[cssVar(key)] = palette[key];
  for (let index = 0; index < TINT_COUNT; index += 1) {
    vars[cssVar(`tint-${index}`)] = palette.tints[index % palette.tints.length] ?? STORE_PALETTES.light.tints[index];
  }
  return vars;
}

const ref = (name: string) => `var(${cssVar(name)})`;

/**
 * An occasion's look over the house palette. A look names no `soft` of its own,
 * so the strip and the selected tab take its brand tint.
 */
export function paletteWithLook(mode: keyof typeof STORE_PALETTES, look: Partial<StorePalette>): StorePalette {
  const house = STORE_PALETTES[mode];
  return { ...house, soft: look.brandTint ?? house.soft, ...look };
}

/**
 * The tokens components style with. Colours are CSS variables, so the whole
 * store follows the light/dark switch and an occasion's look without a
 * re-render of every `sx`.
 */
export const STORE_TOKENS = {
  brand: ref('brand'),
  cta: ref('cta'),
  ctaHover: ref('ctaHover'),
  ctaInk: ref('ctaInk'),
  onBrand: ref('onBrand'),
  ink: ref('ink'),
  muted: ref('muted'),
  subtle: ref('subtle'),
  page: ref('page'),
  surface: ref('surface'),
  border: ref('border'),
  inputBorder: ref('inputBorder'),
  navBar: ref('navBar'),
  navBarHover: ref('navBarHover'),
  brandTint: ref('brandTint'),
  soft: ref('soft'),
  sunny: ref('sunny'),
  softBar: ref('softBar'),
  heroGradient: `linear-gradient(120deg, ${ref('heroFrom')} 0%, ${ref('heroTo')} 100%)`,
  festive: ref('festive'),
  radius: { card: 20, panel: 14, pill: radii.pill, control: 12, point: 18, tile: 24, banner: 28, hero: 36 },
  shadow: ref('shadow'),
  /** The storefront's widest content column, in px. */
  contentMax: 1440,
} as const;

/** A stable tint for the n-th card (position, not identity, decides it); rotated so a grid never reads as one flat block. */
export const tintAt = (position: number): string => ref(`tint-${position % TINT_COUNT}`);

/** The breakpoint where the phone layout (bottom nav, full-screen filters) ends. */
export const DESKTOP_UP = 'md' as const;
