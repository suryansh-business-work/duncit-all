import { describe, expect, it } from 'vitest';

import { fallbackT } from '../../i18n/fallback';
import { podPriceLabel } from '../podPrice';

const label = (pod: Parameters<typeof podPriceLabel>[0]) => podPriceLabel(pod, (n) => `₹${n}`, fallbackT);

describe('podPriceLabel', () => {
  it('reads Free or the ticket when nothing is due at the venue', () => {
    expect(label({ pod_type: 'FREE', pod_amount: 0 })).toBe('Free');
    expect(label({ pod_type: 'PAID', pod_amount: 250, mandatory_charges_total: 0 })).toBe('₹250');
    expect(label({ pod_type: 'PAID', pod_amount: null })).toBe('₹0');
  });

  it('never reads plain Free when every guest pays at the venue', () => {
    expect(label({ pod_type: 'FREE', pod_amount: 0, mandatory_charges_total: 200 })).toBe('₹200 at venue');
    expect(label({ pod_type: 'PAID', pod_amount: 250, mandatory_charges_total: 200 })).toBe('₹250 + ₹200 at venue');
  });
});
