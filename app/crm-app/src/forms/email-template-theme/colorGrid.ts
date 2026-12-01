import { HEX_COLOR } from '@duncit/regex';

/** The grid's columns (hues, evenly round the wheel) and rows (how light). */
const HUES = 8;
const LIGHTNESS = [0.88, 0.72, 0.56, 0.42, 0.28] as const;
const SATURATION = 0.72;

const channel = (value: number) =>
  Math.round(value * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

/** A hue (0 to 360), saturation and lightness (0 to 1) as the six-digit code an email takes. */
export function hslToHex(hue: number, saturation: number, lightness: number): string {
  const spread = saturation * Math.min(lightness, 1 - lightness);
  const at = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return lightness - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return `#${channel(at(0))}${channel(at(8))}${channel(at(4))}`;
}

/** Every hue at every lightness, then white to black: the colours a picker offers beside the theme's own. */
export const COLOR_GRID: readonly (readonly string[])[] = [
  ...LIGHTNESS.map((lightness) =>
    Array.from({ length: HUES }, (_, i) => hslToHex((360 / HUES) * i, SATURATION, lightness)),
  ),
  Array.from({ length: HUES }, (_, i) => hslToHex(0, 0, 1 - i / (HUES - 1))),
];

/** `#abc` as `#AABBCC`: one spelling per colour, so a picked one is recognised however it was typed. */
export function sameColorKey(value: string): string {
  const code = value.trim();
  if (!HEX_COLOR.test(code)) return '';
  const digits = code.slice(1);
  const six = digits.length === 3 ? [...digits].map((digit) => digit + digit).join('') : digits;
  return `#${six.toUpperCase()}`;
}

/** The theme's own colours, once each and in the order given: what a new one should go with. */
export function distinctColors(values: readonly unknown[]): string[] {
  const keys = values.map((value) => (typeof value === 'string' ? sameColorKey(value) : ''));
  return [...new Set(keys.filter(Boolean))];
}
