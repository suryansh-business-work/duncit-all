import { describe, expect, it } from 'vitest';

import { POD_COVER_RATIO, POD_HERO_MAX_HEIGHT, podCoverHeight } from '../src/cover-image';

describe('podCoverHeight', () => {
  it('is the 16:9 height of the width, to the pixel', () => {
    expect(POD_COVER_RATIO).toBeCloseTo(1.7778, 3);
    expect(podCoverHeight(304)).toBe(171);
    expect(podCoverHeight(390)).toBe(219);
    expect(podCoverHeight(0)).toBe(0);
  });

  it('stops growing at the cap on a wide screen', () => {
    expect(podCoverHeight(1200, POD_HERO_MAX_HEIGHT)).toBe(480);
    expect(podCoverHeight(700, POD_HERO_MAX_HEIGHT)).toBe(394);
  });
});
