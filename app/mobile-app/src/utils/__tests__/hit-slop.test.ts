import { hitSlopFor, TEXT_TARGET } from '@/utils/hit-slop';

describe('touch targets', () => {
  it('widens a small control to 44 points, rounding up', () => {
    expect(hitSlopFor(20)).toBe(12);
    expect(hitSlopFor(33)).toBe(6);
    expect(33 + 2 * hitSlopFor(33)).toBeGreaterThanOrEqual(44);
  });

  it('adds nothing to a control that is already large enough', () => {
    expect(hitSlopFor(44)).toBe(0);
    expect(hitSlopFor(60)).toBe(0);
  });

  it('gives a stand-alone text link 44 points of height of its own', () => {
    expect(TEXT_TARGET.lineHeight + 2 * TEXT_TARGET.paddingVertical).toBe(44);
  });
});
