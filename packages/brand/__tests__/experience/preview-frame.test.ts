import { describe, expect, it } from 'vitest';
import { previewFrameAncestors } from '../../src/experience/preview-flag';

describe('who may frame a campaign or occasion preview', () => {
  it('is the Marketing console in production', () => {
    expect(previewFrameAncestors(true)).toBe("frame-ancestors 'self' https://marketing.duncit.com https://staging.marketing.duncit.com");
  });

  it('adds the local console outside production', () => {
    expect(previewFrameAncestors(false)).toBe("frame-ancestors 'self' https://marketing.duncit.com https://staging.marketing.duncit.com http://localhost:2015");
  });
});
