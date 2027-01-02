/** A pod at the host's own venue: what Create Pod asks for and what it sends. */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { buildCreatePodInput } from '../create-pod.payload';
import { refinePodWindow, refineVenueOrMeeting } from '../create-pod.refine';
import { blankCreatePodForm, type CreatePodFormValues } from '../create-pod.types';
import { fallbackT } from '../../../../i18n/fallback';

const own: CreatePodFormValues = {
  ...blankCreatePodForm,
  pod_mode: 'PHYSICAL',
  venue_source: 'OWN',
  venue_id: 'venue-1',
  venue_slot_id: 'slot-9',
  own_venue_name: ' Terrace Room ',
  own_venue_address: '14 Vipul Khand',
};

const issuesOf = (values: CreatePodFormValues) => {
  const schema = z.any().superRefine((v, ctx) => {
    refineVenueOrMeeting(v as CreatePodFormValues, ctx, fallbackT);
    refinePodWindow(v as CreatePodFormValues, ctx, fallbackT, null);
  });
  return (schema.safeParse(values).error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('own-venue rules', () => {
  const start = new Date(Date.now() + 48 * 3_600_000);
  const end = new Date(Date.now() + 50 * 3_600_000);

  it('asks for the host’s venue and an end time, never a Duncit venue or booking', () => {
    const blank = { ...own, own_venue_name: '', own_venue_address: '', venue_id: '', pod_date_time: start, pod_end_date_time: null };

    expect(issuesOf(blank)).toEqual([
      `own_venue_name: ${fallbackT('mweb.createPod.ownVenue.validation.name')}`,
      `own_venue_address: ${fallbackT('mweb.createPod.ownVenue.validation.address')}`,
      `pod_end_date_time: ${fallbackT('mweb.createPod.ownVenue.validation.end')}`,
    ]);
  });

  it('passes a named venue with its window', () => {
    expect(issuesOf({ ...own, pod_date_time: start, pod_end_date_time: end })).toEqual([]);
  });

  it('sends the host’s venue and drops any Duncit venue, slot and offer still in the form', () => {
    const input = buildCreatePodInput(own);

    expect(input).toMatchObject({
      venue_id: null,
      venue_slot_id: null,
      venue_offer: null,
      host_venue: { name: 'Terrace Room', address: '14 Vipul Khand', google_place_id: null, image_urls: [] },
    });
  });

  it('sends no host venue for a Duncit venue pod', () => {
    expect(buildCreatePodInput({ ...own, venue_source: 'DUNCIT' })).not.toHaveProperty('host_venue');
  });
});
