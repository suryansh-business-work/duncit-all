/** Google Maps directions to a place — `lat,lng` or a written address. mWeb + native. */
export const mapDirectionsUrl = (query: string): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(query)}`;
