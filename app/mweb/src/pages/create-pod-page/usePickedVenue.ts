import { useSearchParams } from 'react-router';
import { PICK_VENUE_PARAM, hostCategoriesAtVenue, hostCategoryKeyOf, pickedVenueSeed, type PickedVenueSeed } from '@duncit/utils';
import type { CreatePodHostCategory, CreatePodLocation, CreatePodVenue } from './create-pod/create-pod.types';

interface PickedVenue {
  /** The picked venue while Create Pod can offer it — kept across a refresh of the draft. */
  venueId?: string;
  /** What a NEW pod opens with; null for a resumed draft, which already holds its own picks. */
  seed: PickedVenueSeed | null;
  /** What What offers: only the host's categories the picked venue hosts, else all of them. */
  hostCategories: CreatePodHostCategory[];
}

/**
 * `/create-pod?pick_venue=<venueId>` — "Pick This Venue for Pod" on Venue
 * Details. A new pod opens as a physical pod at that venue, in its city and
 * area, on Where & when when the venue hosts one of the host's categories, and
 * What offers only the categories the venue hosts — a padel host never books a
 * yoga studio (the server refuses it too). A venue Create Pod does not offer
 * (not approved, dark, none of the host's categories) is ignored and the form
 * opens as usual; a Pod Request's own venue wins over it. Native twin:
 * pickedVenuePrefill + useCreatePod's pickVenueId.
 */
export function usePickedVenue(
  venues: readonly CreatePodVenue[],
  locations: readonly CreatePodLocation[],
  hostCategories: CreatePodHostCategory[],
  isNew: boolean,
): PickedVenue {
  const [params] = useSearchParams();
  const venueId = params.get(PICK_VENUE_PARAM) ?? '';
  const venue = venueId && !params.get('partner_request_id') ? venues.find((row) => row.id === venueId) : undefined;
  const atVenue = venue ? hostCategoriesAtVenue(hostCategories, venue.venue_categories) : [];
  if (!venue || atVenue.length === 0) return { seed: null, hostCategories };
  const sole = atVenue.length === 1 ? atVenue[0] : undefined;
  return {
    venueId: venue.id,
    seed: isNew ? pickedVenueSeed(venue, locations, sole ? hostCategoryKeyOf(sole) : null) : null,
    hostCategories: atVenue,
  };
}
