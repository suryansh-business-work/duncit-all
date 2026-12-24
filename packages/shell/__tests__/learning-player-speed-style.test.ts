/** The player's speeds, and how the picture and the subtitles are styled. */
import { describe, expect, it } from 'vitest';
import {
  SPEED_MAX,
  SPEED_MIN,
  SPEED_PRESETS,
  clampSpeed,
  speedText,
  stepSpeed,
} from '../src/learning-player/learningSpeed';
import {
  CAPTION_BACKGROUNDS,
  CAPTION_COLORS,
  CAPTION_POSITIONS,
  CAPTION_SIZES,
  DEFAULT_CAPTION_STYLE,
  DEFAULT_PICTURE,
  PICTURE_LIMITS,
  ROTATIONS,
  isDefaultPicture,
  nextRotation,
  pictureStyle,
  toCaptionStyle,
  type PictureSettings,
} from '../src/learning-player/learningStyle';

describe('the speeds', () => {
  it('offers ascending presets inside the range, with normal speed among them', () => {
    expect(SPEED_PRESETS[0]).toBe(SPEED_MIN);
    expect(SPEED_PRESETS[SPEED_PRESETS.length - 1]).toBe(SPEED_MAX);
    expect(SPEED_PRESETS).toContain(1);
    expect([...SPEED_PRESETS]).toEqual([...SPEED_PRESETS].sort((a, b) => a - b));
  });

  describe('clampSpeed', () => {
    it.each([
      [1, 1],
      [1.5, 1.5],
      [0.1, 0.25],
      [0, 0.25],
      [-3, 0.25],
      [10, 4],
      [0.25, 0.25],
      [4, 4],
      [1.234, 1.23],
      [1.236, 1.24],
    ])('keeps %d as %d', (rate, expected) => {
      expect(clampSpeed(rate)).toBe(expected);
    });

    it.each([[Number.NaN], [Number.POSITIVE_INFINITY], [Number.NEGATIVE_INFINITY]])('reads %d as normal speed', (rate) => {
      expect(clampSpeed(rate)).toBe(1);
    });
  });

  describe('stepSpeed', () => {
    it('goes to the next preset up or down', () => {
      expect(stepSpeed(1, 1)).toBe(1.25);
      expect(stepSpeed(1, -1)).toBe(0.75);
      expect(stepSpeed(2, 1)).toBe(2.5);
      expect(stepSpeed(2.5, -1)).toBe(2);
    });

    it('stops at the ends', () => {
      expect(stepSpeed(SPEED_MAX, 1)).toBe(SPEED_MAX);
      expect(stepSpeed(SPEED_MIN, -1)).toBe(SPEED_MIN);
    });

    it('steps from a speed between presets to the one beyond it', () => {
      expect(stepSpeed(1.1, 1)).toBe(1.25);
      expect(stepSpeed(1.1, -1)).toBe(1);
    });

    it('works from the clamped speed when the rate is out of range or not a number', () => {
      expect(stepSpeed(10, -1)).toBe(3);
      expect(stepSpeed(10, 1)).toBe(SPEED_MAX);
      expect(stepSpeed(0, 1)).toBe(0.5);
      expect(stepSpeed(0, -1)).toBe(SPEED_MIN);
      expect(stepSpeed(Number.NaN, 1)).toBe(1.25);
      expect(stepSpeed(Number.NaN, -1)).toBe(0.75);
    });
  });

  describe('speedText', () => {
    it.each([
      [1, '1'],
      [1.5, '1.5'],
      [0.25, '0.25'],
      [2, '2'],
      [1.234, '1.23'],
      [100, '4'],
      [Number.NaN, '1'],
    ])('writes %d as %j', (rate, text) => {
      expect(speedText(rate)).toBe(text);
    });
  });
});

