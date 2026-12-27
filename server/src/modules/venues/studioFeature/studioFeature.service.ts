import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';

/**
 * The Venue Studio options an owner may switch off. The rest always show: a
 * venue cannot be set up, answer a booking or be paid without them.
 *
 * Twin of the options marked `optional` in `@duncit/utils` STUDIO_OPTION_LIST,
 * which the server cannot import (rule 40); studioFeature.unit.test.ts keeps
 * the two equal.
 */
export const OPTIONAL_VENUE_OPTIONS: ReadonlySet<string> = new Set([
  'banner-kit',
  'rented-items',
  'banners',
  'nearby',
  'food-dashboard',
  'food-menu',
  'food-orders',
  'food-coupons',
  'food-settings',
  'smart-live-desk',
  'smart-pos',
  'smart-kitchen',
  'smart-tables',
  'smart-devices',
  'smart-cameras',
  'smart-insights',
  'smart-reputation',
  'smart-pos-settings',
]);

const FIELD = 'partner_studio.hidden_venue_options';

interface StudioUser {
  partner_studio?: { hidden_venue_options?: string[] };
}

/** An option retired since it was hidden is left out. */
const hiddenOf = (user: StudioUser | null): string[] =>
  (user?.partner_studio?.hidden_venue_options ?? []).filter((key) => OPTIONAL_VENUE_OPTIONS.has(key));

export const studioFeatureService = {
  async hidden(userId: string): Promise<string[]> {
    return hiddenOf(await UserModel.findById(userId).select(FIELD).lean<StudioUser>());
  },

  /** One atomic write per switch, so two phones switching two options keep both, and a repeat changes nothing. */
  async setShown(userId: string, optionKey: string, shown: boolean): Promise<string[]> {
    if (!OPTIONAL_VENUE_OPTIONS.has(optionKey)) {
      throw new GraphQLError('This option always shows. Setup, bookings, requests and money cannot be hidden.', {
        extensions: { code: 'BAD_USER_INPUT', field: 'option_key' },
      });
    }
    const change = shown ? { $pull: { [FIELD]: optionKey } } : { $addToSet: { [FIELD]: optionKey } };
    return hiddenOf(await UserModel.findByIdAndUpdate(userId, change, { new: true }).select(FIELD).lean<StudioUser>());
  },
};
