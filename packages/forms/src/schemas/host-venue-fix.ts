/** Correcting a rejected own venue (mWeb and the native app): what Duncit
 * reviews again. The bounds are `ownVenueIssues` (@duncit/utils). */
import { z } from 'zod';
import { hostVenueInput, ownVenueDefaults, ownVenueIssues, type OwnVenueFields } from '@duncit/utils';

import type { Translate } from './translate';

/** The same fields Create Pod fills, so a saved venue drops straight in. */
export type HostVenueFixValues = Omit<OwnVenueFields, 'venue_source'>;

/** What the pod holds now. */
export interface HostVenueStored {
  name: string;
  address: string;
  landmark: string;
  google_place_id?: string | null;
  image_urls: readonly string[];
}

export function makeHostVenueFixSchema(t: Translate) {
  return z
    .object({
      own_venue_name: z.string(),
      own_venue_address: z.string(),
      own_venue_landmark: z.string(),
      own_venue_place_id: z.string(),
      own_venue_images: z.string(),
    })
    .superRefine((values, ctx) => {
      for (const issue of ownVenueIssues({ ...ownVenueDefaults, ...values })) {
        ctx.addIssue({ code: 'custom', path: [issue.field], message: t(issue.key) });
      }
    });
}

export const hostVenueFixDefaults = (venue: Readonly<HostVenueStored>): HostVenueFixValues => ({
  own_venue_name: venue.name,
  own_venue_address: venue.address,
  own_venue_landmark: venue.landmark,
  own_venue_place_id: venue.google_place_id ?? '',
  own_venue_images: venue.image_urls.join('\n'),
});

/** `HostResubmitPodInput.host_venue`. */
export const hostVenueFixInput = (values: Readonly<HostVenueFixValues>) =>
  hostVenueInput({ ...values, venue_source: 'OWN' });
