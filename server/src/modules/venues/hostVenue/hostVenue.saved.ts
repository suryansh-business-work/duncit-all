/**
 * The host's own past venues, offered back to them in Create a Pod. Read from
 * their own pods: nothing new is stored, so each row holds only what may be
 * kept (their words and the Google place_id).
 */
import { Types, type PipelineStage } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import type { IHostVenue } from './hostVenue.model';
import { mapsUrlFor } from './hostVenue.places';

export const SAVED_HOST_VENUES_LIMIT = 20;

interface SavedRow {
  pod_doc_id: Types.ObjectId;
  venue: IHostVenue;
}

/** One row per place (venue_key), the latest time it was sent first. */
export async function myHostVenues(hostUserId: string) {
  const pipeline: PipelineStage[] = [
    // The lead host is whose venue it is; a co-host did not enter it.
    { $match: { 'pod_hosts_id.0': new Types.ObjectId(hostUserId), 'host_venue.venue_key': { $gt: '' } } },
    { $sort: { 'host_venue.review.submitted_at': -1 } },
    { $group: { _id: '$host_venue.venue_key', pod_doc_id: { $first: '$_id' }, venue: { $first: '$host_venue' } } },
    { $sort: { 'venue.review.submitted_at': -1 } },
    { $limit: SAVED_HOST_VENUES_LIMIT },
  ];
  // A pod the host later cancelled still names a place they used.
  const rows = await PodModel.aggregate<SavedRow>(pipeline).option({ includeDeleted: true });
  return rows.map(({ pod_doc_id, venue }) => ({
    id: String(pod_doc_id),
    name: venue.name,
    address: venue.address ?? '',
    landmark: venue.landmark ?? '',
    google_place_id: venue.google_place_id ?? null,
    image_urls: [...(venue.image_urls ?? [])],
    review_status: venue.review.status,
    maps_url: mapsUrlFor(venue),
    last_used_at: new Date(venue.review.submitted_at).toISOString(),
  }));
}
