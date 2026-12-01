/**
 * Whether a price offered for a venue already includes the venue's GST and
 * Duncit's venue commission — two switches, each resolved on its own:
 *
 *   the host's own switch (User.finance)  →  the venue's (Venue)  →
 *   Finance › Default Deductions (FinanceSettings, Inclusive by default)
 *
 * null at a level means "follow the next one". The answer is frozen on every
 * quote it prices (VenuePriceBreakdown.gst_inclusive / commission_inclusive),
 * so changing a switch later never moves a price already offered or agreed.
 */
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import type { PriceInclusion } from '@modules/venues/venuePricing/venuePricing.split';
import { getFinanceSettings } from './finance.model';

/** One level's two switches; null or absent = follow the next level. */
export interface InclusionOverride {
  venue_gst_inclusive?: boolean | null;
  venue_commission_inclusive?: boolean | null;
}

/** Finance's two defaults. A settings document written before the switches reads Inclusive. */
export function inclusionDefaults(fs: InclusionOverride): PriceInclusion {
  return {
    gst_inclusive: fs.venue_gst_inclusive ?? true,
    commission_inclusive: fs.venue_commission_inclusive ?? true,
  };
}

/** The first level that sets each switch wins; the defaults answer when none does. Pure. */
export function pickInclusion(levels: readonly (InclusionOverride | null | undefined)[], defaults: PriceInclusion): PriceInclusion {
  const first = (key: keyof InclusionOverride, fallback: boolean): boolean => {
    for (const level of levels) {
      const value = level?.[key];
      if (typeof value === 'boolean') return value;
    }
    return fallback;
  };
  return {
    gst_inclusive: first('venue_gst_inclusive', defaults.gst_inclusive),
    commission_inclusive: first('venue_commission_inclusive', defaults.commission_inclusive),
  };
}

/**
 * The answer to anyone but Duncit staff who sets the switches: a venue's are set
 * in the Venues console, a host's in the Hosts console. A partner app installed
 * from before that still draws them, and shows this when its Save is refused.
 */
export const pricingInclusionStaffOnly = () =>
  new GraphQLError('Venue offer pricing is now set by the Duncit team. Contact support to change it.', {
    extensions: { code: 'FORBIDDEN' },
  });

/** The two switch fields, as every level stores them. */
export const INCLUSION_KEYS = ['venue_gst_inclusive', 'venue_commission_inclusive'] as const;

/**
 * A switches input as `$set` paths under `prefix`: each field sent is written
 * (true, false, or null = follow the next level), one left out is unchanged.
 * Refuses anything else and an input that changes nothing.
 */
export function inclusionPatch(input: unknown, prefix = ''): Record<string, boolean | null> {
  const fields = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const patch: Record<string, boolean | null> = {};
  for (const key of INCLUSION_KEYS) {
    if (!(key in fields)) continue;
    const value = fields[key];
    if (value !== null && typeof value !== 'boolean') {
      throw new GraphQLError(`${key} must be true, false or null`, { extensions: { code: 'BAD_USER_INPUT', field: key } });
    }
    patch[`${prefix}${key}`] = value;
  }
  if (Object.keys(patch).length === 0) {
    throw new GraphQLError('Send venue_gst_inclusive, venue_commission_inclusive or both', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  return patch;
}

/** One level's switches as the API shows them: null = follows the next level. */
export const inclusionOut = (level: InclusionOverride | null | undefined) => ({
  venue_gst_inclusive: level?.venue_gst_inclusive ?? null,
  venue_commission_inclusive: level?.venue_commission_inclusive ?? null,
});

const idOf = (id: string | Types.ObjectId | null | undefined) =>
  id && Types.ObjectId.isValid(String(id)) ? String(id) : null;

/** The switches for an offer by `hostUserId` (when a host is known) at `venueId`. */
export async function resolvePricingInclusion(opts: {
  hostUserId?: string | Types.ObjectId | null;
  venueId?: string | Types.ObjectId | null;
}): Promise<PriceInclusion> {
  const hostId = idOf(opts.hostUserId);
  const venueId = idOf(opts.venueId);
  const [fs, host, venue] = await Promise.all([
    getFinanceSettings(),
    hostId
      ? UserModel.findById(hostId)
          .select('finance.venue_gst_inclusive finance.venue_commission_inclusive')
          .lean<{ finance?: InclusionOverride | null }>()
      : null,
    venueId
      ? VenueModel.findById(venueId).select('venue_gst_inclusive venue_commission_inclusive').lean<InclusionOverride>()
      : null,
  ]);
  return pickInclusion([host?.finance, venue], inclusionDefaults(fs));
}
