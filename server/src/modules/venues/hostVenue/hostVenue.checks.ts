/**
 * The two advisory checks a host venue gets before a person reviews it: does
 * Google know the place, and how likely does AI think it is that it exists.
 * Neither approves or rejects anything.
 */
import type { Types } from 'mongoose';
import { LocationModel } from '@modules/platform/location/location.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { logs } from '@observability/log';
import { scoreVenue } from './hostVenue.ai';
import type { HostVenueGoogleStatus, IHostVenue } from './hostVenue.model';
import { findPlaceId, placesReady, readPlaceOrNull } from './hostVenue.places';

interface GoogleCheck {
  status: HostVenueGoogleStatus;
  place_id: string | null;
}

const UNAVAILABLE: GoogleCheck = { status: 'UNAVAILABLE', place_id: null };

async function googleCheck(venue: IHostVenue, city: string): Promise<GoogleCheck> {
  if (!(await placesReady())) return UNAVAILABLE;
  if (venue.google_place_id) {
    const place = await readPlaceOrNull(venue.google_place_id);
    return place ? { status: 'FOUND', place_id: place.place_id } : UNAVAILABLE;
  }
  try {
    const placeId = await findPlaceId([venue.name, venue.address, city].filter(Boolean).join(', '));
    return placeId ? { status: 'FOUND', place_id: placeId } : { status: 'NOT_FOUND', place_id: null };
  } catch {
    // Already logged by the Places call; the reviewer is told the check did not run.
    return UNAVAILABLE;
  }
}

async function cityName(locationId: Types.ObjectId | null | undefined): Promise<string> {
  if (!locationId) return '';
  const location = await LocationModel.findById(locationId).select('location_name').lean<{ location_name?: string }>();
  return location?.location_name ?? '';
}

/** Runs both checks and stores their results, unless the host has sent the venue again meanwhile. */
export async function runHostVenueChecks(podDocId: string): Promise<void> {
  const pod = await PodModel.findById(podDocId).select('host_venue location_id').lean();
  const venue = pod?.host_venue;
  if (!pod || !venue) return;
  const city = await cityName(pod.location_id);
  const [google, score] = await Promise.all([
    googleCheck(venue, city),
    scoreVenue({ name: venue.name, address: venue.address, landmark: venue.landmark, city }).catch((error: unknown) => {
      logs.server.warn('hostVenue', 'scoreVenue', { error, pod_id: podDocId });
      return null;
    }),
  ]);
  const checkedAt = new Date();
  await PodModel.updateOne(
    { _id: pod._id, 'host_venue.review.submitted_at': venue.review.submitted_at },
    {
      $set: {
        'host_venue.google_check': { ...google, checked_at: checkedAt },
        'host_venue.ai': { confidence: score?.confidence ?? null, summary: score?.summary ?? '', checked_at: checkedAt },
      },
    }
  );
}

/** Fire-and-forget after a pod is sent for review: the host never waits on Google or AI. */
export function queueHostVenueChecks(podDocId: string): void {
  runHostVenueChecks(podDocId).catch((error: unknown) =>
    logs.server.error('hostVenue', 'runHostVenueChecks', { error, pod_id: podDocId })
  );
}
