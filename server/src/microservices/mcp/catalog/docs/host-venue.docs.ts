import { HOST_VENUE_LIMITS, HOST_VENUE_MAX_IMAGES } from '@modules/venues/hostVenue/hostVenue.input';
import { HOST_VENUE_NOTE_MAX } from '@modules/venues/hostVenue/hostVenue.model';
import type { ArgDoc, FieldDocs } from '../field-docs';

/**
 * External venues: a place Duncit has not onboarded. What a host says about one,
 * the Pods console's review of it and the Venues console's list of them.
 */

/** The HostVenueInput of a pod write, by path under `path`. */
export function hostVenueArgs(path: string, text: string): Record<string, string | ArgDoc> {
  const [nameMin, nameMax] = HOST_VENUE_LIMITS.name;
  const [addressMin, addressMax] = HOST_VENUE_LIMITS.address;
  return {
    [path]: text,
    [`${path}.name`]: { text: "The venue's name, in the host's words.", minLength: nameMin, maxLength: nameMax },
    [`${path}.address`]: {
      text: `Typed address, at least ${addressMin} characters; required without google_place_id.`,
      maxLength: addressMax,
    },
    [`${path}.landmark`]: { text: 'Nearby landmark.', maxLength: HOST_VENUE_LIMITS.landmark },
    [`${path}.google_place_id`]: {
      text: 'The place_id of a Google place the host picked (pods_host_venue_place_search), if any.',
      maxLength: HOST_VENUE_LIMITS.placeId,
    },
    [`${path}.image_urls`]: `At most ${HOST_VENUE_MAX_IMAGES} https photos the host uploaded themselves; Google's own photos are refused.`,
  };
}

const REVIEW_POD = 'The pod: a row id from pods_host_venue_reviews_table.';
const VENUE = 'A row id from venues_external_venues_table.';

export const HOST_VENUE_DOCS: FieldDocs = {
  'MUTATION:updateAppSettings': {
    args: {
      'input.venue_request_reminder_minutes':
        "How long before a venue request's deadline the venue is reminded. 0 switches the reminder off; any other value is held between 15 and 1440.",
      'input.venue_request_urgent_minutes':
        "Minutes left at which the request's countdown turns from yellow to red, held between 1 and 1440.",
    },
  },
  'QUERY:hostVenueReview': { args: { pod_doc_id: REVIEW_POD } },
  'MUTATION:decideHostVenueReview': {
    args: {
      pod_doc_id: REVIEW_POD,
      approve: 'true puts the pod on sale; false sends it back to the host.',
      reasons: 'Why it is rejected: at least one when approve is false, ignored when true. Ask the user, never choose for them.',
      reason: {
        text: "The reviewer's own words, which the host reads. Required (5 characters or more) with OTHER.",
        maxLength: HOST_VENUE_NOTE_MAX,
      },
    },
  },
  'MUTATION:recheckHostVenueReview': { args: { pod_doc_id: REVIEW_POD } },
  'QUERY:externalVenue': { args: { id: VENUE } },
  'QUERY:externalVenuePodsTable': { args: { id: VENUE } },
  'QUERY:hostVenuePlaceSearch': {
    args: {
      query: "What the host typed: the place's name or address, 3 characters or more.",
      session_token: 'A new random id for one search; send the same one to pods_host_venue_place.',
      location_id: 'The chosen city, to search near it: an id from platform_locations_table.',
    },
  },
  'QUERY:hostVenuePlace': {
    args: {
      place_id: 'A place_id from pods_host_venue_place_search.',
      session_token: 'The session_token of that search.',
    },
  },
};
