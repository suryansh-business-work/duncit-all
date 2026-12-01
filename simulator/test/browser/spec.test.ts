import { describe, expect, it } from 'vitest';
import { captureSize, sessionSpecSchema } from '../../src/browser/spec.ts';
import { specOf } from '../helpers/spec.ts';

describe('sessionSpecSchema', () => {
  it('fills in the settings the API server may leave out', () => {
    expect(specOf()).toMatchObject({
      network: 'NONE',
      device: { user_agent: '', locale: 'en-IN', timezone: 'Asia/Kolkata' },
      policy: { graphql_url: '', follow_tabs: true },
      privacy: { mask_personal_text: true, selectors: [] },
    });
  });

  const valid = specOf();
  it.each([
    ['an id that is not a document id', { ...valid, id: '../etc' }],
    ['an unknown browser', { ...valid, browser: 'opera' }],
    ['a start address that is not one', { ...valid, start_url: 'home' }],
    ['a screen that is too small', { ...valid, device: { ...valid.device, width: 239 } }],
    ['a screen that is too large', { ...valid, device: { ...valid.device, height: 3841 } }],
    ['a pixel ratio past 4', { ...valid, device: { ...valid.device, scale: 4.1 } }],
    ['no host to navigate to', { ...valid, policy: { ...valid.policy, navigation_hosts: [] } }],
    ['a blank host', { ...valid, policy: { ...valid.policy, navigation_hosts: ['  '] } }],
    ['no answer on whether it is read-only', { ...valid, policy: { ...valid.policy, read_only: undefined } }],
    ['an idle limit under 30 seconds', { ...valid, limits: { ...valid.limits, idle_ms: 29_999 } }],
    ['a length past four hours', { ...valid, limits: { ...valid.limits, max_ms: 14_400_001 } }],
  ])('refuses %s', (_what, spec) => {
    expect(sessionSpecSchema.safeParse(spec).success).toBe(false);
  });
});

describe('captureSize', () => {
  it('is the picture the device would really show', () => {
    expect(captureSize({ width: 390, height: 844, scale: 2 })).toEqual({ width: 780, height: 1688 });
  });

  it('never has a side over 4K, and keeps the shape', () => {
    expect(captureSize({ width: 1920, height: 1080, scale: 4 })).toEqual({ width: 3840, height: 2160 });
  });

  it('is always even, as H.264 needs', () => {
    expect(captureSize({ width: 393, height: 851, scale: 1 })).toEqual({ width: 392, height: 850 });
  });

  it('is never empty', () => {
    expect(captureSize({ width: 1, height: 3840, scale: 1 })).toEqual({ width: 2, height: 3840 });
  });
});
