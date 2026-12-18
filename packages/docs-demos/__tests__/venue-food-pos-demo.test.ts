import { describe, expect, it } from 'vitest';
import venueFood from '../src/demos/venue-food';

/** The counter-bill demo the Tech portal's Package Documentation runs for @duncit/venue-food/pos. */

const posDemo = () => {
  const found = venueFood.demos.find((d) => d.id === 'pos-bill');
  if (!found?.compute) throw new Error('no computed demo pos-bill');
  return { mock: found.mock as Record<string, unknown>, compute: found.compute };
};

describe('venue-food pos-bill demo', () => {
  it('prices two oat cappuccinos and a croissant with 10% off and 5% GST on top', () => {
    const { mock, compute } = posDemo();
    expect(compute(mock)).toEqual({
      Bill: { subtotal_paise: 56000, discount_paise: 5600, net_paise: 50400, taxable_paise: 50400, tax_paise: 2520, total_paise: 52920 },
      'Change from the cash': 7080,
      // 42000 : 14000 of the subtotal is 3 : 1 of the total.
      'Split: coffees | croissants': [39690, 13230],
    });
  });

  it('keeps the total when the GST is inside the price, and the split still adds up to it', () => {
    const { mock, compute } = posDemo();
    const result = compute({ ...mock, taxMode: 'INCLUSIVE', percentOff: 0, coffees: 1, croissants: 2 }) as {
      Bill: { total_paise: number; tax_paise: number };
      'Split: coffees | croissants': number[];
    };
    expect(result.Bill).toMatchObject({ total_paise: 49000, tax_paise: 2333 });
    expect(result['Split: coffees | croissants'].reduce((a, b) => a + b, 0)).toBe(49000);
  });

  it('refuses cash that does not cover the bill instead of showing negative change', () => {
    const { mock, compute } = posDemo();
    expect(() => compute({ ...mock, tendered: 50000 })).toThrow('The cash received is less than the amount due');
  });
});
