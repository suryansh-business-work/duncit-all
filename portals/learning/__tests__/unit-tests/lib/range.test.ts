import { describe, expect, it } from 'vitest';
import { defaultRange, isDayKey, MAX_REPORT_DAYS, rangeProblem } from '../../../src/lib/range';

describe('isDayKey', () => {
  it('accepts a real day written yyyy-MM-dd', () => {
    expect(isDayKey('2026-12-24')).toBe(true);
  });

  it('refuses text, impossible days, other shapes and nothing', () => {
    expect(isDayKey('2026-02-30')).toBe(false);
    expect(isDayKey('24-12-2026')).toBe(false);
    expect(isDayKey('soon')).toBe(false);
    expect(isDayKey('')).toBe(false);
    expect(isDayKey(null)).toBe(false);
  });
});

describe('defaultRange', () => {
  it('is the last 30 days ending on the given day', () => {
    expect(defaultRange('2026-12-24')).toEqual({ from: '2026-11-25', to: '2026-12-24' });
  });
});

describe('rangeProblem', () => {
  it('is null for one day and for a range up to the longest', () => {
    expect(rangeProblem('2026-12-24', '2026-12-24')).toBeNull();
    expect(rangeProblem('2026-01-01', '2026-12-31')).toBeNull();
  });

  it('says the order is wrong when the start is after the end', () => {
    expect(rangeProblem('2026-12-25', '2026-12-24')).toBe('order');
  });

  it('says it is too long past the longest range', () => {
    expect(MAX_REPORT_DAYS).toBe(366);
    expect(rangeProblem('2024-12-01', '2026-12-31')).toBe('tooLong');
  });
});
