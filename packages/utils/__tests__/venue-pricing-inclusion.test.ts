/**
 * Venue-offer pricing switches — the shared names, copy keys and form ↔ API
 * mapping every surface (Finance, the Venues and Hosts consoles, Partners,
 * mWeb, native) uses. The server resolves the switches host → venue → default
 * and freezes the answer on each quote; this module only maps a form to the
 * input, where a switch left to follow is sent as null.
 */
import { describe, expect, it } from 'vitest';

import {
  MY_VENUE_PRICING_INCLUSION_SDL,
  PRICING_INCLUSION_COPY,
  PRICING_INCLUSION_INTRO_KEY,
  PRICING_INCLUSION_SWITCHES,
  SET_HOST_PRICING_INCLUSION_SDL,
  SET_MY_VENUE_PRICING_INCLUSION_SDL,
  SET_VENUE_PRICING_INCLUSION_SDL,
  VENUE_PRICING_INCLUSION_DEFAULTS_SDL,
  pricingInclusionFollowKey,
  pricingInclusionFormValues,
  pricingInclusionHintKey,
  pricingInclusionInput,
  pricingInclusionValueKey,
  type PricingInclusionFormValues,
  type PricingInclusionLevel,
} from '../src/venue-pricing-inclusion';

const NS = 'availability.pricingInclusion';
/** Finance's shipped default: both parts inside the offered price. */
const BOTH_INCLUDED = { gst_inclusive: true, commission_inclusive: true };
/** The old rule, still frozen on every quote made before the switches. */
const BOTH_ON_TOP = { gst_inclusive: false, commission_inclusive: false };

describe('PRICING_INCLUSION_SWITCHES', () => {
  it('lists the GST switch, then the commission switch, each tied to its default field', () => {
    expect(PRICING_INCLUSION_SWITCHES.map((sw) => [sw.key, sw.defaultKey])).toEqual([
      ['venue_gst_inclusive', 'gst_inclusive'],
      ['venue_commission_inclusive', 'commission_inclusive'],
    ]);
  });

  it('names a label, an info text and a hint for each position under the shared namespace', () => {
    const [gst, commission] = PRICING_INCLUSION_SWITCHES;
    expect(gst).toMatchObject({
      labelKey: `${NS}.gst.label`,
      shortKey: `${NS}.gst.short`,
      infoKey: `${NS}.gst.info`,
      hintOnKey: `${NS}.gst.hintOn`,
      hintOffKey: `${NS}.gst.hintOff`,
    });
    expect(commission).toMatchObject({
      labelKey: `${NS}.commission.label`,
      shortKey: `${NS}.commission.short`,
      infoKey: `${NS}.commission.info`,
      hintOnKey: `${NS}.commission.hintOn`,
      hintOffKey: `${NS}.commission.hintOff`,
    });
  });
});

describe('copy keys', () => {
  it('keeps every card key under availability.pricingInclusion, one key per purpose', () => {
    const keys = Object.values(PRICING_INCLUSION_COPY);
    expect(keys.every((key) => key.startsWith(`${NS}.`))).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
    expect(PRICING_INCLUSION_COPY.included).toBe(`${NS}.included`);
    expect(PRICING_INCLUSION_COPY.onTop).toBe(`${NS}.onTop`);
  });

  it('says what each level is for', () => {
    expect(PRICING_INCLUSION_INTRO_KEY).toEqual({
      DEFAULT: `${NS}.introDefault`,
      VENUE: `${NS}.introVenue`,
      HOST: `${NS}.introHost`,
    });
  });

  it("offers a venue Finance's default and a host the venue's setting to follow — the default follows nothing", () => {
    expect(pricingInclusionFollowKey('VENUE')).toBe(`${NS}.followDefault`);
    expect(pricingInclusionFollowKey('HOST')).toBe(`${NS}.followVenue`);
    expect(pricingInclusionFollowKey('DEFAULT')).toBeNull();
  });

  it('picks the hint for the position the switch is in', () => {
    const [gst, commission] = PRICING_INCLUSION_SWITCHES;
    expect(pricingInclusionHintKey(gst, true)).toBe(`${NS}.gst.hintOn`);
    expect(pricingInclusionHintKey(gst, false)).toBe(`${NS}.gst.hintOff`);
    expect(pricingInclusionHintKey(commission, true)).toBe(`${NS}.commission.hintOn`);
    expect(pricingInclusionHintKey(commission, false)).toBe(`${NS}.commission.hintOff`);
  });
});

