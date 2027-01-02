/** The two advisory checks: stored beside the request, never deciding it. */
import { PodModel } from '@modules/pods/pod/pod.model';
import * as ai from '../../hostVenue.ai';
import { queueHostVenueChecks, runHostVenueChecks } from '../../hostVenue.checks';
import * as places from '../../hostVenue.places';
import { recheckHostVenueReview } from '../../hostVenue.review.service';
import { seedHost, seedPod } from './hostVenue.fixture';

let ready: jest.SpyInstance;
let read: jest.SpyInstance;
let find: jest.SpyInstance;
let score: jest.SpyInstance;

beforeEach(() => {
  ready = jest.spyOn(places, 'placesReady').mockResolvedValue(true);
  read = jest.spyOn(places, 'readPlaceOrNull').mockResolvedValue(null);
  find = jest.spyOn(places, 'findPlaceId').mockResolvedValue('p7');
  score = jest.spyOn(ai, 'scoreVenue').mockResolvedValue({ confidence: 64, summary: 'Seen online' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

const checked = async (id: string) => (await PodModel.findById(id).lean())?.host_venue;

describe('runHostVenueChecks', () => {
  it('stores what Google and AI answered, and leaves the review waiting', async () => {
    const id = await seedPod(await seedHost());
    await runHostVenueChecks(id);
    const venue = await checked(id);
    expect(venue?.google_check).toMatchObject({ status: 'FOUND', place_id: 'p7' });
    expect(venue?.ai).toMatchObject({ confidence: 64, summary: 'Seen online' });
    expect(venue?.review.status).toBe('PENDING');
  });

  it('says not found, unavailable or unscored rather than guessing', async () => {
    const id = await seedPod(await seedHost());
    find.mockResolvedValueOnce(null);
    score.mockRejectedValueOnce(new Error('ai down'));
    await runHostVenueChecks(id);
    let venue = await checked(id);
    expect(venue?.google_check).toMatchObject({ status: 'NOT_FOUND' });
    expect(venue?.ai).toMatchObject({ confidence: null, summary: '' });

    find.mockRejectedValueOnce(new Error('google down'));
    await runHostVenueChecks(id);
    venue = await checked(id);
    expect(venue?.google_check).toMatchObject({ status: 'UNAVAILABLE' });

    ready.mockResolvedValueOnce(false);
    await runHostVenueChecks(id);
    expect((await checked(id))?.google_check).toMatchObject({ status: 'UNAVAILABLE' });
  });

  it('reads a picked place, which may not answer', async () => {
    const id = await seedPod(await seedHost(), {}, { google_place_id: 'p1' });
    await runHostVenueChecks(id);
    expect((await checked(id))?.google_check).toMatchObject({ status: 'UNAVAILABLE' });
    read.mockResolvedValue({ place_id: 'p1', photo_refs: [] });
    const review = await recheckHostVenueReview(id);
    expect(review.row.google_status).toBe('FOUND');
    expect(find).not.toHaveBeenCalled();
  });

  it('does nothing for a pod with no external venue, and never throws when queued', async () => {
    await runHostVenueChecks('66a0000000000000000000f1');
    expect(score).not.toHaveBeenCalled();
    queueHostVenueChecks('not-an-id');
    await new Promise((resolve) => setImmediate(resolve));
  });
});
