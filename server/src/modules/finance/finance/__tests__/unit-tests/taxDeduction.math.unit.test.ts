import {
  approvedGrossPaise,
  financialYearOf,
  gstInsidePaise,
  isIndividualOrHuf,
  monthRange,
  pctOfPaise,
  tcsDue,
  tdsDue,
} from '../../taxDeduction.math';
import { TAX_DEDUCTION_DEFAULTS, taxDeductionSettingsOf } from '../../taxDeduction.model';

type Release = Parameters<typeof approvedGrossPaise>[0];

const rules = { ...TAX_DEDUCTION_DEFAULTS };
const PERSON = 'ABCPE1234F';
const COMPANY = 'ABCCE1234F';
const year = { priorPaise: 0, deferredPaise: 0, hasDeducted: false };

describe('pctOfPaise', () => {
  it('rounds half a paisa up and keeps three decimals of the rate exact', () => {
    expect(pctOfPaise(500, 0.1)).toBe(1); // 0.5 paise
    expect(pctOfPaise(499, 0.1)).toBe(0);
    expect(pctOfPaise(100_000, 0.1)).toBe(100);
    expect(pctOfPaise(10_050, 0.5)).toBe(50); // 50.25 paise
    expect(pctOfPaise(0, 5)).toBe(0);
    expect(pctOfPaise(12_345, 0)).toBe(0);
  });
});

describe('isIndividualOrHuf', () => {
  it('reads the fourth letter of the PAN', () => {
    expect(isIndividualOrHuf(PERSON)).toBe(true);
    expect(isIndividualOrHuf('ABCHE1234F')).toBe(true);
    expect(isIndividualOrHuf(COMPANY)).toBe(false);
  });
});

describe('tdsDue', () => {
  it('takes the no-PAN rate from the first rupee', () => {
    expect(tdsDue(rules, { ...year, taxablePaise: 100_000, pan: '' })).toEqual({ status: 'DEDUCTED', ratePct: 5, duePaise: 5_000 });
  });

  it('takes nothing from an individual at exactly the threshold, and starts one paisa over it', () => {
    const at = { ...year, pan: PERSON, priorPaise: 49_999_900, deferredPaise: 49_999_900, taxablePaise: 100 };
    expect(tdsDue(rules, at)).toEqual({ status: 'BELOW_THRESHOLD', ratePct: 0.1, duePaise: 0 });
    // 0.1% of this payout (101 paise) and of the ₹4,99,999 before it.
    expect(tdsDue(rules, { ...at, taxablePaise: 101 })).toEqual({ status: 'DEDUCTED', ratePct: 0.1, duePaise: 50_000 });
  });

  it('catches the earlier sales up only once, and only when Finance asks for it', () => {
    const over = { pan: PERSON, priorPaise: 60_000_000, deferredPaise: 40_000_000, hasDeducted: true, taxablePaise: 100_000 };
    expect(tdsDue(rules, over).duePaise).toBe(100);
    const first = { ...over, hasDeducted: false };
    expect(tdsDue(rules, first).duePaise).toBe(100 + 40_000);
    expect(tdsDue({ ...rules, tds_catch_up: false }, first).duePaise).toBe(100);
  });

  it('has no threshold for a company, and never catches one up', () => {
    expect(tdsDue(rules, { ...year, pan: COMPANY, deferredPaise: 500_000, taxablePaise: 100_000 })).toEqual({
      status: 'DEDUCTED',
      ratePct: 0.1,
      duePaise: 100,
    });
  });
});

describe('tcsDue', () => {
  const registered = { taxablePaise: 100_000, gstin: '27AAAAA0000A1Z5', composition: false };

  it('collects only from a registered supplier outside composition', () => {
    expect(tcsDue(0.5, registered)).toEqual({ status: 'COLLECTED', ratePct: 0.5, duePaise: 500 });
    expect(tcsDue(0.5, { ...registered, gstin: '' })).toEqual({ status: 'PAYEE_NOT_REGISTERED', ratePct: 0, duePaise: 0 });
    expect(tcsDue(0.5, { ...registered, composition: true })).toEqual({ status: 'COMPOSITION', ratePct: 0, duePaise: 0 });
  });
});