describe('pricingInclusionValueKey', () => {
  it('says a set switch as included or on top, whatever the level', () => {
    for (const level of ['DEFAULT', 'VENUE', 'HOST'] as const) {
      expect(pricingInclusionValueKey(true, level)).toBe(`${NS}.summary.included`);
      expect(pricingInclusionValueKey(false, level)).toBe(`${NS}.summary.onTop`);
    }
  });

  it("says an unset venue switch follows Finance's default, and an unset host switch the venue's", () => {
    expect(pricingInclusionValueKey(null, 'VENUE')).toBe(`${NS}.summary.followsDefault`);
    expect(pricingInclusionValueKey(undefined, 'VENUE')).toBe(`${NS}.summary.followsDefault`);
    expect(pricingInclusionValueKey(null, 'HOST')).toBe(`${NS}.summary.followsVenue`);
    expect(pricingInclusionValueKey(undefined, 'HOST')).toBe(`${NS}.summary.followsVenue`);
  });
});

describe('pricingInclusionFormValues', () => {
  it("reads a venue's own positions as set, never following", () => {
    expect(
      pricingInclusionFormValues({ venue_gst_inclusive: false, venue_commission_inclusive: true }, BOTH_INCLUDED, 'VENUE')
    ).toEqual({
      venue_gst_inclusive: { follow: false, included: false },
      venue_commission_inclusive: { follow: false, included: true },
    });
  });

  it('shows a followed switch in the position it follows, so "the default" never reads as off', () => {
    expect(pricingInclusionFormValues({ venue_gst_inclusive: null, venue_commission_inclusive: null }, BOTH_INCLUDED, 'HOST')).toEqual({
      venue_gst_inclusive: { follow: true, included: true },
      venue_commission_inclusive: { follow: true, included: true },
    });
    expect(pricingInclusionFormValues({ venue_gst_inclusive: null, venue_commission_inclusive: null }, BOTH_ON_TOP, 'VENUE')).toEqual({
      venue_gst_inclusive: { follow: true, included: false },
      venue_commission_inclusive: { follow: true, included: false },
    });
  });

  it('follows only the switch left unset when the other one is set', () => {
    expect(pricingInclusionFormValues({ venue_commission_inclusive: false }, BOTH_INCLUDED, 'HOST')).toEqual({
      venue_gst_inclusive: { follow: true, included: true },
      venue_commission_inclusive: { follow: false, included: false },
    });
  });

  it('follows everything for a level with nothing stored yet (null or absent)', () => {
    const followAll = {
      venue_gst_inclusive: { follow: true, included: false },
      venue_commission_inclusive: { follow: true, included: true },
    };
    const mixed = { gst_inclusive: false, commission_inclusive: true };
    expect(pricingInclusionFormValues(null, mixed, 'VENUE')).toEqual(followAll);
    expect(pricingInclusionFormValues(undefined, mixed, 'HOST')).toEqual(followAll);
  });

  it("never follows at DEFAULT: Finance's switches are the last word, read from `inherited`", () => {
    expect(pricingInclusionFormValues(null, { gst_inclusive: false, commission_inclusive: true }, 'DEFAULT')).toEqual({
      venue_gst_inclusive: { follow: false, included: false },
      venue_commission_inclusive: { follow: false, included: true },
    });
  });
});

