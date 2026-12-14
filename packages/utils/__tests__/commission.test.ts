import { describe, expect, it } from 'vitest';
import { commissionLabel, commissionText, commissionValue, isCommissionText } from '../src';

describe('optional commission', () => {
  it('keeps nothing filled in apart from a real 0', () => {
    expect(commissionText(null)).toBe('');
    expect(commissionText(undefined)).toBe('');
    expect(commissionText(0)).toBe('0');
    expect(commissionText(12.5)).toBe('12.5');
    expect(commissionValue('')).toBeNull();
    expect(commissionValue('   ')).toBeNull();
    expect(commissionValue('0')).toBe(0);
    expect(commissionValue('12.5')).toBe(12.5);
  });

  it('allows empty or 0 to 100, both ends included', () => {
    for (const ok of ['', '0', '100', '7.25']) expect(isCommissionText(ok)).toBe(true);
    for (const bad of ['-1', '100.5', 'abc']) expect(isCommissionText(bad)).toBe(false);
  });

  it('labels a filled-in 0 as 0% and only an unfilled one with the fallback', () => {
    expect(commissionLabel(0, 'Platform default')).toBe('0%');
    expect(commissionLabel(12, 'Platform default')).toBe('12%');
    expect(commissionLabel(null, 'Platform default')).toBe('Platform default');
    expect(commissionLabel(undefined, 'Platform default')).toBe('Platform default');
  });
});
