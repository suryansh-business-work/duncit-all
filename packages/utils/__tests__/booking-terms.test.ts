import { describe, expect, it } from 'vitest';
import { BOOKING_TERMS_SDL, REFUND_POLICY_SLUG, backoutRefundPerSpot } from '../src/booking-terms';

describe('booking terms', () => {
  it.each([
    [500, 15, 425],
    [99.99, 15, 84.99],
    [500, 0, 500],
    [500, 100, 0],
    [500, 140, 0],
    [500, -5, 500],
  ])('gives back %d less %d%% as %d', (price, pct, back) => {
    expect(backoutRefundPerSpot(price, pct)).toBe(back);
  });

  it('asks for the money terms and every supplier fact in one operation', () => {
    expect(BOOKING_TERMS_SDL.match(/query /g)).toHaveLength(1);
    for (const field of ['refund_days', 'backout_deduction_pct', 'min_paid_guests', 'legal_name', 'gstin']) {
      expect(BOOKING_TERMS_SDL).toContain(field);
    }
    expect(REFUND_POLICY_SLUG).toBe('refund-cancellation-policy');
  });
});
