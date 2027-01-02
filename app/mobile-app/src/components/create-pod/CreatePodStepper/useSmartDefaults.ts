import { useEffect } from 'react';
import { localitiesByClubCount, soleOf, venueSpaces } from '@duncit/utils';

import type {
  CreatePodClub,
  CreatePodForm,
  CreatePodLocation,
  CreatePodVenue,
} from '../create-pod.types';

interface Sources {
  /** Clubs for the category, the city and the picked locality. */
  clubs: CreatePodClub[];
  /** The same clubs before a locality narrows them. */
  cityClubs: CreatePodClub[];
  locations: CreatePodLocation[];
  venues: CreatePodVenue[];
  clubVenueIds: Set<string>;
}

/**
 * A choice with only one answer is made for the host: the sole locality with a
 * club, the sole club in it, the club's sole venue and the venue's sole space
 * (whose capacity is the pod's spots, as when it is tapped). Nothing is marked
 * edited, so opening Create Pod alone still saves no draft. mWeb twin.
 */
export function useSmartDefaults(
  form: CreatePodForm,
  { clubs, cityClubs, locations, venues, clubVenueIds }: Sources,
) {
  const physical = form.watch('pod_mode') === 'PHYSICAL';
  const locationId = form.watch('location_id');
  const locality = form.watch('locality');
  const clubId = form.watch('club_id');
  const venueId = form.watch('venue_id');
  const spaceLabel = form.watch('venue_space_label');

  const zones = physical
    ? (locations.find((item) => item.id === locationId)?.location_zones ?? [])
    : [];
  const stocked = localitiesByClubCount(
    zones.map((zone) => zone.zone_name),
    cityClubs,
  ).filter((row) => row.count > 0);
  const onlyLocality = locality ? '' : (soleOf(stocked)?.locality ?? '');
  // The club list opens once a locality is picked, where the city has any.
  const clubsOpen = zones.length === 0 || Boolean(locality);
  const onlyClub = clubId || !clubsOpen ? '' : (soleOf(clubs)?.id ?? '');
  const clubVenues = venues.filter(
    (venue) =>
      clubVenueIds.has(venue.id) && (!locationId || venue.location_id === locationId),
  );
  const ownVenue = form.watch('venue_source') === 'OWN';
  const onlyVenue =
    !physical || ownVenue || venueId || !clubId ? '' : (soleOf(clubVenues)?.id ?? '');
  const selectedVenue = venues.find((venue) => venue.id === venueId) ?? null;
  const onlySpace = !physical || spaceLabel ? null : soleOf(venueSpaces(selectedVenue));

  useEffect(() => {
    if (onlyLocality) form.setValue('locality', onlyLocality);
  }, [form, onlyLocality]);
  useEffect(() => {
    if (onlyClub) form.setValue('club_id', onlyClub);
  }, [form, onlyClub]);
  useEffect(() => {
    if (onlyVenue) form.setValue('venue_id', onlyVenue);
  }, [form, onlyVenue]);
  useEffect(() => {
    if (!onlySpace) return;
    form.setValue('venue_space_label', onlySpace.label);
    // A copied or draft pod's own spots stay as they are.
    if (!Number(form.getValues('no_of_spots_text')))
      form.setValue('no_of_spots_text', String(onlySpace.capacity));
    // The space object is rebuilt every render; its label is what changes.
  }, [form, onlySpace?.label]); // eslint-disable-line react-hooks/exhaustive-deps
}
