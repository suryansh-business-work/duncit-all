import { describe, expect, it } from 'vitest';
import { gstRegistrationDemo } from '../src/demos/forms/gst-registration-demo';

/** The GST registration demo the Tech portal's Package Documentation runs, for its mock and for edited ones. */

type Answer = { Verdict: unknown };
const demo = gstRegistrationDemo as unknown as { mock: Record<string, unknown>; compute: (mock: unknown) => Answer };

describe('forms demos — gst-registration', () => {
  it('accepts the sample and upper-cases the GSTIN, as the server stores it', () => {
    expect(demo.compute(demo.mock).Verdict).toEqual({ registered: true, gstin: '27AAAAA0000A1Z5', gst_pct: 18 });
  });

  it('refuses to turn GST on without a GSTIN, naming the field', () => {
    expect(demo.compute({ ...demo.mock, gstin: '' }).Verdict).toEqual(['gstin — finance.gstRegistration.gstinRequired']);
  });

  it('takes a blank GSTIN while not registered', () => {
    expect(demo.compute({ registered: false, gstin: '', gst_pct: '0' }).Verdict).toEqual({ registered: false, gstin: '', gst_pct: 0 });
  });
});
