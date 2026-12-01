/** Whether words can be read on a colour (WCAG 2.2, 1.4.3). Colours are `#RRGGBB`. */

export const BLACK = '#000000';
export const WHITE = '#FFFFFF';
/** The page itself, per theme: what a derived accent has to be readable on. */
export const PAGE = { light: '#FAF6F0', dark: '#15131A' } as const;
/** The dark matte behind the sites' opening banners, the same in both themes. */
export const FRAME = '#100E14';
/** What body text needs to be readable. */
export const READABLE = 4.5;

const channels = (hex: string): number[] => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));

const linear = (value: number): number => {
  const ratio = value / 255;
  return ratio <= 0.03928 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
};

function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map(linear);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** 1 for the same colour, 21 for black on white. */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Black or white, whichever reads better on a colour. */
export const onColor = (hex: string): string => (contrast(hex, WHITE) >= contrast(hex, BLACK) ? WHITE : BLACK);

const toHex = (value: number): string => Math.round(value).toString(16).padStart(2, '0');

/** A colour moved `share` of the way (0 to 1) to another. */
function mix(from: string, to: string, share: number): string {
  const target = channels(to);
  const moved = channels(from).map((value, at) => toHex(value + (target[at] - value) * share));
  return `#${moved.join('')}`.toUpperCase();
}

const STEPS = 20;

/**
 * The colour itself, or the nearest shade of it that reads as body text on
 * `against`: darker on a light surface, lighter on a dark one. The last step is
 * black or white, which always reads.
 */
export function readableShade(hex: string, against: string): string {
  const target = onColor(against);
  for (let step = 0; step < STEPS; step += 1) {
    const shade = mix(hex, target, step / STEPS);
    if (contrast(shade, against) >= READABLE) return shade;
  }
  return target;
}
