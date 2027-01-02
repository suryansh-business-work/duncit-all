/** What a host may say about their own venue, checked on every path that stores it. */
import { GraphQLError } from 'graphql';
import type { HostVenueDetails } from './hostVenue.model';

export const HOST_VENUE_MAX_IMAGES = 6;
export const HOST_VENUE_LIMITS = { name: [2, 120], address: [5, 300], landmark: 120, placeId: 300, url: 1000 } as const;

export interface HostVenueInput {
  name?: string | null;
  address?: string | null;
  landmark?: string | null;
  google_place_id?: string | null;
  image_urls?: string[] | null;
}

function refuse(field: keyof HostVenueInput, message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'HOST_VENUE_INVALID', field } });
}

/** Google's own image hosts: its photos may be shown live, never copied onto a pod. */
const GOOGLE_IMAGE_HOSTS = ['googleusercontent.com', 'googleapis.com', 'gstatic.com', 'ggpht.com'];

function isHostUpload(url: string): boolean {
  if (url.length > HOST_VENUE_LIMITS.url || !URL.canParse(url)) return false;
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && !GOOGLE_IMAGE_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`));
}

function imageUrls(input: HostVenueInput): string[] {
  const urls = (input.image_urls ?? []).map((url) => url.trim()).filter(Boolean);
  if (urls.length > HOST_VENUE_MAX_IMAGES) refuse('image_urls', `Add at most ${HOST_VENUE_MAX_IMAGES} venue photos`);
  if (!urls.every(isHostUpload)) refuse('image_urls', 'Upload the venue photos yourself');
  return urls;
}

/**
 * What makes two uses the same place: the Google place_id the host picked, else
 * the typed address with case, punctuation and spacing taken out. Built only
 * from what may be stored, so it holds nothing Google said.
 */
export function hostVenueKey({ google_place_id, address }: Pick<HostVenueDetails, 'google_place_id' | 'address'>): string {
  if (google_place_id) return `place:${google_place_id}`;
  const words = address.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return `address:${words.join(' ')}`;
}

/** The trimmed details, or the first field that is wrong. */
export function cleanHostVenue(input: HostVenueInput): HostVenueDetails {
  const name = (input.name ?? '').trim();
  const [nameMin, nameMax] = HOST_VENUE_LIMITS.name;
  if (name.length < nameMin || name.length > nameMax) refuse('name', `Venue name needs ${nameMin} to ${nameMax} characters`);
  const placeId = (input.google_place_id ?? '').trim() || null;
  if (placeId && (placeId.length > HOST_VENUE_LIMITS.placeId || !/^[\w-]+$/.test(placeId))) {
    refuse('google_place_id', 'Pick the place again');
  }
  const address = (input.address ?? '').trim();
  const [addressMin, addressMax] = HOST_VENUE_LIMITS.address;
  // A place picked from Google carries its own address; a typed one is all there is.
  if (!placeId && address.length < addressMin) refuse('address', 'Enter the venue address');
  if (address.length > addressMax) refuse('address', `Keep the address within ${addressMax} characters`);
  const landmark = (input.landmark ?? '').trim();
  if (landmark.length > HOST_VENUE_LIMITS.landmark) {
    refuse('landmark', `Keep the landmark within ${HOST_VENUE_LIMITS.landmark} characters`);
  }
  return { name, address, landmark, google_place_id: placeId, image_urls: imageUrls(input) };
}
