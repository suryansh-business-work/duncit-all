/** How the picture and the subtitles look: the viewer's settings, their limits and the CSS they make. */

export const CAPTION_SIZES = ['sm', 'md', 'lg', 'xl'] as const;
export const CAPTION_COLORS = ['white', 'yellow', 'cyan', 'green'] as const;
export const CAPTION_BACKGROUNDS = ['none', 'dim', 'solid'] as const;
export const CAPTION_POSITIONS = ['bottom', 'top'] as const;

export interface CaptionStyle {
  size: (typeof CAPTION_SIZES)[number];
  color: (typeof CAPTION_COLORS)[number];
  background: (typeof CAPTION_BACKGROUNDS)[number];
  position: (typeof CAPTION_POSITIONS)[number];
}

export const DEFAULT_CAPTION_STYLE: CaptionStyle = { size: 'md', color: 'white', background: 'dim', position: 'bottom' };

const oneOf = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

/** A saved caption style read back from storage; each part that is wrong falls to its default. */
export function toCaptionStyle(value: unknown): CaptionStyle {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof CaptionStyle, unknown>>;
  return {
    size: oneOf(CAPTION_SIZES, raw.size, DEFAULT_CAPTION_STYLE.size),
    color: oneOf(CAPTION_COLORS, raw.color, DEFAULT_CAPTION_STYLE.color),
    background: oneOf(CAPTION_BACKGROUNDS, raw.background, DEFAULT_CAPTION_STYLE.background),
    position: oneOf(CAPTION_POSITIONS, raw.position, DEFAULT_CAPTION_STYLE.position),
  };
}

export const ROTATIONS = [0, 90, 180, 270] as const;
export type Rotation = (typeof ROTATIONS)[number];

export interface PictureSettings {
  /** Percent: 50..150. */
  brightness: number;
  /** Percent: 50..150. */
  contrast: number;
  /** Percent: 0..200. */
  saturation: number;
  /** Percent: 100..300. */
  zoom: number;
  flipH: boolean;
  flipV: boolean;
  rotate: Rotation;
}

export const DEFAULT_PICTURE: PictureSettings = { brightness: 100, contrast: 100, saturation: 100, zoom: 100, flipH: false, flipV: false, rotate: 0 };

/** The sliders' limits, in percent. */
export const PICTURE_LIMITS = {
  brightness: { min: 50, max: 150 },
  contrast: { min: 50, max: 150 },
  saturation: { min: 0, max: 200 },
  zoom: { min: 100, max: 300 },
} as const;

export const isDefaultPicture = (picture: PictureSettings): boolean =>
  (Object.keys(DEFAULT_PICTURE) as (keyof PictureSettings)[]).every((key) => picture[key] === DEFAULT_PICTURE[key]);

/** The next quarter turn clockwise. */
export const nextRotation = (rotate: Rotation): Rotation => ROTATIONS[(ROTATIONS.indexOf(rotate) + 1) % ROTATIONS.length] as Rotation;

/**
 * The CSS the `<video>` gets. A quarter turn is shrunk by the video's aspect
 * ratio so a turned picture still fits its frame.
 */
export function pictureStyle(picture: PictureSettings, aspect = 16 / 9): { filter?: string; transform?: string } {
  if (isDefaultPicture(picture)) return {};
  const turned = picture.rotate === 90 || picture.rotate === 270;
  const fit = turned && aspect > 0 ? 1 / aspect : 1;
  const parts = [
    picture.rotate === 0 ? '' : `rotate(${picture.rotate}deg)`,
    `scale(${((picture.zoom / 100) * fit).toFixed(3)})`,
    picture.flipH ? 'scaleX(-1)' : '',
    picture.flipV ? 'scaleY(-1)' : '',
  ].filter(Boolean);
  return {
    filter: `brightness(${picture.brightness / 100}) contrast(${picture.contrast / 100}) saturate(${picture.saturation / 100})`,
    transform: parts.join(' '),
  };
}
