import { describe, expect, it } from 'vitest';
import { LOW_QUALITY_SCORE, isLowQualityLead } from '../src/schemas/lead-quality-row';

describe('isLowQualityLead', () => {
  it('marks a lead scoring below 50', () => {
    expect(LOW_QUALITY_SCORE).toBe(50);
    expect(isLowQualityLead(0)).toBe(true);
    expect(isLowQualityLead(49.99)).toBe(true);
  });

  it('leaves a lead scoring 50 or more unmarked', () => {
    expect(isLowQualityLead(50)).toBe(false);
    expect(isLowQualityLead(87)).toBe(false);
  });

  it('leaves an unscored lead unmarked', () => {
    expect(isLowQualityLead(null)).toBe(false);
    expect(isLowQualityLead(undefined)).toBe(false);
    expect(isLowQualityLead(Number.NaN)).toBe(false);
  });
});
