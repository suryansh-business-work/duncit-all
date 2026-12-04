import { describe, expect, it } from 'vitest';
import { hostCategoryPath, hostPayoutLines, hostPayoutTotal } from '../src/host-payout';

/** A v2 (money waterfall) breakdown: ₹900 share, 10 % commission, ₹810 payout. */
const V2 = { version: 2, share_amount: 900, commission_pct: 10, commission_amount: 90, payout_amount: 810 };
/** A legacy breakdown: venue bill, GST and Duncit's cut, 70 % to the host. */
const V1 = {
  version: 1,
  venue_bill: 300,
  gst_pct: 18,
  gst_amount: 54,
  duncit_pct: 12,
  duncit_amount: 120,
  payout_pct: 70,
  payout_amount: 526,
};

describe('hostPayoutLines', () => {
  it('reads a v2 breakdown as your amount, then the commission with its rate', () => {
    expect(hostPayoutLines(V2)).toEqual([
      { key: 'mweb.hostManage.yourAmount2', value: 900 },
      { key: 'mweb.hostManage.commissionPct', vars: { pct: 10 }, value: 90 },
    ]);
  });

  it('reads a legacy breakdown as venue bill, GST and Duncit, each rate in its label', () => {
    expect(hostPayoutLines(V1)).toEqual([
      { key: 'mweb.hostManage.venueBill', value: 300 },
      { key: 'mweb.hostManage.gstPct', vars: { pct: 18 }, value: 54 },
      { key: 'mweb.hostManage.duncitTakenPct', vars: { pct: 12 }, value: 120 },
    ]);
  });

  it('shows no lines for a payout raised before breakdowns existed', () => {
    expect(hostPayoutLines(null)).toEqual([]);
    expect(hostPayoutLines(undefined)).toEqual([]);
  });

  it('writes a missing figure or version as 0, so a gap never prints NaN', () => {
    expect(hostPayoutLines({})).toEqual([
      { key: 'mweb.hostManage.venueBill', value: 0 },
      { key: 'mweb.hostManage.gstPct', vars: { pct: 0 }, value: 0 },
      { key: 'mweb.hostManage.duncitTakenPct', vars: { pct: 0 }, value: 0 },
    ]);
  });
});

describe('hostPayoutTotal', () => {
  it('pays what Finance approved, over the breakdown and the request', () => {
    expect(hostPayoutTotal({ approved_amount: 800, amount_requested: 820, breakdown: V2 })).toEqual({
      key: 'mweb.hostManage.payout',
      value: 800,
    });
  });

  it('falls back to the breakdown, then to the request', () => {
    expect(hostPayoutTotal({ approved_amount: null, amount_requested: 820, breakdown: V2 }).value).toBe(810);
    expect(hostPayoutTotal({ amount_requested: 820, breakdown: { version: 2 } }).value).toBe(820);
  });

  it('labels a legacy payout "Your Commission" with its rate, and one with no breakdown without', () => {
    expect(hostPayoutTotal({ amount_requested: 500, breakdown: V1 })).toEqual({
      key: 'mweb.hostManage.yourCommissionPct',
      vars: { pct: 70 },
      value: 526,
    });
    expect(hostPayoutTotal({ amount_requested: 500 })).toEqual({ key: 'mweb.hostManage.yourCommission', value: 500 });
  });

  it('reads a payout with no amount at all as 0', () => {
    expect(hostPayoutTotal({}).value).toBe(0);
  });
});

describe('hostCategoryPath', () => {
  it('joins the three levels with › and drops the empty ones', () => {
    expect(hostCategoryPath({ super_category_name: 'Sports', category_name: 'Racket', sub_category_name: 'Badminton' })).toBe(
      'Sports › Racket › Badminton',
    );
    expect(hostCategoryPath({ super_category_name: 'Art', category_name: '', sub_category_name: null })).toBe('Art');
  });
});
