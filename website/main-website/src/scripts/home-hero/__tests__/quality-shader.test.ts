import { describe, expect, it } from 'vitest';
import { PHONE_MAX_WIDTH, canUseWebGL, pickQuality } from '../quality';
import { FRAGMENT, VERTEX, coverScale } from '../shader';

const desktop = { width: 1440, pixelRatio: 2, reducedMotion: false, saveData: false };

describe('pickQuality', () => {
  it('runs the ripple sharp on a desktop, capped at 2x', () => {
    expect(pickQuality(desktop)).toEqual({ enabled: true, pixelRatio: 2 });
    expect(pickQuality({ ...desktop, pixelRatio: 3 }).pixelRatio).toBe(2);
  });

  it('caps the pixel ratio on a phone or with data saver', () => {
    expect(pickQuality({ ...desktop, width: PHONE_MAX_WIDTH, pixelRatio: 3 }).pixelRatio).toBe(1.5);
    expect(pickQuality({ ...desktop, saveData: true }).pixelRatio).toBe(1.5);
  });

  it('treats a browser that reports no density as 1x', () => {
    expect(pickQuality({ ...desktop, pixelRatio: 0 }).pixelRatio).toBe(1);
  });

  it('keeps the plain photo for reduced motion', () => {
    expect(pickQuality({ ...desktop, reducedMotion: true }).enabled).toBe(false);
  });
});

describe('canUseWebGL', () => {
  const docWith = (getContext: (kind: string) => unknown) => ({ createElement: () => ({ getContext }) }) as unknown as Document;

  it('accepts WebGL 2 or falls back to WebGL 1', () => {
    expect(canUseWebGL(docWith((kind) => (kind === 'webgl2' ? {} : null)))).toBe(true);
    expect(canUseWebGL(docWith((kind) => (kind === 'webgl' ? {} : null)))).toBe(true);
  });

  it('refuses when neither context exists, or asking throws', () => {
    expect(canUseWebGL(docWith(() => null))).toBe(false);
    expect(
      canUseWebGL(
        docWith(() => {
          throw new Error('blocked');
        }),
      ),
    ).toBe(false);
  });
});

describe('coverScale', () => {
  it('leaves a photo alone when it matches the plane', () => {
    expect(coverScale(1, 1)).toEqual([1, 1]);
  });

  it('crops the sides of a wide photo in a square circle', () => {
    // 1408x768 workshop photo in the round hero frame.
    const [x, y] = coverScale(1408 / 768, 1);
    expect(y).toBe(1);
    expect(x).toBeCloseTo(768 / 1408);
  });

  it('crops the top and bottom of a tall photo in a wide plane', () => {
    const [x, y] = coverScale(2 / 3, 2);
    expect(x).toBe(1);
    expect(y).toBeCloseTo(1 / 3);
  });
});

describe('shaders', () => {
  it('declare every uniform the ripple sets', () => {
    for (const name of ['uTexture', 'uCover', 'uMouse', 'uHover', 'uTime', 'uWave']) expect(FRAGMENT).toMatch(new RegExp(`uniform \\w+ ${name};`));
    expect(VERTEX).toContain('vUv = uv');
  });
});
