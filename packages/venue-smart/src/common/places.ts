import type { VenueSmartPlace } from './host';

/**
 * The route of a Venue Smart place, the same on the Partners portal and mWeb
 * (the Studio catalogue's 'smart' group): /venues/smart/tables, /devices,
 * /cameras, and one table's or camera's own page under its list.
 */
export function venueSmartPath(place: VenueSmartPlace): string {
  if (place.to === 'table') return `/venues/smart/tables/${encodeURIComponent(place.id)}`;
  if (place.to === 'camera') return `/venues/smart/cameras/${encodeURIComponent(place.id)}`;
  return `/venues/smart/${place.to}`;
}
