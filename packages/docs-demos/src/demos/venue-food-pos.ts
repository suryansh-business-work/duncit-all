import { posBill, posCashChange, posSplitByItems, type PosTaxMode } from '@duncit/venue-food/pos';
import { defineDemo } from '../types';

export interface PosMock {
  coffees: number;
  croissants: number;
  percentOff: number;
  taxMode: PosTaxMode;
  gstPct: number;
  tendered: number;
}

/** The counter-bill demo for @duncit/venue-food/pos; kept apart so venue-food.tsx stays small. */
export const posBillDemo = defineDemo<PosMock>({
  id: 'pos-bill',
  title: 'A counter bill, priced the way the server prices it',
  note:
    '@duncit/venue-food/pos: ₹180 cappuccinos with ₹30 oat milk and ₹140 croissants, in whole paise. Change the discount, the GST mode or the cash handed over; the split puts the coffees on one guest and the croissants on another, and the shares always add up to the total.',
  mock: { coffees: 2, croissants: 1, percentOff: 10, taxMode: 'EXCLUSIVE', gstPct: 5, tendered: 60000 },
  compute: (mock) => {
    const lines = [
      { unit_paise: 18000, modifier_paise: [3000], qty: mock.coffees },
      { unit_paise: 14000, qty: mock.croissants },
    ];
    const bill = posBill({ lines, discount: { kind: 'PERCENT', percent: mock.percentOff }, tax: { tax_mode: mock.taxMode, gst_pct: mock.gstPct } });
    return {
      Bill: bill,
      'Change from the cash': posCashChange(bill.total_paise, mock.tendered),
      'Split: coffees | croissants': posSplitByItems([21000 * mock.coffees, 14000 * mock.croissants], [[0], [1]], bill.total_paise),
    };
  },
});
