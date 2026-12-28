import { describe, expect, it } from 'vitest';
import { venueStatusColor } from '../venueStatusColor';

describe('venueStatusColor', () => {
  it.each([
    ['APPROVED', 'success'],
    ['REJECTED', 'error'],
    ['SUBMITTED', 'warning'],
    ['DRAFT', 'warning'],
    [null, 'warning'],
  ] as const)('shows %s as %s', (status, colour) => {
    expect(venueStatusColor(status)).toBe(colour);
  });
});