describe('approvedGrossPaise', () => {
  const release = (over: Record<string, unknown>): Release =>
    ({ kind: 'HOST_PAYMENT', amount_requested: 900, breakdown: null, ...over }) as unknown as Release;
  const v2 = { version: 2, share_amount: 1000, commission_amount: 100, net_amount: 1500 };

  it("is the party's share before commission, or all the net ticket money for a host when Finance says so", () => {
    expect(approvedGrossPaise(release({ breakdown: v2 }), 'HOST_SHARE')).toBe(100_000);
    expect(approvedGrossPaise(release({ breakdown: v2 }), 'TICKET_SALES')).toBe(150_000);
    const v1 = { version: 1, collected_total: 1180, gst_amount: 180 };
    expect(approvedGrossPaise(release({ breakdown: v1 }), 'TICKET_SALES')).toBe(100_000);
    expect(approvedGrossPaise(release({ breakdown: v1 }), 'HOST_SHARE')).toBe(90_000);
  });

  it('adds back a commission carved out of the venue price, and only then', () => {
    const venue = { kind: 'VENUE_BILLING', breakdown: { ...v2, venue_commission_inclusive: true } };
    expect(approvedGrossPaise(release(venue), 'HOST_SHARE')).toBe(110_000);
    expect(approvedGrossPaise(release({ kind: 'VENUE_BILLING', breakdown: v2 }), 'HOST_SHARE')).toBe(100_000);
  });

  it("is what buyers paid for a seller's goods, and the request when that was not recorded", () => {
    expect(approvedGrossPaise(release({ kind: 'ECOMM_PAYMENT', sale_gross_amount: 1050 }), 'HOST_SHARE')).toBe(105_000);
    expect(approvedGrossPaise(release({ kind: 'ECOMM_PAYMENT', sale_gross_amount: null }), 'HOST_SHARE')).toBe(90_000);
  });

  it('scales with a part approval, and is nothing for nothing', () => {
    expect(approvedGrossPaise(release({ breakdown: v2, approved_amount: 450 }), 'HOST_SHARE')).toBe(50_000);
    expect(approvedGrossPaise(release({ amount_requested: 0 }), 'HOST_SHARE')).toBe(0);
    expect(approvedGrossPaise(release({ breakdown: { version: 2, share_amount: -50 } }), 'HOST_SHARE')).toBe(0);
  });
});

describe('dates and GST', () => {
  it('takes the GST out of a GST-inclusive amount', () => {
    expect(gstInsidePaise(118_000, 18)).toBe(18_000);
    expect(gstInsidePaise(118_000, 0)).toBe(0);
  });

  it('turns the financial year at midnight Indian time on 1 April', () => {
    // 31 March 23:59 IST and 1 April 00:00 IST.
    expect(financialYearOf(new Date('2027-03-31T18:29:00Z')).label).toBe('2026-27');
    const next = financialYearOf(new Date('2027-03-31T18:30:00Z'));
    expect(next.label).toBe('2027-28');
    expect(next.from.toISOString()).toBe('2027-03-31T18:30:00.000Z');
    expect(next.to.toISOString()).toBe('2028-03-31T18:30:00.000Z');
  });

  it('reads a month as Indian calendar dates and refuses anything else', () => {
    expect(monthRange('2026-12')).toEqual({ from: new Date('2026-11-30T18:30:00Z'), to: new Date('2026-12-31T18:30:00Z') });
    expect(monthRange('2026-04')?.to).toEqual(new Date('2026-04-30T18:30:00Z'));
    for (const bad of ['2026-13', '2026-1', '26-04', '', '2026-04-01']) expect(monthRange(bad)).toBeNull();
  });
});

describe('taxDeductionSettingsOf', () => {
  it('reads a record written before the settings existed with both taxes off', () => {
    expect(taxDeductionSettingsOf({})).toEqual(TAX_DEDUCTION_DEFAULTS);
    expect(taxDeductionSettingsOf({ tax_deductions: { tds_rate_pct: 1 } })).toMatchObject({ tds_enabled: false, tds_rate_pct: 1 });
  });
});
