import type { VenueSmartPlace } from './host';

/** The counter's URL parameters that put one venue's bill on the desk. */
const BILL_PARAM = 'bill';
const BILL_VENUE_PARAM = 'venue';

/**
 * The route of a Venue Smart place, the same on the Partners portal and mWeb
 * (the Studio catalogue's 'smart' group): /venues/smart/tables, /devices,
 * /cameras, one table's or camera's own page under its list, and the counter
 * with a bill open.
 */
export function venueSmartPath(place: VenueSmartPlace): string {
  if (place.to === 'bill') return `/venues/smart/pos?${new URLSearchParams({ [BILL_VENUE_PARAM]: place.venueId, [BILL_PARAM]: place.id })}`;
  if (place.to === 'table') return `/venues/smart/tables/${encodeURIComponent(place.id)}`;
  if (place.to === 'camera') return `/venues/smart/cameras/${encodeURIComponent(place.id)}`;
  return `/venues/smart/${place.to}`;
}

/** The bill the counter's URL opens for `venueId`; null when it names none, or one of another venue (the picker moved on). */
export const venueSmartBillOf = (params: URLSearchParams, venueId: string): string | null =>
  params.get(BILL_VENUE_PARAM) === venueId ? params.get(BILL_PARAM) : null;
