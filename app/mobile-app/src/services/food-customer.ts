import { parse } from 'graphql';
import {
  CALL_VENUE_STAFF_MUTATION,
  MY_VENUE_FOOD_ORDERS_QUERY,
  VENUE_FOOD_RATING_QUERY,
  VENUE_TABLE_BY_QR_QUERY,
  type MyVenueFoodOrdersInput,
  type MyVenueFoodOrdersPage,
  type VenueFoodRating,
  type VenueStaffCallResult,
  type VenueTableByQr,
} from '@duncit/utils';

import { graphqlRequest } from '@/services/graphql.client';

/**
 * The guest-side calls around the menu: "Your Food Orders", the venue's food
 * rating, and the table a scanned sticker names with its staff call. The documents come from @duncit/utils as strings — the same
 * ones mWeb sends — and are parsed once here, as services/food-order does. The
 * calls carry the session, so the member's own orders come back with the ones
 * this device placed.
 */
const MY_VENUE_FOOD_ORDERS = parse(MY_VENUE_FOOD_ORDERS_QUERY);
const VENUE_FOOD_RATING = parse(VENUE_FOOD_RATING_QUERY);
const VENUE_TABLE_BY_QR = parse(VENUE_TABLE_BY_QR_QUERY);
const CALL_VENUE_STAFF = parse(CALL_VENUE_STAFF_MUTATION);

export async function fetchMyFoodOrders(
  input: MyVenueFoodOrdersInput,
): Promise<MyVenueFoodOrdersPage> {
  const data = await graphqlRequest<
    { myVenueFoodOrders: MyVenueFoodOrdersPage },
    { input: MyVenueFoodOrdersInput }
  >(MY_VENUE_FOOD_ORDERS, { input }, { auth: true });
  return data.myVenueFoodOrders;
}

/** The venue and table a scanned sticker's token names, or null when it no longer works. Public. */
export async function fetchVenueTableByQr(qrToken: string): Promise<VenueTableByQr | null> {
  const data = await graphqlRequest<{ venueTableByQr: VenueTableByQr | null }, { qrToken: string }>(
    VENUE_TABLE_BY_QR,
    { qrToken },
  );
  return data.venueTableByQr;
}

/** Calls a staff member to the sticker's table. Public, and rate-limited by the server. */
export async function callVenueStaff(qrToken: string): Promise<VenueStaffCallResult> {
  const data = await graphqlRequest<{ callVenueStaff: VenueStaffCallResult }, { qrToken: string }>(
    CALL_VENUE_STAFF,
    { qrToken },
  );
  return data.callVenueStaff;
}

export async function fetchVenueFoodRating(venueId: string): Promise<VenueFoodRating> {
  const data = await graphqlRequest<{ venueFoodRating: VenueFoodRating }, { venueId: string }>(
    VENUE_FOOD_RATING,
    { venueId },
  );
  return data.venueFoodRating;
}
