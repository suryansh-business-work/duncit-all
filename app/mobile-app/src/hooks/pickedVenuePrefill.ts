import {
  hostCategoriesAtVenue,
  hostCategoryKeyOf,
  pickedVenueSeed,
  type PickedVenueSeed,
} from '@duncit/utils';

import type {
  CreatePodHostCategory,
  CreatePodLocation,
  CreatePodVenue,
} from '@/components/create-pod';

/**
 * `navigate('CreatePod', { pickVenueId })` — "Pick This Venue for Pod" on Venue
 * Details. The venue as Create Pod offers it, or null when it does not (not
 * approved, dark, hosts none of the host's categories) or a Pod Request's own
 * venue wins; the form then opens as usual. A padel host never books a yoga
 * studio (the server refuses it too). mWeb twin: create-pod-page/usePickedVenue.
 */
export function pickedVenueOf(
  pickVenueId: string,
  partnerRequestId: string,
  venues: readonly CreatePodVenue[],
  hostCategories: readonly CreatePodHostCategory[],
): CreatePodVenue | null {
  if (!pickVenueId || partnerRequestId) return null;
  const venue = venues.find((row) => row.id === pickVenueId);
  return venue && hostCategoriesAtVenue(hostCategories, venue.venue_categories).length > 0
    ? venue
    : null;
}

/** What What offers: only the host's categories the picked venue hosts, else all of them. */
export function hostCategoriesForPick(
  hostCategories: CreatePodHostCategory[],
  picked: CreatePodVenue | null | undefined,
): CreatePodHostCategory[] {
  return picked ? hostCategoriesAtVenue(hostCategories, picked.venue_categories) : hostCategories;
}

/**
 * What a NEW pod opens with for the picked venue: a physical pod there, in its
 * city and area, on Where & when when the venue hosts one of the host's
 * categories (picked for them).
 */
export function pickedVenueFreshSeed(
  venue: CreatePodVenue,
  locations: readonly CreatePodLocation[],
  hostCategories: CreatePodHostCategory[],
): PickedVenueSeed {
  const offered = hostCategoriesForPick(hostCategories, venue);
  const sole = offered.length === 1 ? offered[0] : undefined;
  return pickedVenueSeed(venue, locations, sole ? hostCategoryKeyOf(sole) : null);
}
