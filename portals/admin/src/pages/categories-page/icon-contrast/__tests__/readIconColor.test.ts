import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readIconColor } from '../readIconColor';

type Outcome = 'load' | 'error';

/** An Image stand-in that loads or fails as soon as its src is set. */
function stubImage(outcome: Outcome) {
  const made: { crossOrigin: string; src: string }[] = [];
  class FakeImage {
    crossOrigin = '';
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(value: string) {
      made.push({ crossOrigin: this.crossOrigin, src: value });
      queueMicrotask(() => (outcome === 'load' ? this.onload?.() : this.onerror?.()));
    }
  }
  vi.stubGlobal('Image', FakeImage);
  return made;
}

/** A 2D context whose bitmap is one colour everywhere. */
function stubContext(rgba: [number, number, number, number]) {
  const drawImage = vi.fn();
  const getImageData = vi.fn((_x: number, _y: number, w: number, h: number) => ({
    data: Uint8ClampedArray.from({ length: w * h * 4 }, (_v, i) => rgba[i % 4]),
  }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage, getImageData } as never);
  return { drawImage, getImageData };
}

describe('readIconColor', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  it('reads the image cross-origin and returns its average visible colour', async () => {
    const made = stubImage('load');
    const ctx = stubContext([16, 32, 48, 255]);
    await expect(readIconColor('https://cdn/icon.png')).resolves.toBe('#102030');
    expect(made).toEqual([{ crossOrigin: 'anonymous', src: 'https://cdn/icon.png' }]);
    expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, 64, 64);
  });

  it('returns null for a fully transparent image', async () => {
    stubImage('load');
    stubContext([255, 255, 255, 0]);
    await expect(readIconColor('https://cdn/blank.png')).resolves.toBeNull();
  });

  it('rejects when the image does not load', async () => {
    stubImage('error');
    await expect(readIconColor('https://cdn/missing.png')).rejects.toThrow('Could not load the icon image https://cdn/missing.png');
  });

  it('rejects when the host refuses cross-origin reads', async () => {
    stubImage('load');
    const ctx = stubContext([0, 0, 0, 255]);
    ctx.getImageData.mockImplementation(() => {
      throw new DOMException('The canvas has been tainted', 'SecurityError');
    });
    await expect(readIconColor('https://other/icon.png')).rejects.toThrow('tainted');
  });

  it('wraps a non-Error throw in an Error', async () => {
    stubImage('load');
    const ctx = stubContext([0, 0, 0, 255]);
    class DecodeFailure {
      toString() {
        return 'decode failed';
      }
    }
    ctx.drawImage.mockImplementation(() => {
      throw new DecodeFailure();
    });
    await expect(readIconColor('https://cdn/icon.png')).rejects.toThrow('decode failed');
  });

  it('rejects when the browser has no 2D canvas', async () => {
    stubImage('load');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(readIconColor('https://cdn/icon.png')).rejects.toThrow('canvas-2d-unavailable');
  });
});
