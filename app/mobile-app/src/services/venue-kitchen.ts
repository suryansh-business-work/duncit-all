import { parse } from 'graphql';
import {
  REMOVE_VENUE_KITCHEN_LOGIN_MUTATION,
  SET_VENUE_KITCHEN_LOGIN_MUTATION,
  VENUE_KITCHEN_LOGINS_QUERY,
  type VenueKitchenLogin,
  type VenueKitchenRole,
} from '@duncit/utils';

import { graphqlRequest } from '@/services/graphql.client';

/**
 * Food Orders › Order screens: the venue's four staff screen logins. The
 * documents are @duncit/utils' strings, the very ones the Partners console and
 * mWeb send through @duncit/venue-food. Every call carries the session: the
 * server answers only the venue's owner (or a Venues console editor).
 */
const VENUE_KITCHEN_LOGINS = parse(VENUE_KITCHEN_LOGINS_QUERY);
const SET_VENUE_KITCHEN_LOGIN = parse(SET_VENUE_KITCHEN_LOGIN_MUTATION);
const REMOVE_VENUE_KITCHEN_LOGIN = parse(REMOVE_VENUE_KITCHEN_LOGIN_MUTATION);

const AUTH = { auth: true } as const;

export interface KitchenLoginInput {
  venue_id: string;
  role: VenueKitchenRole;
  email: string;
  password: string;
}

export async function fetchKitchenLogins(venueId: string): Promise<VenueKitchenLogin[]> {
  const data = await graphqlRequest<
    { venueKitchenLogins: VenueKitchenLogin[] },
    { venue_id: string }
  >(VENUE_KITCHEN_LOGINS, { venue_id: venueId }, AUTH);
  return data.venueKitchenLogins;
}

/** Set or change one role's login. Every screen of that role is signed out by the server. */
export async function setKitchenLogin(input: KitchenLoginInput): Promise<VenueKitchenLogin> {
  const data = await graphqlRequest<
    { setVenueKitchenLogin: VenueKitchenLogin },
    { input: KitchenLoginInput }
  >(SET_VENUE_KITCHEN_LOGIN, { input }, AUTH);
  return data.setVenueKitchenLogin;
}

export async function removeKitchenLogin(
  venueId: string,
  role: VenueKitchenRole,
): Promise<VenueKitchenLogin> {
  const data = await graphqlRequest<
    { removeVenueKitchenLogin: VenueKitchenLogin },
    { venue_id: string; role: VenueKitchenRole }
  >(REMOVE_VENUE_KITCHEN_LOGIN, { venue_id: venueId, role }, AUTH);
  return data.removeVenueKitchenLogin;
}
