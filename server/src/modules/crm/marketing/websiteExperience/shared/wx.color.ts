/** Colours people type, and whether words can be read on them (WCAG 2.2, 1.4.3). */

const HEX = /^#[\da-f]{6}$/i;

export const isHex = (value: string): boolean => HEX.test(value);

const channel = (value: number): number => {
  const ratio = value / 255;
  return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
};

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => channel(Number.parseInt(hex.slice(at, at + 2), 16)));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** 1 for the same colour, 21 for black on white. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** What body text needs to be readable. */
export const READABLE = 4.5;

/** The words each website writes on its page, per theme: what a page colour is held to. */
export const PAGE_INK = { light: '#16131A', dark: '#F5F2F7' } as const;