describe('pricingInclusionInput', () => {
  const values = (gst: [boolean, boolean], commission: [boolean, boolean]): PricingInclusionFormValues => ({
    venue_gst_inclusive: { follow: gst[0], included: gst[1] },
    venue_commission_inclusive: { follow: commission[0], included: commission[1] },
  });

  it('sends a followed switch as null and an own one as its position, at VENUE and HOST', () => {
    for (const level of ['VENUE', 'HOST'] as const) {
      expect(pricingInclusionInput(values([true, true], [false, false]), level)).toEqual({
        venue_gst_inclusive: null,
        venue_commission_inclusive: false,
      });
      expect(pricingInclusionInput(values([false, true], [true, false]), level)).toEqual({
        venue_gst_inclusive: true,
        venue_commission_inclusive: null,
      });
    }
  });

  it('always sends a position at DEFAULT, whatever a follow flag says', () => {
    expect(pricingInclusionInput(values([true, false], [true, true]), 'DEFAULT')).toEqual({
      venue_gst_inclusive: false,
      venue_commission_inclusive: true,
    });
  });

  it('round-trips what each level stores: form values from the API, then back to the same input', () => {
    const cases: [PricingInclusionLevel, { venue_gst_inclusive: boolean | null; venue_commission_inclusive: boolean | null }][] = [
      ['VENUE', { venue_gst_inclusive: null, venue_commission_inclusive: false }],
      ['HOST', { venue_gst_inclusive: true, venue_commission_inclusive: null }],
      ['HOST', { venue_gst_inclusive: null, venue_commission_inclusive: null }],
      ['DEFAULT', { venue_gst_inclusive: false, venue_commission_inclusive: false }],
    ];
    for (const [level, own] of cases) {
      const inherited = level === 'DEFAULT'
        ? { gst_inclusive: own.venue_gst_inclusive === true, commission_inclusive: own.venue_commission_inclusive === true }
        : BOTH_INCLUDED;
      expect(pricingInclusionInput(pricingInclusionFormValues(own, inherited, level), level)).toEqual(own);
    }
  });
});

describe('operation documents', () => {
  it("reads Finance's defaults on their own, and beside the host's own switches", () => {
    expect(VENUE_PRICING_INCLUSION_DEFAULTS_SDL).toContain('query VenuePricingInclusionDefaults');
    expect(VENUE_PRICING_INCLUSION_DEFAULTS_SDL).toMatch(/venuePricingInclusionDefaults \{\s+gst_inclusive\s+commission_inclusive\s+\}/);
    expect(MY_VENUE_PRICING_INCLUSION_SDL).toMatch(/myVenuePricingInclusion \{\s+venue_gst_inclusive\s+venue_commission_inclusive\s+\}/);
    expect(MY_VENUE_PRICING_INCLUSION_SDL).toContain('venuePricingInclusionDefaults {');
  });

  it('saves each level through its own mutation with the shared input type', () => {
    expect(SET_MY_VENUE_PRICING_INCLUSION_SDL).toContain('setMyVenuePricingInclusion(input: $input)');
    expect(SET_VENUE_PRICING_INCLUSION_SDL).toContain('setVenuePricingInclusion(venue_doc_id: $venue_doc_id, input: $input)');
    expect(SET_HOST_PRICING_INCLUSION_SDL).toContain('setHostPricingInclusion(user_id: $user_id, input: $input)');
    for (const sdl of [SET_MY_VENUE_PRICING_INCLUSION_SDL, SET_VENUE_PRICING_INCLUSION_SDL, SET_HOST_PRICING_INCLUSION_SDL]) {
      expect(sdl).toContain('$input: VenuePricingInclusionInput!');
      expect(sdl).toMatch(/venue_gst_inclusive\s+venue_commission_inclusive/);
    }
    // The venue save answers with the Venue (its id), so every cached read of it updates in place.
    expect(SET_VENUE_PRICING_INCLUSION_SDL).toMatch(/\{\s+id\s+venue_gst_inclusive/);
  });
});