describe('toCaptionStyle', () => {
  it('has the default look', () => {
    expect(DEFAULT_CAPTION_STYLE).toEqual({ size: 'md', color: 'white', background: 'dim', position: 'bottom' });
  });

  it('reads a saved style back part by part', () => {
    const saved = { size: 'xl', color: 'cyan', background: 'solid', position: 'top' };
    expect(toCaptionStyle(saved)).toEqual(saved);
    CAPTION_SIZES.forEach((size) => expect(toCaptionStyle({ size }).size).toBe(size));
    CAPTION_COLORS.forEach((color) => expect(toCaptionStyle({ color }).color).toBe(color));
    CAPTION_BACKGROUNDS.forEach((background) => expect(toCaptionStyle({ background }).background).toBe(background));
    CAPTION_POSITIONS.forEach((position) => expect(toCaptionStyle({ position }).position).toBe(position));
  });

  it('puts a wrong part back to its default and keeps the right ones', () => {
    expect(toCaptionStyle({ size: 'lg', color: 'pink', background: 3, position: null })).toEqual({
      size: 'lg',
      color: 'white',
      background: 'dim',
      position: 'bottom',
    });
  });

  it.each([[null], [undefined], ['text'], [7], [[]], [{}]])('uses the default for %j', (value) => {
    expect(toCaptionStyle(value)).toEqual(DEFAULT_CAPTION_STYLE);
  });
});

describe('the picture', () => {
  it('has limits the sliders use', () => {
    expect(PICTURE_LIMITS).toEqual({
      brightness: { min: 50, max: 150 },
      contrast: { min: 50, max: 150 },
      saturation: { min: 0, max: 200 },
      zoom: { min: 100, max: 300 },
    });
  });

  describe('isDefaultPicture', () => {
    it('is true for the defaults, even as a copy', () => {
      expect(isDefaultPicture(DEFAULT_PICTURE)).toBe(true);
      expect(isDefaultPicture({ ...DEFAULT_PICTURE })).toBe(true);
    });

    it.each<[string, Partial<PictureSettings>]>([
      ['brightness', { brightness: 101 }],
      ['contrast', { contrast: 99 }],
      ['saturation', { saturation: 0 }],
      ['zoom', { zoom: 150 }],
      ['flipH', { flipH: true }],
      ['flipV', { flipV: true }],
      ['rotate', { rotate: 90 }],
    ])('is false once %s is changed', (_name, change) => {
      expect(isDefaultPicture({ ...DEFAULT_PICTURE, ...change })).toBe(false);
    });
  });

  describe('nextRotation', () => {
    it('turns a quarter clockwise and comes round', () => {
      expect(ROTATIONS.map(nextRotation)).toEqual([90, 180, 270, 0]);
    });
  });

  describe('pictureStyle', () => {
    it('has no style at all for the default picture', () => {
      expect(pictureStyle(DEFAULT_PICTURE)).toEqual({});
      expect(pictureStyle(DEFAULT_PICTURE, 2)).toEqual({});
    });

    it('writes the filters as fractions and a plain scale', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, brightness: 120, contrast: 90, saturation: 50 })).toEqual({
        filter: 'brightness(1.2) contrast(0.9) saturate(0.5)',
        transform: 'scale(1.000)',
      });
    });

    it('zooms in', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, zoom: 150 }).transform).toBe('scale(1.500)');
    });

    it('flips across and down', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, flipH: true }).transform).toBe('scale(1.000) scaleX(-1)');
      expect(pictureStyle({ ...DEFAULT_PICTURE, flipV: true }).transform).toBe('scale(1.000) scaleY(-1)');
      expect(pictureStyle({ ...DEFAULT_PICTURE, flipH: true, flipV: true }).transform).toBe('scale(1.000) scaleX(-1) scaleY(-1)');
    });

    it('turns before it scales, and shrinks a quarter turn by the aspect ratio', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 90 }, 2).transform).toBe('rotate(90deg) scale(0.500)');
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 270 }, 2).transform).toBe('rotate(270deg) scale(0.500)');
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 90, zoom: 200 }, 2).transform).toBe('rotate(90deg) scale(1.000)');
    });

    it('does not shrink a half turn', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 180 }, 2).transform).toBe('rotate(180deg) scale(1.000)');
    });

    it('does not shrink a turned picture whose aspect ratio is unusable', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 90 }, 0).transform).toBe('rotate(90deg) scale(1.000)');
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 90 }, -1.5).transform).toBe('rotate(90deg) scale(1.000)');
    });

    it('assumes a 16:9 picture when the aspect ratio is not given', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 90 }).transform).toBe(`rotate(90deg) scale(${(9 / 16).toFixed(3)})`);
    });

    it('keeps the default filters when only the transform changed', () => {
      expect(pictureStyle({ ...DEFAULT_PICTURE, rotate: 180 }).filter).toBe('brightness(1) contrast(1) saturate(1)');
    });
  });
});
