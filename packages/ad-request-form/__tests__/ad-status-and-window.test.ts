import { describe, expect, it } from 'vitest';
import { AD_STATUS_COLORS, AD_STATUS_VALUES } from '../src/ad-options';

describe('AD_STATUS_COLORS', () => {
  it('has a chip colour for every review state', () => {
    expect(Object.keys(AD_STATUS_COLORS).sort()).toEqual([...AD_STATUS_VALUES].sort());
    expect(AD_STATUS_COLORS.LIVE).toBe('success');
    expect(AD_STATUS_COLORS.REJECTED).toBe('error');
  });
});
