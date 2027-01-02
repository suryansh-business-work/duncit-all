/**
 * Google Places (New) for a host's own venue, through the platform's Maps key.
 * Everything returned here is shown live and thrown away: Google Maps Platform
 * terms allow keeping only the place_id.
 */
import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { outboundFetch } from '@utils/outboundFetch';
import { consume } from '@modules/platform/rateLimit/rateLimit.store';
import type { GeoPoint } from '@modules/platform/location/location.geo';

const BASE = 'https://places.googleapis.com/v1';
const TIMEOUT_MS = 8000;
const SEARCH_RADIUS_M = 30_000;
const MIN_QUERY = 3;
const MAX_PHOTOS = 6;
const PHOTO_WIDTH_PX = 800;
const DETAIL_FIELDS = 'id,displayName,formattedAddress,googleMapsUri,businessStatus,types,photos';

interface PlacePhotoRef {
  name: string;
  authorAttributions?: { displayName?: string; uri?: string }[];
}

interface PlaceBody {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  googleMapsUri?: string;
  businessStatus?: string;
  types?: string[];
  photos?: PlacePhotoRef[];
}

export interface GooglePlace {
  place_id: string;
  name: string;
  address: string;
  maps_url: string | null;
  is_business: boolean;
  business_status: string | null;
  /** Photo references; their URLs are fetched only when a screen asks for `photos`. */
  photo_refs: PlacePhotoRef[];
}

export const placesReady = async (): Promise<boolean> => (await getRuntimeEnvValue('GOOGLE_MAP_API')).trim() !== '';

export function placesUnavailable(): GraphQLError {
  return new GraphQLError('Google search is not available right now. Type the venue address instead.', {
    extensions: { code: 'GOOGLE_SEARCH_UNAVAILABLE' },
  });
}

/** A paid call per request, so one person is held to `limit` of them a minute. */
export async function assertPlacesAllowance(userId: string, kind: 'search' | 'place', limit: number): Promise<void> {
  const used = await consume({ key: `hostVenue:${kind}:${userId}`, algorithm: 'SLIDING_WINDOW', limit, windowSeconds: 60, burst: 0 });
  if (used.exceeded) {
    throw new GraphQLError('Too many searches. Please wait a minute.', { extensions: { code: 'RATE_LIMITED' } });
  }
}

async function placesCall<T>(action: string, path: string, fieldMask: string | null, body?: object): Promise<T> {
  const key = (await getRuntimeEnvValue('GOOGLE_MAP_API')).trim();
  if (!key) throw placesUnavailable();
  try {
    const res = await outboundFetch('Google Places', `${BASE}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        ...(fieldMask ? { 'X-Goog-FieldMask': fieldMask } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return (await res.json()) as T;
    // 403 here usually means "Places API (New)" is not enabled on the key's project.
    logs.server.warn('hostVenue', action, { status: res.status, msg: 'Google Places refused the request' });
  } catch (error) {
    logs.server.warn('hostVenue', action, { error, msg: 'Google Places request failed' });
  }
  throw placesUnavailable();
}

interface AutocompleteBody {
  suggestions?: {
    placePrediction?: {
      placeId?: string;
      structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
    };
  }[];
}

/** Places and addresses matching what the host has typed, near their city when known. */
export async function searchSuggestions(query: string, sessionToken: string, near: GeoPoint | null) {
  const input = query.trim();
  if (input.length < MIN_QUERY) return [];
  const body = await placesCall<AutocompleteBody>('autocomplete', 'places:autocomplete', null, {
    input,
    sessionToken,
    includedRegionCodes: ['in'],
    ...(near
      ? { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: SEARCH_RADIUS_M } } }
      : {}),
  });
  return (body.suggestions ?? []).flatMap(({ placePrediction: hit }) =>
    hit?.placeId
      ? [
          {
            place_id: hit.placeId,
            primary_text: hit.structuredFormat?.mainText?.text ?? '',
            secondary_text: hit.structuredFormat?.secondaryText?.text ?? '',
          },
        ]
      : []
  );
}

/** One place as Google describes it now; throws GOOGLE_SEARCH_UNAVAILABLE when Google cannot answer. */
export async function readPlace(placeId: string, sessionToken?: string | null): Promise<GooglePlace> {
  const session = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : '';
  const body = await placesCall<PlaceBody>('details', `places/${encodeURIComponent(placeId)}${session}`, DETAIL_FIELDS);
  return {
    place_id: body.id ?? placeId,
    name: body.displayName?.text ?? '',
    address: body.formattedAddress ?? '',
    maps_url: body.googleMapsUri ?? null,
    is_business: !!body.businessStatus || !!body.types?.includes('establishment'),
    business_status: body.businessStatus ?? null,
    photo_refs: (body.photos ?? []).slice(0, MAX_PHOTOS),
  };
}

/** The place, or null when Google cannot answer. */
export const readPlaceOrNull = (placeId: string, sessionToken?: string | null): Promise<GooglePlace | null> =>
  readPlace(placeId, sessionToken).catch(() => null);

/** The id of Google's best match for a typed venue, or null when it knows none. */
export async function findPlaceId(textQuery: string): Promise<string | null> {
  const body = await placesCall<{ places?: { id?: string }[] }>('textSearch', 'places:searchText', 'places.id', {
    textQuery,
    regionCode: 'in',
    pageSize: 1,
  });
  return body.places?.[0]?.id ?? null;
}

/** Short-lived photo URLs with the author Google requires beside each; a photo that fails is left out. */
export async function placePhotos(refs: readonly PlacePhotoRef[]) {
  const photos = await Promise.all(
    refs.map(async (ref) => {
      const media = await placesCall<{ photoUri?: string }>(
        'photo',
        `${ref.name}/media?maxWidthPx=${PHOTO_WIDTH_PX}&skipHttpRedirect=true`,
        null
      ).catch(() => null);
      const author = ref.authorAttributions?.[0];
      return media?.photoUri
        ? { url: media.photoUri, author_name: author?.displayName ?? '', author_url: author?.uri ?? null }
        : null;
    })
  );
  return photos.filter((photo) => photo !== null);
}

/** A link that opens the place in Google Maps: built from the host's words and the id, no API call. */
export function mapsUrlFor(venue: { name: string; address?: string | null; google_place_id?: string | null }): string {
  const query = [venue.name, venue.address].filter(Boolean).join(', ');
  const id = venue.google_place_id ? `&query_place_id=${encodeURIComponent(venue.google_place_id)}` : '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}${id}`;
}
