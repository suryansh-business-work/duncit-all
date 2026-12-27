import type { BreakdownRates } from '../../breakdown.math';
import {
  assertBusinessGstin,
  effectiveGstPct,
  gstRegistrationOf,
  isGstRegistered,
  isValidGstin,
  normalizeGstin,
  venueGstPct,
} from '../../gstRegistration';
import { chargedGstPct, withChargedGst } from '../../settlement.service';

/**
 * The GST registration rule on its own: who is charged GST, what a GSTIN must
 * look like, and which rate a pod settles at.
 */
const GSTIN = '27AAAAA0000A1Z5';
const updated_at = new Date('2026-12-10T00:00:00Z');

describe('isGstRegistered', () => {
  it('follows the switch once it is set, whatever the rate and GSTIN', () => {
    expect(isGstRegistered({ gst_registered: true, gst_pct: 0, business_gstin: '' })).toBe(true);
    expect(isGstRegistered({ gst_registered: false, gst_pct: 18, business_gstin: GSTIN })).toBe(false);
  });

  it('reads a document saved before the switch as registered when it already charges GST or holds a GSTIN', () => {
    expect(isGstRegistered({ gst_registered: null, gst_pct: 18, business_gstin: '' })).toBe(true);
    expect(isGstRegistered({ gst_registered: undefined, gst_pct: 0, business_gstin: ' 27aaaaa0000a1z5 ' })).toBe(true);
  });

  it('reads a legacy document charging 0% with no valid GSTIN as not registered', () => {
    expect(isGstRegistered({ gst_registered: null, gst_pct: 0, business_gstin: '' })).toBe(false);
    expect(isGstRegistered({ gst_registered: null, gst_pct: 0, business_gstin: 'NOT-A-GSTIN' })).toBe(false);
  });
});

describe('effectiveGstPct', () => {
  it('is the configured rate while registered and 0 while not', () => {
    expect(effectiveGstPct({ gst_registered: true, gst_pct: 18, business_gstin: GSTIN })).toBe(18);
    expect(effectiveGstPct({ gst_registered: false, gst_pct: 18, business_gstin: GSTIN })).toBe(0);
  });

  it('never goes below 0 and treats a missing rate as 0', () => {
    expect(effectiveGstPct({ gst_registered: true, gst_pct: -5, business_gstin: GSTIN })).toBe(0);
    expect(effectiveGstPct({ gst_registered: true, gst_pct: Number.NaN, business_gstin: GSTIN })).toBe(0);
  });

  it('charges a legacy document exactly what it charged before the switch existed', () => {
    expect(effectiveGstPct({ gst_registered: null, gst_pct: 18, business_gstin: '' })).toBe(18);
    expect(effectiveGstPct({ gst_registered: null, gst_pct: 0, business_gstin: '' })).toBe(0);
  });
});

describe('venueGstPct', () => {
  it('lets a venue with a valid GSTIN charge the rate it is given', () => {
    expect(venueGstPct(5, GSTIN)).toBe(5);
    expect(venueGstPct(18, ' 27aaaaa0000a1z5 ')).toBe(18);
  });

  it('charges nothing for a venue with no GSTIN, or one that is not a GSTIN', () => {
    for (const gstin of ['', null, undefined, 'APPLIED-FOR', '27AAAAA0000A1Z']) expect(venueGstPct(18, gstin)).toBe(0);
  });

  it('reads a rate that is missing or below 0 as none', () => {
    for (const pct of [undefined, null, -5, 'abc']) expect(venueGstPct(pct, GSTIN)).toBe(0);
  });
});

describe('GSTIN format', () => {
  it('trims and upper-cases what is typed, and reads a non-string as blank', () => {
    expect(normalizeGstin(' 27aaaaa0000a1z5 ')).toBe(GSTIN);
    expect(normalizeGstin(42)).toBe('');
    expect(normalizeGstin(undefined)).toBe('');
  });

  it('accepts a 15-character GSTIN and refuses short, long or malformed ones', () => {
    expect(isValidGstin(GSTIN)).toBe(true);
    expect(isValidGstin('27AAAAA0000A1Z')).toBe(false);
    expect(isValidGstin('27AAAAA0000A1Z55')).toBe(false);
    expect(isValidGstin('27AAAAA0000A1X5')).toBe(false);
    expect(isValidGstin('')).toBe(false);
  });
});

