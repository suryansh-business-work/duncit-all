import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { websitePodPage } from '@modules/pods/pod/pod.websitePage';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { storeAdminMerchService } from '../../store.admin.merch.service';
import { storeAdminResolvers } from '../../store.admin.resolver';
import { storePetPods, storePodClubs } from '../../store.petPods.service';
import { StoreSettingsModel } from '../../storeSettings.model';
import { storeResolvers } from '../../store.resolver';

/**
 * The store's pet pods: the upcoming pods of the clubs the operator picked, and
 * nothing a visitor of the pod's own page could not already see.
 */

const HOUR = 3_600_000;
const operator = {
  user: { id: new Types.ObjectId().toHexString(), roles: ['ECOMM_STORE_MANAGER'] },
} as unknown as GraphQLContext;

const pickClubs = (pet_pod_clubs: string[]) => storeAdminMerchService.saveSettings(operator, { pet_pod_clubs });

/** Straight into the collection: only the fields the reads touch matter here. */
async function seedClub(club_id: string, over: Record<string, unknown> = {}) {
  const _id = new Types.ObjectId();
  await ClubModel.collection.insertOne({ _id, club_id, club_name: `Club ${club_id}`, ...over } as never);
  return _id;
}

let podSeq = 0;
async function seedPod(club_id: Types.ObjectId, over: Record<string, unknown> = {}) {
  podSeq += 1;
  await PodModel.collection.insertOne({
    pod_id: `pod-${podSeq}`,
    pod_title: `Pod ${podSeq}`,
    pod_date_time: new Date(Date.now() + podSeq * HOUR),
    pod_type: 'PAID',
    is_active: true,
    deleted_at: null,
    club_id,
    ...over,
  } as never);
}

describe('storePetPods', () => {
  it('reads as none picked in settings saved before the choice existed', async () => {
    await StoreSettingsModel.collection.insertOne({ singleton_key: 'store' } as never);
    const settings = await storeAdminResolvers.Query.storeAdminSettings({}, {}, operator);
    expect(settings.pet_pod_clubs).toEqual([]);
    expect(await storePetPods()).toEqual([]);
  });

  it('lists nothing until the operator picks a club', async () => {
    await seedPod(await seedClub('pawfect'));
    expect(await storePetPods()).toEqual([]);
  });

  it('gives the upcoming pods of the picked clubs, soonest first, with what the pod page shows', async () => {
    const venue = new Types.ObjectId();
    await VenueModel.collection.insertOne({ _id: venue, venue_name: 'High Tails Pet Cafe', locality: 'Gomti Nagar', city: 'Lucknow' } as never);
    const paws = await seedClub('pawfect');
    const chess = await seedClub('chess');
    const hidden = await seedClub('secret', { is_hidden: true });
    const start = new Date(Date.now() + 100 * HOUR);
    const end = new Date(start.getTime() + HOUR);
    await seedPod(paws, {
      pod_id: 'meetup',
      pod_title: 'Dog Parents Meetup',
      pod_description: '<p>Bring  your dog.</p>',
      pod_date_time: start,
      pod_end_date_time: end,
      pod_amount: 746,
      pod_images_and_videos: [{ url: 'https://x/v.mp4', type: 'VIDEO' }, { url: 'https://x/p.jpg', type: 'IMAGE' }],
      venue_id: venue,
      no_of_spots: 1,
      pod_attendees: [new Types.ObjectId()],
      available_perks: ['Water bowls'],
    });
    await seedPod(paws, { pod_id: 'social', pod_date_time: new Date(Date.now() + HOUR), pod_type: 'FREE', pod_amount: 50, zone_name: 'Hazratganj' });
    await seedPod(paws, { pod_id: 'bare', pod_date_time: new Date(Date.now() + 2 * HOUR) });
    await seedPod(paws, { pod_id: 'over', pod_date_time: new Date(Date.now() - HOUR) });
    await seedPod(paws, { pod_id: 'off', is_active: false });
    await seedPod(chess, { pod_id: 'blitz' });
    await seedPod(hidden, { pod_id: 'whisper' });
    await pickClubs([' Pawfect ', 'secret']);

    const pods = await storeResolvers.Query.storePetPods(undefined, {});
    expect(pods.map((pod) => pod.pod_slug)).toEqual(['social', 'bare', 'meetup']);
    expect(pods[0]).toMatchObject({ price: 0, place: 'Hazratganj', image_url: '', ends_at: null, description: '', perks: [], sold_out: false });
    expect(pods[1]).toMatchObject({ price: 0, place: '' });
    expect(pods[2]).toEqual({
      id: expect.any(String),
      title: 'Dog Parents Meetup',
      description: 'Bring your dog.',
      image_url: 'https://x/p.jpg',
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
      place: 'High Tails Pet Cafe, Gomti Nagar, Lucknow',
      price: 746,
      sold_out: true,
      ended: false,
      perks: ['Water bowls'],
      club_slug: 'pawfect',
      pod_slug: 'meetup',
    });

    expect(await storePetPods(1)).toHaveLength(1);
    expect(await storePetPods(-3)).toHaveLength(1);
    // The pod's own page reads the same place, picture and words.
    expect(await websitePodPage('pawfect', 'meetup')).toMatchObject({
      description: 'Bring your dog.',
      image_urls: ['https://x/p.jpg'],
      venue_name: 'High Tails Pet Cafe',
      locality: 'Gomti Nagar',
      city: 'Lucknow',
    });
  });
});

