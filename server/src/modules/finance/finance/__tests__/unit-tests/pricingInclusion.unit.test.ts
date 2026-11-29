/**
 * The venue-offer pricing switches, resolved per switch host → venue →
 * Finance's default (null at a level = follow the next), and the input every
 * level writes them with: each field sent is written, one left out unchanged.
 */
import { GraphQLError } from 'graphql';
import { inclusionDefaults, inclusionOut, inclusionPatch, pickInclusion } from '../../pricingInclusion';

const INCLUSIVE = { gst_inclusive: true, commission_inclusive: true };
const EXCLUSIVE = { gst_inclusive: false, commission_inclusive: false };

/** The GraphQLError an input is refused with. */
const refusal = (input: unknown, prefix?: string): GraphQLError => {
  try {
    inclusionPatch(input, prefix);
  } catch (error) {
    if (error instanceof GraphQLError) return error;
    throw error;
  }
  throw new Error('expected the input to be refused');
};

describe('inclusionDefaults', () => {
  it('reads Finance › Default Deductions as saved', () => {
    expect(inclusionDefaults({ venue_gst_inclusive: false, venue_commission_inclusive: true })).toEqual({
      gst_inclusive: false,
      commission_inclusive: true,
    });
    expect(inclusionDefaults({ venue_gst_inclusive: false, venue_commission_inclusive: false })).toEqual(EXCLUSIVE);
  });

  it('reads a settings document written before the switches as Inclusive for both', () => {
    expect(inclusionDefaults({})).toEqual(INCLUSIVE);
    expect(inclusionDefaults({ venue_gst_inclusive: null, venue_commission_inclusive: null })).toEqual(INCLUSIVE);
  });
});

describe('pickInclusion', () => {
  it("lets the host's own switch win over the venue's and the default", () => {
    const host = { venue_gst_inclusive: false, venue_commission_inclusive: false };
    const venue = { venue_gst_inclusive: true, venue_commission_inclusive: true };
    expect(pickInclusion([host, venue], INCLUSIVE)).toEqual(EXCLUSIVE);
  });

  it("follows the venue's switch where the host has none (null or absent)", () => {
    const venue = { venue_gst_inclusive: false, venue_commission_inclusive: false };
    expect(pickInclusion([{ venue_gst_inclusive: null }, venue], INCLUSIVE)).toEqual(EXCLUSIVE);
    expect(pickInclusion([null, venue], INCLUSIVE)).toEqual(EXCLUSIVE);
    expect(pickInclusion([undefined, venue], INCLUSIVE)).toEqual(EXCLUSIVE);
  });

  it('falls back to the default where no level sets a switch', () => {
    expect(pickInclusion([null, null], INCLUSIVE)).toEqual(INCLUSIVE);
    expect(pickInclusion([{}, { venue_gst_inclusive: null, venue_commission_inclusive: null }], EXCLUSIVE)).toEqual(EXCLUSIVE);
    expect(pickInclusion([], { gst_inclusive: false, commission_inclusive: true })).toEqual({
      gst_inclusive: false,
      commission_inclusive: true,
    });
  });

  it('resolves each switch on its own: GST from the host, commission from the venue', () => {
    const host = { venue_gst_inclusive: false, venue_commission_inclusive: null };
    const venue = { venue_gst_inclusive: true, venue_commission_inclusive: false };
    expect(pickInclusion([host, venue], INCLUSIVE)).toEqual({ gst_inclusive: false, commission_inclusive: false });
    // Commission left to the default when neither sets it.
    expect(pickInclusion([host, { venue_gst_inclusive: true }], INCLUSIVE)).toEqual({ gst_inclusive: false, commission_inclusive: true });
  });

  it('a false at a level is an answer, not a gap', () => {
    expect(pickInclusion([{ venue_gst_inclusive: false, venue_commission_inclusive: false }], INCLUSIVE)).toEqual(EXCLUSIVE);
  });
});

describe('inclusionPatch', () => {
  it('writes each field sent — true, false or null (follow the next level) — and leaves out the rest', () => {
    expect(inclusionPatch({ venue_gst_inclusive: true, venue_commission_inclusive: false })).toEqual({
      venue_gst_inclusive: true,
      venue_commission_inclusive: false,
    });
    expect(inclusionPatch({ venue_commission_inclusive: null })).toEqual({ venue_commission_inclusive: null });
    expect(inclusionPatch({ venue_gst_inclusive: false })).toEqual({ venue_gst_inclusive: false });
  });

  it('prefixes the paths for a level stored under a sub-document', () => {
    expect(inclusionPatch({ venue_gst_inclusive: null, venue_commission_inclusive: true }, 'finance.')).toEqual({
      'finance.venue_gst_inclusive': null,
      'finance.venue_commission_inclusive': true,
    });
  });

  it('ignores fields that are not switches', () => {
    expect(inclusionPatch({ venue_gst_inclusive: true, host_commission_pct: 50 })).toEqual({ venue_gst_inclusive: true });
  });

  it('refuses a value that is not true, false or null, naming the field', () => {
    for (const bad of ['yes', 1, 0, {}, []]) {
      const error = refusal({ venue_commission_inclusive: bad });
      expect(error.message).toBe('venue_commission_inclusive must be true, false or null');
      expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT', field: 'venue_commission_inclusive' });
    }
    expect(refusal({ venue_gst_inclusive: undefined }).extensions).toMatchObject({ field: 'venue_gst_inclusive' });
  });

  it('refuses an input that changes nothing', () => {
    for (const empty of [{}, null, undefined, 'venue_gst_inclusive', 42, { other: true }]) {
      const error = refusal(empty, 'finance.');
      expect(error.message).toBe('Send venue_gst_inclusive, venue_commission_inclusive or both');
      expect(error.extensions).toMatchObject({ code: 'BAD_USER_INPUT' });
    }
  });
});

describe('inclusionOut', () => {
  it("shows a level's own switches, null where it follows the next level", () => {
    expect(inclusionOut({ venue_gst_inclusive: false, venue_commission_inclusive: true })).toEqual({
      venue_gst_inclusive: false,
      venue_commission_inclusive: true,
    });
    expect(inclusionOut({ venue_gst_inclusive: true })).toEqual({ venue_gst_inclusive: true, venue_commission_inclusive: null });
  });

  it('shows a level that never set them, or is missing, as following', () => {
    const following = { venue_gst_inclusive: null, venue_commission_inclusive: null };
    expect(inclusionOut({})).toEqual(following);
    expect(inclusionOut(null)).toEqual(following);
    expect(inclusionOut(undefined)).toEqual(following);
  });
});