describe('gstRegistrationOf', () => {
  it('reports a registered business with its GSTIN and the rate it charges', () => {
    expect(gstRegistrationOf({ gst_registered: true, gst_pct: 18, business_gstin: GSTIN, updated_at })).toEqual({
      registered: true,
      gstin: GSTIN,
      gst_pct: 18,
      effective_gst_pct: 18,
      collecting_without_gstin: false,
      updated_at: '2026-12-10T00:00:00.000Z',
    });
  });

  it('keeps the configured rate while off but charges nothing, with no warning', () => {
    expect(gstRegistrationOf({ gst_registered: false, gst_pct: 18, business_gstin: '', updated_at })).toMatchObject({
      registered: false,
      gst_pct: 18,
      effective_gst_pct: 0,
      collecting_without_gstin: false,
    });
  });

  it('warns when GST is charged with no valid GSTIN on file (a legacy document)', () => {
    expect(gstRegistrationOf({ gst_registered: null, gst_pct: 18, business_gstin: '', updated_at })).toMatchObject({
      registered: true,
      effective_gst_pct: 18,
      collecting_without_gstin: true,
    });
    expect(gstRegistrationOf({ gst_registered: true, gst_pct: 18, business_gstin: 'NOT-A-GSTIN', updated_at })).toMatchObject({
      collecting_without_gstin: true,
    });
  });

  it('gives no warning at a 0% rate even without a GSTIN', () => {
    expect(gstRegistrationOf({ gst_registered: true, gst_pct: 0, business_gstin: '', updated_at })).toMatchObject({
      registered: true,
      collecting_without_gstin: false,
    });
  });
});

describe('assertBusinessGstin', () => {
  it('returns a valid GSTIN normalised, and allows blank unless the switch is explicitly on', () => {
    expect(assertBusinessGstin(' 27aaaaa0000a1z5', { gst_registered: true })).toBe(GSTIN);
    expect(assertBusinessGstin('', { gst_registered: false })).toBe('');
    expect(assertBusinessGstin('  ', { gst_registered: null })).toBe('');
  });

  it('refuses a malformed GSTIN', () => {
    expect(() => assertBusinessGstin('12345', { gst_registered: false })).toThrow('Enter a valid 15-character GSTIN');
  });

  it('refuses to blank the GSTIN while GST registration is on', () => {
    expect(() => assertBusinessGstin('', { gst_registered: true })).toThrow(
      'Turn off GST registration before removing the GSTIN'
    );
  });
});

describe('chargedGstPct', () => {
  it('is the rate every payment on the pod was charged at', () => {
    expect(chargedGstPct([{ gst_pct: 18 }, { gst_pct: 18 }])).toBe(18);
    expect(chargedGstPct([{ gst_pct: 0 }])).toBe(0);
  });

  it('is null with no payments, mixed rates, or a payment that never stored a rate', () => {
    expect(chargedGstPct([])).toBeNull();
    expect(chargedGstPct([{ gst_pct: 18 }, { gst_pct: 0 }])).toBeNull();
    expect(chargedGstPct([{ gst_pct: 18 }, {}])).toBeNull();
    expect(chargedGstPct([{ gst_pct: Number.NaN }])).toBeNull();
  });
});

describe('withChargedGst', () => {
  const rates: BreakdownRates = {
    gst_percent: 18,
    platform_fee_percent: 5,
    host_commission_percent: 10,
    venue_commission_percent: 10,
    club_admin_percent: 3,
  };

  it('swaps in the charged rate and leaves every other rate alone', () => {
    expect(withChargedGst(rates, 0)).toEqual({ ...rates, gst_percent: 0 });
  });

  it('keeps the rates as they are when there is no single charged rate', () => {
    expect(withChargedGst(rates, null)).toBe(rates);
  });
});
