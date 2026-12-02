/**
 * Discover pods near you: which live pods a radius around a point returns,
 * in what order, and what the map gets back for each.
 */
import { Types } from 'mongoose';
import { PodModel } from '../../pod.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { ClubModel } from '@modules/clubs/club/club.model';
import { findNearbyPods } from '../../pod.nearby';
import { podResolvers } from '../../pod.resolver';
import { makeContext } from '@test/harness';

// Seeding runs the pod model's hooks for nine pods; a cold in-memory database needs longer than the default.
jest.setTimeout(30_000);

const oid = () => new Types.ObjectId();
const inHours = (h: number) => new Date(Date.now() + h * 3600_000);
// Lucknow (Gomti Nagar) and points around it.
const HERE = { lat: 26.8467, lng: 80.9462 };

let seq = 0;
async function seedWorld() {
  const club = oid();
  await ClubModel.collection.insertOne({ _id: club, club_name: 'Aesthetic Club', admin_user_ids: [oid()] });
  const venue = async (lat: number | null, lng: number | null) => {
    const _id = oid();
    await VenueModel.collection.insertOne({ _id, venue_name: `Venue ${++seq}`, owner_user_id: oid(), lat, lng });
    return _id;
  };
  const near = await venue(26.8467, 80.9462); // 0 km
  const twoKm = await venue(26.8647, 80.9462); // ~2 km north
  const far = await venue(27.2, 80.9462); // ~39 km
  const noPin = await venue(null, null);
  // Inside the 5 km box's corner but ~6 km away: the true-distance cut, not the box, leaves it out.
  const corner = await venue(26.8867, 80.9912);
  // Inside the circle with no pods at all.
  await venue(26.85, 80.95);
  const pod = (venueId: Types.ObjectId, over: Record<string, unknown> = {}) =>
    PodModel.create({
      pod_id: `near-${++seq}`,
      pod_title: `Pod ${seq}`,
      pod_hosts_id: [oid()],
      club_id: club,
      venue_id: venueId,
      pod_description: 'A meetup',
      pod_date_time: inHours(48),
      pod_type: 'PAID',
      pod_amount: 499,
      no_of_spots: 24,
      is_active: true,
      ...over,
    });
  const loopsLater = await pod(near, { pod_title: 'Loops & Lattes', pod_date_time: inHours(72) });
  const loopsSooner = await pod(near, { pod_title: 'Sketch Night', pod_date_time: inHours(24) });
  const ongoing = await pod(twoKm, { pod_title: 'On now', pod_date_time: inHours(-1), pod_end_date_time: inHours(1) });
  await pod(near, { pod_title: 'Last week', pod_date_time: inHours(-200), pod_end_date_time: inHours(-198) });
  await pod(near, { pod_title: 'Hidden', is_hidden: true });
  await pod(near, { pod_title: 'Awaiting venue', venue_approval_status: 'PENDING' });
  await pod(near, { pod_title: 'Switched off', is_active: false });
  await pod(far, { pod_title: 'Too far' });
  await pod(noPin, { pod_title: 'No pin' });
  await pod(corner, { pod_title: 'Box corner' });
  return { loopsSooner, loopsLater, ongoing };
}

const titles = (rows: { pod: { pod_title?: string } }[]) => rows.map((row) => row.pod.pod_title);

describe('nearbyPods', () => {
  it('lists only live, visible pods inside the radius, nearest first, then soonest', async () => {
    await seedWorld();
    const rows = await findNearbyPods({ ...HERE, radius_km: 5, limit: 100 });
    expect(titles(rows)).toEqual(['Sketch Night', 'Loops & Lattes', 'On now']);
    expect(titles(rows)).not.toContain('Box corner');
    expect(rows[0]).toMatchObject({ distance_km: 0, lat: 26.8467, lng: 80.9462 });
    expect(rows[2].distance_km).toBeGreaterThan(1.9);
    expect(rows[2].distance_km).toBeLessThan(2.1);
  });

  it('caps the list at the count asked for, keeping the nearest', async () => {
    await seedWorld();
    expect(titles(await findNearbyPods({ ...HERE, radius_km: 25, limit: 1 }))).toEqual(['Sketch Night']);
    await expect(findNearbyPods({ ...HERE, radius_km: 25, limit: 0 })).resolves.toEqual([]);
  });

  it('leaves out a venue past the radius even at the 25 km maximum', async () => {
    await seedWorld();
    const rows = await findNearbyPods({ ...HERE, radius_km: 25, limit: 100 });
    expect(titles(rows)).not.toContain('Too far');
    expect(titles(rows)).not.toContain('No pin');
  });

  it('answers nothing where there is no venue in the circle', async () => {
    await seedWorld();
    await expect(findNearbyPods({ lat: 19.076, lng: 72.8777, radius_km: 10, limit: 100 })).resolves.toEqual([]);
  });

  it.each([
    [{ lat: 91, lng: 0, radius_km: 5, limit: 10 }, 'lat must be between -90 and 90'],
    [{ lat: 0, lng: -181, radius_km: 5, limit: 10 }, 'lng must be between -180 and 180'],
    [{ lat: 0, lng: 0, radius_km: 0.5, limit: 10 }, 'radius_km must be between 1 and 25'],
    [{ lat: 0, lng: 0, radius_km: 26, limit: 10 }, 'radius_km must be between 1 and 25'],
    [{ lat: 0, lng: 0, radius_km: 5, limit: 101 }, 'limit must be a whole number between 0 and 100'],
    [{ lat: 0, lng: 0, radius_km: 5, limit: 2.5 }, 'limit must be a whole number between 0 and 100'],
    [{ lat: Number.NaN, lng: 0, radius_km: 5, limit: 1 }, 'lat must be between -90 and 90'],
  ])('refuses %p with BAD_USER_INPUT', async (input, message) => {
    await expect(findNearbyPods(input)).rejects.toMatchObject({ message, extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('handles a point next to a pole without a runaway longitude box', async () => {
    await expect(findNearbyPods({ lat: 90, lng: 0, radius_km: 25, limit: 10 })).resolves.toEqual([]);
  });

  it('answers through the public resolver, signed out, with each pod resolved', async () => {
    await seedWorld();
    const rows = await podResolvers.Query.nearbyPods({}, { input: { ...HERE, radius_km: 5, limit: 2 } }, makeContext(null));
    expect(rows.map((row) => row.pod.pod_title)).toEqual(['Sketch Night', 'Loops & Lattes']);
  });
});
