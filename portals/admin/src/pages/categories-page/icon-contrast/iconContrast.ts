import { colorThemeDefaults, colorThemes, type ModeColors } from '@duncit/auth-tokens';
import { contrastRatio } from '@duncit/theme';
import {
  availableColorThemes,
  resolveThemeTokens,
  type ColorThemeBranding,
  type ThemeTokenSettings,
} from '@duncit/utils';

/**
 * How readable a category icon is on the home "vibe" tile, in the three states
 * the apps draw it: the light tile, the dark tile, and the selected tile (the
 * accent fill, which shows the dark mode image in both modes; see
 * `useCategoryDarkIcons` in mWeb and the member app).
 *
 * An icon is a graphic, so the bar is WCAG 2.2 SC 1.4.11 (non-text contrast).
 * Its colour is the average of the pixels a member actually sees: opaque ones,
 * inside the round crop the tile draws the picture in.
 */
export const ICON_MIN_CONTRAST = 3;

/** A pixel at least half opaque counts as part of the icon. */
const VISIBLE_ALPHA = 128;
const HEX = /^#(?:[\da-f]{3}|[\da-f]{6})$/i;

export type ContrastState = 'light' | 'dark' | 'selected';
export const CONTRAST_STATES: readonly ContrastState[] = ['light', 'dark', 'selected'];

/** One colour an icon is drawn on, and the colour theme it belongs to. */
export interface Ground {
  theme: string;
  color: string;
}

/** The worst result of one state across every offered colour theme. */
export interface StateContrast {
  ratio: number;
  theme: string;
  ground: string;
  pass: boolean;
}

/** The branding fields the grounds depend on. */
export type ContrastBranding = ThemeTokenSettings<ModeColors> & ColorThemeBranding;

const toHex = (rgb: readonly number[]): string =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/**
 * The average colour of a square RGBA bitmap's visible pixels inside its
 * inscribed circle (the tile's crop), as `#rrggbb`; null when none are visible.
 */
export function averageIconColor(pixels: ArrayLike<number>, size: number): string | null {
  const centre = (size - 1) / 2;
  const radius2 = (size / 2) ** 2;
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const at = (y * size + x) * 4;
      const inside = (x - centre) ** 2 + (y - centre) ** 2 <= radius2;
      if (inside && pixels[at + 3] >= VISIBLE_ALPHA) {
        sum[0] += pixels[at];
        sum[1] += pixels[at + 1];
        sum[2] += pixels[at + 2];
        count += 1;
      }
    }
  }
  return count ? toHex(sum.map((channel) => channel / count)) : null;
}

/**
 * What each state is drawn on, per colour theme members can pick: the tile is
 * the palette's `surface` and the selected tile its `primary`, in light and
 * dark mode, with Admin › Branding's server tokens laid over the bundled ones.
 * A token that is not a plain hex (rgba) cannot be measured and is left out.
 */
export function contrastGrounds(branding?: ContrastBranding | null): Record<ContrastState, Ground[]> {
  const grounds: Record<ContrastState, Ground[]> = { light: [], dark: [], selected: [] };
  const offered = availableColorThemes(Object.keys(colorThemes), colorThemeDefaults.theme, branding);
  for (const theme of offered) {
    const { light, dark } = resolveThemeTokens(colorThemes[theme as keyof typeof colorThemes], branding);
    const add = (state: ContrastState, color: string) => {
      if (HEX.test(color)) grounds[state].push({ theme, color });
    };
    add('light', light.surface);
    add('dark', dark.surface);
    add('selected', light.primary);
    add('selected', dark.primary);
  }
  return grounds;
}

/** The lowest contrast of `color` against `grounds`; null when there is nothing to measure. */
export function worstContrast(color: string, grounds: readonly Ground[]): StateContrast | null {
  let worst: StateContrast | null = null;
  for (const { theme, color: ground } of grounds) {
    const ratio = contrastRatio(color, ground);
    if (!worst || ratio < worst.ratio) {
      worst = { ratio, theme, ground, pass: ratio >= ICON_MIN_CONTRAST };
    }
  }
  return worst;
}

/** The image a state shows: the light one on the light tile, the dark one (else the light one) elsewhere. */
export const imageForState = (state: ContrastState, light: string, dark: string): string =>
  state === 'light' ? light : dark || light;

/** The same test the apps use to tell a picture from an icon name or an emoji. */
export const isImageIcon = (value: string): boolean =>
  /^data:image\//i.test(value) || /^https?:\/\//i.test(value) || value.startsWith('/');
