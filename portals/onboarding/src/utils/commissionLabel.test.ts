import { describe, expect, it } from 'vitest';
import { commissionLabel } from './commissionLabel';

describe('commissionLabel', () => {
  it('formats a positive override as a percentage', () => {
    expect(commissionLabel(12)).toBe('12%');
    expect(commissionLabel(2.5)).toBe('2.5%');
  });

  it('reads a filled-in 0 as 0%', () => {
    expect(commissionLabel(0)).toBe('0%');
  });

  it('falls back to Default when nothing was filled in', () => {
    expect(commissionLabel(null)).toBe('Default');
    expect(commissionLabel(undefined)).toBe('Default');
  });
});
