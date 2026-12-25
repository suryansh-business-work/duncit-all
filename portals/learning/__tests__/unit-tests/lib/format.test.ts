import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatCompact,
  formatCount,
  formatGigabytes,
  formatHours,
  formatMinutes,
  formatPercent,
  formatSpeed,
  secondsToHours, formatStorage } from '../../../src/lib/format';

describe('number formats', () => {
  it('writes hours, minutes, gigabytes, percent, speed and counts the way the reader reads them', () => {
    expect(formatHours(3.5)).toMatch(/^3\.5\s?hr$/);
    expect(formatMinutes(42.4)).toMatch(/^42\s?min$/);
    expect(formatGigabytes(1.5 * 1024 ** 3)).toMatch(/^1\.5\s?GB$/);
    expect(formatPercent(72)).toBe('72%');
    expect(formatSpeed(2.25)).toBe('2.3x');
    expect(formatCount(1234567)).toBe('1,234,567');
  });

  it('shortens big counts', () => {
    expect(formatCompact(1200)).toBe('1.2K');
    expect(formatCompact(7)).toBe('7');
  });

  it('shows 0 for a figure that is not a number', () => {
    expect(formatCount(Number.NaN)).toBe('0');
    expect(formatHours(Number.POSITIVE_INFINITY)).toMatch(/^0\s?hr$/);
  });

  it('turns seconds into hours', () => {
    expect(secondsToHours(5400)).toBe(1.5);
  });
});

describe('formatClock', () => {
  it('writes m:ss under an hour and h:mm:ss from an hour', () => {
    expect(formatClock(125)).toBe('2:05');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(formatClock(0)).toBe('0:00');
  });

  it('treats a negative or non-numeric length as 0', () => {
    expect(formatClock(-4)).toBe('0:00');
    expect(formatClock(Number.NaN)).toBe('0:00');
  });
});

describe('formatStorage', () => {
  it('is in gigabytes, in smaller units when those would read 0 GB, and nothing when no size is recorded', () => {
    expect(formatStorage(2 * 1024 ** 3)).toBe('2 GB');
    expect(formatStorage(5 * 1024 * 1024)).toBe('5 MB');
    expect(formatStorage(0)).toBeNull();
    expect(formatStorage(null)).toBeNull();
    expect(formatStorage(undefined)).toBeNull();
  });
});
