import type { PublicVenueDetails } from '@/hooks/useHostsVenues';

/** The venue's address on one line, empty parts skipped. */
export function venueAddress(venue: PublicVenueDetails): string {
  return [
    venue.address_line1,
    venue.address_line2,
    venue.locality,
    venue.city,
    venue.state,
    venue.postal_code,
    venue.country,
  ]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(', ');
}

/** What the map looks for: the pin when the venue has one, else its address. */
export const venueMapQuery = (venue: PublicVenueDetails): string =>
  venue.lat != null && venue.lng != null ? `${venue.lat},${venue.lng}` : venueAddress(venue);
