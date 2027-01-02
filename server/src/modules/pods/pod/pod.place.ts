import { Types } from 'mongoose';
import { LocationModel } from '@modules/platform/location/location.model';
import { VenueModel } from '@modules/venues/venue/venue.model';

const VENUE_PLACE_FIELDS = 'venue_name address_line1 address_line2 locality city state country postal_code';
const LOCATION_PLACE_FIELDS = 'location_name city state country location_pincode location_zones';

/** Where a pod happens, in the two lines every surface shows: a short place
 * name and the address under it. Either may be null for a pod that has
 * neither a venue nor a location. */
export interface PodPlace {
  label: string | null;
  detail: string | null;
  /** The area for a card chip: the venue's locality, else the pod's zone.
   * Null for a virtual pod, and for a pod with neither. */
  locality: string | null;
}

interface PlaceCache {
  venues: Map<string, Promise<any>>;
  locations: Map<string, Promise<any>>;
}

const cleanParts = (parts: Array<string | null | undefined>) =>
  parts.map((part) => part?.trim()).filter(Boolean) as string[];

const joinParts = (parts: Array<string | null | undefined>) => cleanParts(parts).join(', ');

/**
 * The lookups, memoised for the length of one operation. The carrier is
 * whatever holds that cache — the GraphQL context while a query resolves, a
 * plain object for a one-off caller such as a share link — so it is typed as
 * loosely as the pod document beside it.
 */
const getPlaceCache = (carrier: any): PlaceCache => {
  carrier.__podPlaceCache ??= { venues: new Map(), locations: new Map() };
  return carrier.__podPlaceCache;
};

export async function resolvePodPlace(parent: any, carrier: any): Promise<PodPlace> {
  if (parent.__podPlace) return parent.__podPlace;
  const cache = getPlaceCache(carrier);

  if ((parent.pod_mode ?? 'PHYSICAL') === 'VIRTUAL') {
    parent.__podPlace = {
      label: 'Virtual pod',
      detail: parent.meeting_platform || 'Online',
      locality: null,
    };
    return parent.__podPlace;
  }

  const zoneName = parent.zone_name?.trim() || '';
  // The host's own venue has no Venue record: its words are the host's.
  if (parent.host_venue && !parent.venue_id) {
    parent.__podPlace = {
      label: parent.host_venue.name,
      detail: parent.host_venue.address || zoneName || '',
      locality: zoneName || null,
    };
    return parent.__podPlace;
  }
  if (parent.venue_id) {
    const key = String(parent.venue_id);
    if (!cache.venues.has(key)) {
      cache.venues.set(
        key,
        VenueModel.findById(key).select(VENUE_PLACE_FIELDS).lean().exec()
      );
    }
    const venue = await cache.venues.get(key);
    if (venue) {
      parent.__podPlace = {
        label: venue.venue_name || joinParts([venue.locality, venue.city]) || 'Venue',
        detail: joinParts([
          venue.address_line1,
          venue.address_line2,
          venue.locality,
          venue.city,
          venue.state,
          venue.postal_code,
          venue.country,
        ]),
        locality: venue.locality?.trim() || zoneName || null,
      };
      return parent.__podPlace;
    }
  }

  if (parent.location_id) {
    const key = String(parent.location_id);
    if (!cache.locations.has(key)) {
      cache.locations.set(
        key,
        LocationModel.findById(key).select(LOCATION_PLACE_FIELDS).lean().exec()
      );
    }
    const location = await cache.locations.get(key);
    if (location) {
      const zone = (location.location_zones ?? []).find((item: any) => item.zone_name === zoneName);
      const city = location.city || location.location_name;
      parent.__podPlace = {
        label: joinParts([zoneName, city]) || city || location.location_name,
        detail: joinParts([location.state, zone?.pincode || location.location_pincode, location.country]),
        locality: zoneName || null,
      };
      return parent.__podPlace;
    }
  }

  parent.__podPlace = zoneName
    ? { label: zoneName, detail: '', locality: zoneName }
    : { label: null, detail: null, locality: null };
  return parent.__podPlace;
}

interface PodPlaceRow {
  pod_mode?: string | null;
  venue_id?: Types.ObjectId | string | null;
  location_id?: Types.ObjectId | string | null;
}

/** The ids in `ids` this memo has not seen yet, valid ones only — a malformed
 * id is left for `resolvePodPlace`, which fails that one row as it always did. */
const unseen = (ids: Set<string>, memo: Map<string, Promise<any>>) =>
  [...ids].filter((id) => !memo.has(id) && Types.ObjectId.isValid(id));

/**
 * Every venue and location a page of pods names, in one read each, written into
 * the same per-operation memo `resolvePodPlace` reads. A feed's place_label /
 * place_detail then resolve from memory instead of a findById per distinct
 * place, one round trip after the list had already come back.
 */
export async function primePodPlaces(
  carrier: any,
  rows: readonly (PodPlaceRow | null | undefined)[]
): Promise<void> {
  const cache = getPlaceCache(carrier);
  const venueIds = new Set<string>();
  const locationIds = new Set<string>();
  for (const row of rows) {
    if (!row || (row.pod_mode ?? 'PHYSICAL') === 'VIRTUAL') continue;
    if (row.venue_id) venueIds.add(String(row.venue_id));
    if (row.location_id) locationIds.add(String(row.location_id));
  }
  const venues = unseen(venueIds, cache.venues);
  const locations = unseen(locationIds, cache.locations);
  // Priming is an optimisation, as primeMany's is: a failed read leaves the memo
  // untouched and each row's resolver looks its place up itself, rather than
  // failing the whole list over a field that has not been asked for yet.
  const read = await Promise.all([
    venues.length ? VenueModel.find({ _id: { $in: venues } }).select(VENUE_PLACE_FIELDS).lean().exec() : [],
    locations.length
      ? LocationModel.find({ _id: { $in: locations } }).select(LOCATION_PLACE_FIELDS).lean().exec()
      : [],
  ]).catch(() => null);
  if (!read) return;
  const [venueDocs, locationDocs] = read;
  const venueById = new Map(venueDocs.map((doc: any) => [String(doc._id), doc]));
  const locationById = new Map(locationDocs.map((doc: any) => [String(doc._id), doc]));
  for (const id of venues) cache.venues.set(id, Promise.resolve(venueById.get(id) ?? null));
  for (const id of locations) cache.locations.set(id, Promise.resolve(locationById.get(id) ?? null));
}

/**
 * Where a pod happens as ONE line, for a message with room for a place and not
 * an address: the venue's name, or a virtual pod's meeting platform.
 *
 * It reads the same `resolvePodPlace` every surface does rather than joining
 * venue fields again — the pod booking receipt shipped a literal
 * `{{venue_line}}` precisely because it had no venue of its own to send. A pod
 * whose venue is gone still has to say something: a blank here would print the
 * label with nothing after it.
 */
export async function podPlaceLine(pod: any): Promise<string> {
  const place = await resolvePodPlace(pod, {});
  const line = (pod.pod_mode ?? 'PHYSICAL') === 'VIRTUAL' ? place.detail : place.label;
  return line?.trim() || '—';
}