describe('storePetPods with the past', () => {
  it('shows the latest pods that are over, marked so, only while nothing is coming up', async () => {
    const paws = await seedClub('pawfect');
    await pickClubs(['pawfect']);
    await seedPod(paws, { pod_id: 'long-ago', pod_date_time: new Date(Date.now() - 9 * HOUR) });
    await seedPod(paws, { pod_id: 'just-over', pod_date_time: new Date(Date.now() - HOUR) });

    expect(await storePetPods()).toEqual([]);
    expect((await storePetPods(5, true)).map((pod) => [pod.pod_slug, pod.ended])).toEqual([['just-over', true], ['long-ago', true]]);

    await seedPod(paws, { pod_id: 'soon', pod_date_time: new Date(Date.now() + HOUR) });
    expect((await storePetPods(5, true)).map((pod) => [pod.pod_slug, pod.ended])).toEqual([['soon', false]]);
  });
});

describe('the pet-pods picker', () => {
  it('offers every visible club by name, to the store staff only', async () => {
    await seedClub('zebra', { club_name: 'Zebra club' });
    await seedClub('ants', { club_name: 'Ants club' });
    await seedClub('secret', { is_hidden: true });
    const wanted = [
      { slug: 'ants', name: 'Ants club' },
      { slug: 'zebra', name: 'Zebra club' },
    ];
    expect(await storePodClubs()).toEqual(wanted);
    const field = storeAdminResolvers.Query.storeAdminPodClubs as (p: unknown, a: Record<string, unknown>, c: GraphQLContext) => unknown;
    expect(await field(undefined, {}, operator)).toEqual(wanted);
  });

  it('saves the pick and gives it back; a save without it leaves it alone', async () => {
    await pickClubs(['pawfect', 'pawfect', '']);
    await storeAdminMerchService.saveSettings(operator, { store_name: 'Duncit Pet Store' });
    const read = storeAdminResolvers.Query.storeAdminSettings as (p: unknown, a: Record<string, unknown>, c: GraphQLContext) => unknown;
    expect(await read(undefined, {}, operator)).toMatchObject({ pet_pod_clubs: ['pawfect'] });
    await pickClubs([]);
    expect(await read(undefined, {}, operator)).toMatchObject({ pet_pod_clubs: [] });
  });
});
