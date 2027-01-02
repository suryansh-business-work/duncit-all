import { payoutFigures } from '../../walletEntries.service';

/**
 * Gross and deductions on a wallet credit are the figures frozen on its payout,
 * shown only when they add up to what was asked for — never worked out afresh.
 */
type Release = Parameters<typeof payoutFigures>[0];

const release = (over: Record<string, unknown>, breakdown: Record<string, unknown> | null): Release =>
  ({ kind: 'HOST_PAYMENT', amount_requested: 900, breakdown, ...over }) as unknown as Release;

const v2 = { version: 2, share_amount: 1000, commission_pct: 10, commission_amount: 100 };

describe('payoutFigures', () => {
  it('has nothing to show for a credit with no release behind it', () => {
    expect(payoutFigures(undefined, 900)).toEqual({ gross_amount: null, deductions: [] });
  });

  it("names Duncit's commission between the party's share and what was credited", () => {
    expect(payoutFigures(release({}, v2), 900)).toEqual({
      gross_amount: 1000,
      deductions: [{ type: 'COMMISSION', pct: 10, amount: 100 }],
    });
  });

  it('adds the part Finance did not approve as its own line', () => {
    expect(payoutFigures(release({}, v2), 750.5)).toEqual({
      gross_amount: 1000,
      deductions: [
        { type: 'COMMISSION', pct: 10, amount: 100 },
        { type: 'NOT_APPROVED', pct: null, amount: 149.5 },
      ],
    });
  });

  it('leaves out a commission charged on top, which the venue did not pay', () => {
    const onTop = release({ kind: 'VENUE_BILLING', amount_requested: 1000 }, v2);
    expect(payoutFigures(onTop, 1000)).toEqual({ gross_amount: 1000, deductions: [] });
  });

  it('shows no gross when the frozen figures do not add up to the request', () => {
    expect(payoutFigures(release({ amount_requested: 640 }, v2), 600)).toEqual({
      gross_amount: null,
      deductions: [{ type: 'NOT_APPROVED', pct: null, amount: 40 }],
    });
  });

  it('shows no figures for a credit larger than what was asked for', () => {
    expect(payoutFigures(release({}, v2), 950)).toEqual({ gross_amount: null, deductions: [] });
  });

  it('shows only what Finance held back when the payout froze no breakdown', () => {
    expect(payoutFigures(release({}, null), 900)).toEqual({ gross_amount: null, deductions: [] });
    expect(payoutFigures(release({}, null), 800).deductions).toEqual([{ type: 'NOT_APPROVED', pct: null, amount: 100 }]);
  });

  it("reads an older host payout's venue bill, GST and Duncit lines", () => {
    const old = { version: 1, collected_total: 1500, venue_bill: 400, gst_pct: 18, gst_amount: 150, duncit_pct: 5, duncit_amount: 50 };
    expect(payoutFigures(release({}, old), 900)).toEqual({
      gross_amount: 1500,
      deductions: [
        { type: 'VENUE_BILL', pct: null, amount: 400 },
        { type: 'GST', pct: 18, amount: 150 },
        { type: 'DUNCIT_SHARE', pct: 5, amount: 50 },
      ],
    });
  });

  it("reads an older venue payout from the bill, leaving out lines that took nothing", () => {
    const old = { version: 1, venue_bill: 1000, duncit_pct: 10, duncit_amount: 100 };
    expect(payoutFigures(release({ kind: 'VENUE_BILLING' }, old), 900)).toEqual({
      gross_amount: 1000,
      deductions: [{ type: 'DUNCIT_SHARE', pct: 10, amount: 100 }],
    });
  });

  it('names the TDS and TCS withheld, apart from anything Finance did not approve', () => {
    const tax = { tds_amount: 0.9, tcs_amount: 4.5, total_amount: 5.4 };
    expect(payoutFigures(release({ tax }, v2), 894.6)).toEqual({
      gross_amount: 1000,
      deductions: [
        { type: 'COMMISSION', pct: 10, amount: 100 },
        { type: 'TDS', pct: null, amount: 0.9 },
        { type: 'TCS', pct: null, amount: 4.5 },
      ],
    });
    expect(payoutFigures(release({ tax }, v2), 794.6).deductions).toContainEqual({ type: 'NOT_APPROVED', pct: null, amount: 100 });
  });

  it('shows the tax on a seller payout, which froze no breakdown, and no line for a tax that took nothing', () => {
    const tax = { tds_amount: 1, tcs_amount: 0, total_amount: 1 };
    expect(payoutFigures(release({ kind: 'ECOMM_PAYMENT', tax }, null), 899)).toEqual({
      gross_amount: null,
      deductions: [{ type: 'TDS', pct: null, amount: 1 }],
    });
  });

  it('names the GST charged on top of the commission, apart from anything Finance did not approve', () => {
    const doc = release(
      { kind: 'ECOMM_PAYMENT', amount_requested: 1062, commission_invoice: { gst_pct: 18, gst_on_top_amount: 21.24 } },
      null
    );
    const gst = { type: 'COMMISSION_GST', pct: 18, amount: 21.24 };
    expect(payoutFigures(doc, 1040.76).deductions).toEqual([gst]);
    expect(payoutFigures(doc, 28.76).deductions).toEqual([{ type: 'NOT_APPROVED', pct: null, amount: 1012 }, gst]);
  });

  it('shows no GST line where it was inside the commission', () => {
    const doc = release({ commission_invoice: { gst_pct: 18, gst_on_top_amount: 0 } }, v2);
    expect(payoutFigures(doc, 900).deductions).toEqual([{ type: 'COMMISSION', pct: 10, amount: 100 }]);
  });
});
