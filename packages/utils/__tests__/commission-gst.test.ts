import { describe, expect, it } from 'vitest';
import { commissionGstNote } from '../src/commission-gst';

describe('commissionGstNote', () => {
  it('says the GST is inside the commission', () => {
    expect(commissionGstNote({ charged: true, on_top: false, rate_pct: 18 })).toEqual({
      key: 'partners.listProductsPage.commissionGstIncluded',
      pct: 18,
      onTop: false,
    });
  });

  it('says the GST is charged on top and taken from the payout', () => {
    expect(commissionGstNote({ charged: true, on_top: true, rate_pct: 12 })).toEqual({
      key: 'partners.listProductsPage.commissionGstOnTop',
      pct: 12,
      onTop: true,
    });
  });

  it.each([null, undefined, { charged: false, on_top: false, rate_pct: 18 }])(
    'says nothing while no GST is charged (%j)',
    (terms) => {
      expect(commissionGstNote(terms)).toBeNull();
    }
  );
});
