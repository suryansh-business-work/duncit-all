import { describe, expect, it } from 'vitest';
import { MIN_ENTRY_FPS, shouldProcessFrame, suggestFps } from '../src/fps';

describe('shouldProcessFrame', () => {
  it('always processes the first frame', () => {
    expect(shouldProcessFrame(null, 0, 10)).toBe(true);
  });

  it('takes every third frame of a 30 fps camera at 10 fps', () => {
    const cameraFrames = Array.from({ length: 30 }, (_, i) => (i * 1000) / 30);
    let last: number | null = null;
    const processed: number[] = [];
    for (const now of cameraFrames) {
      if (shouldProcessFrame(last, now, 10)) {
        last = now;
        processed.push(now);
      }
    }
    expect(processed).toHaveLength(10);
  });

  it('skips a frame that comes too soon for the rate', () => {
    expect(shouldProcessFrame(1000, 1100, 5)).toBe(false);
    expect(shouldProcessFrame(1000, 1185, 5)).toBe(true);
  });
});

describe('suggestFps', () => {
  it('keeps the rate when the phone is cool and keeping up', () => {
    expect(suggestFps(15, 'nominal')).toBe(15);
    expect(suggestFps(10, 'fair', 40)).toBe(10);
    expect(suggestFps(5, 'nominal', undefined, 'tables')).toBe(5);
  });

  describe('a tables-only camera', () => {
    it('steps down one level when the phone is hot, down to 5 fps', () => {
      expect(suggestFps(15, 'serious', undefined, 'tables')).toBe(10);
      expect(suggestFps(10, 'serious', undefined, 'tables')).toBe(5);
      expect(suggestFps(5, 'serious', undefined, 'tables')).toBe(5);
    });

    it('drops to 5 fps at critical', () => {
      expect(suggestFps(15, 'critical', undefined, 'tables')).toBe(5);
    });

    it('steps down when inference takes more than 80% of the frame budget', () => {
      expect(suggestFps(10, 'nominal', 81, 'tables')).toBe(5);
      expect(suggestFps(10, 'nominal', 79, 'tables')).toBe(10);
    });
  });

  describe('an entry (door) camera, the default', () => {
    it('never suggests less than 8 fps: 10 is its floor', () => {
      expect(MIN_ENTRY_FPS).toBeGreaterThanOrEqual(8);
      expect(MIN_ENTRY_FPS).toBe(10);
    });

    it('steps 15 down to 10 when hot or slow, as a tables camera would', () => {
      expect(suggestFps(15, 'serious')).toBe(10);
      expect(suggestFps(15, 'nominal', 55)).toBe(10);
      expect(suggestFps(15, 'nominal', 53)).toBe(15);
    });

    it('holds 10 fps when hot, critical or slow instead of dropping to 5', () => {
      expect(suggestFps(10, 'serious')).toBe(10);
      expect(suggestFps(15, 'critical')).toBe(10);
      expect(suggestFps(10, 'critical', 300, 'entry')).toBe(10);
      expect(suggestFps(10, 'nominal', 95, 'entry')).toBe(10);
    });

    it('brings a door camera found at 5 fps back up to the floor', () => {
      expect(suggestFps(5, 'nominal', undefined, 'entry')).toBe(10);
    });
  });
});
