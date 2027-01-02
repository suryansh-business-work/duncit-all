/** What a venue says on the Venues list card, the same on mWeb and native. */

export interface VenueCardSource {
  capacity?: number | null;
  amenities?: readonly (string | null)[] | null;
  pod_count?: number | null;
  city?: string | null;
}

export interface VenueCardFact {
  key: 'capacity' | 'amenity' | 'pods';
  text: string;
}

type CardTranslate = (key: string, opts?: { vars?: Record<string, string | number>; count?: number }) => string;

/** The facts under a card's name: how many it seats, its first amenity and its
 * live pods. A fact the venue has no value for is left out. */
export function venueCardFacts(venue: VenueCardSource, t: CardTranslate): VenueCardFact[] {
  const facts: VenueCardFact[] = [];
  if (venue.capacity) {
    facts.push({ key: 'capacity', text: t('mweb.venues.upTo', { vars: { capacity: venue.capacity } }) });
  }
  const amenity = venue.amenities?.find((entry) => entry?.trim());
  if (amenity) facts.push({ key: 'amenity', text: amenity.trim() });
  if (venue.pod_count) {
    facts.push({ key: 'pods', text: t('mweb.venues.podCount', { count: venue.pod_count }) });
  }
  return facts;
}

/** The one city every listed venue is in, or '' when they differ or name none,
 * so the list heading never claims a city that is not true of all of them. */
export function sharedVenueCity(venues: readonly VenueCardSource[]): string {
  const [first, ...rest] = venues.map((venue) => venue.city?.trim() ?? '');
  return first && rest.every((city) => city === first) ? first : '';
}
