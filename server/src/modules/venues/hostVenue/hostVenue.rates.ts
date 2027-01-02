/**
 * The two commission rates a host may pay: on a Duncit approved venue (the
 * existing host commission) and on their own venue. Both are portal
 * configuration. While no own-venue rate is set for a host, by themselves or as
 * the platform default, the choice is not offered at all, so nobody is ever
 * charged a guessed percent.
 */
import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { resolveEffectiveRates } from '@modules/finance/finance/settlement.service';
import { placesReady } from './hostVenue.places';
import { HOST_VENUE_MAX_IMAGES } from './hostVenue.input';

/** This host's own-venue commission: their own rate, else the platform's; null when neither is set. */
export async function ownVenueCommissionFor(hostUserId: string): Promise<number | null> {
  const [settings, host] = await Promise.all([
    getFinanceSettings(),
    UserModel.findById(hostUserId)
      .select('finance.own_venue_commission_pct')
      .lean<{ finance?: { own_venue_commission_pct?: number | null } }>(),
  ]);
  return host?.finance?.own_venue_commission_pct ?? settings.default_own_venue_commission_pct ?? null;
}

/** The same, refusing when the platform does not offer own-venue pods to this host. */
export async function requireOwnVenueCommission(hostUserId: string): Promise<number> {
  const pct = await ownVenueCommissionFor(hostUserId);
  if (pct === null) {
    throw new GraphQLError('External venues are not available yet. Please choose a Duncit approved venue.', {
      extensions: { code: 'OWN_VENUE_NOT_AVAILABLE' },
    });
  }
  return pct;
}

/** What Create a Pod needs to draw the venue choice. */
export async function hostVenueOptions(hostUserId: string) {
  const [own, standard, search] = await Promise.all([
    ownVenueCommissionFor(hostUserId),
    resolveEffectiveRates({ hostUserId }),
    placesReady(),
  ]);
  return {
    own_venue_enabled: own !== null,
    duncit_venue_commission_pct: standard.host_commission_percent,
    own_venue_commission_pct: own,
    google_search_enabled: search,
    max_images: HOST_VENUE_MAX_IMAGES,
  };
}
