/**
 * Duncit's GST registration form: the switch, the GSTIN and the rate, with the
 * server's own rules. Assertions on messages are on KEYS.
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { GST_REGISTRATION_PCT_MAX, makeGstRegistrationSchema } from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
  options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key;
const RATE = `finance.gstRegistration.rateInvalid:${JSON.stringify({ max: GST_REGISTRATION_PCT_MAX })}`;
const GSTIN = '27AAAAA0000A1Z5';

const issuesOf = (result: { success: boolean; error?: z.ZodError }) =>
  result.success ? [] : (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}=${issue.message}`);

describe('makeGstRegistrationSchema', () => {
  const schema = makeGstRegistrationSchema(t);

  it('turns registration on with a GSTIN typed in lower case and a rate typed as text', () => {
    expect(schema.parse({ registered: true, gstin: ' 27aaaaa0000a1z5 ', gst_pct: '18' })).toEqual({
      registered: true,
      gstin: GSTIN,
      gst_pct: 18,
    });
  });

  it('stays off with no GSTIN, keeping the rate', () => {
    expect(schema.parse({ registered: false, gstin: '', gst_pct: 18 })).toEqual({ registered: false, gstin: '', gst_pct: 18 });
  });

  it('needs a GSTIN to turn registration on', () => {
    expect(issuesOf(schema.safeParse({ registered: true, gstin: '  ', gst_pct: 18 }))).toEqual([
      'gstin=finance.gstRegistration.gstinRequired',
    ]);
  });

  it('refuses a malformed GSTIN whether registration is on or off', () => {
    for (const registered of [true, false]) {
      expect(issuesOf(schema.safeParse({ registered, gstin: '27AAAAA0000A1Z', gst_pct: 18 }))).toEqual([
        'gstin=finance.gstRegistration.gstinInvalid',
      ]);
    }
  });

  it('takes both ends of the rate range and nothing past them', () => {
    expect(issuesOf(schema.safeParse({ registered: false, gstin: '', gst_pct: 0 }))).toEqual([]);
    expect(issuesOf(schema.safeParse({ registered: false, gstin: '', gst_pct: GST_REGISTRATION_PCT_MAX }))).toEqual([]);
    for (const gst_pct of [-1, GST_REGISTRATION_PCT_MAX + 1, 'abc']) {
      expect(issuesOf(schema.safeParse({ registered: false, gstin: '', gst_pct }))).toEqual([`gst_pct=${RATE}`]);
    }
  });
});
