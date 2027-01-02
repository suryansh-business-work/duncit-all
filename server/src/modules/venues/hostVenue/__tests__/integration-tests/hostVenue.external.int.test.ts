/** The Venues console's list of places hosts use that Duncit has not onboarded. */
import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { ClubModel } from '@modules/clubs/club/club.model';
import { externalVenueResolvers } from '../../externalVenue.resolver';
import { externalVenue, externalVenuePodsTable, externalVenuesTable } from '../../externalVenue.service';
import { DAY_MS, seedHost, seedPod } from './hostVenue.fixture';

const review = (daysAgo: number) => ({ status: 'PENDING' as const, submitted_at: new Date(Date.now() - daysAgo * DAY_MS), reason: '' });

describe('external venues', () => {
  it('is one row per place with its pods and hosts, cancelled pods included', async () => {
    const admin = await seedHost();
    const club = await ClubModel.collection.insertOne({ club_name: 'Board Club', admin_user_ids: [new Types.ObjectId(admin)] });
    const first = await seedHost();
    const older = await seedPod(first, { club_id: club.insertedId, deleted_at: new Date() }, { review: review(3) });
    await seedPod(await seedHost(), {}, { name: 'Terrace', review: review(1), image_urls: ['https://cdn.test/a.jpg', 'https://cdn.test/c.jpg'] });
    await seedPod(first, {}, { venue_key: 'place:p1', google_place_id: 'p1', name: 'Cafe', review: review(2) });

    const table = await externalVenuesTable();
    expect(table.total).toBe(2);
    expect(table.rows[0]).toMatchObject({ name: 'Terrace', pods_count: 2, hosts_count: 2, booked_seats: 0, latest_status: 'PENDING' });

    const detail = await externalVenue(table.rows[0].id);
    expect(detail.image_urls).toEqual(['https://cdn.test/a.jpg', 'https://cdn.test/c.jpg']);
    expect(detail.maps_url).toContain('google.com/maps');

    const pods = await externalVenuePodsTable(older);
    expect(pods.total).toBe(2);
    expect(pods.rows.find((row) => row.id === older)).toMatchObject({
      host_name: 'Asha Host',
      club_name: 'Board Club',
      club_admin_names: ['Asha Host'],
      cancelled: true,
    });
  });

  it('refuses an id that names no external venue', async () => {
    await expect(externalVenue('nope')).rejects.toThrow('not found');
    await expect(externalVenue(new Types.ObjectId().toString())).rejects.toThrow('not found');
  });

  it('follows the Venues console’s readers', async () => {
    const member = makeContext({ roles: ['USER'] });
    const id = new Types.ObjectId().toString();
    expect(() => externalVenueResolvers.Query.externalVenuesTable(null, {}, member)).toThrow();
    expect(() => externalVenueResolvers.Query.externalVenue(null, { id }, member)).toThrow();
    expect(() => externalVenueResolvers.Query.externalVenuePodsTable(null, { id }, member)).toThrow();
    const staff = makeContext({ roles: ['SUPER_ADMIN'] });
    await expect(externalVenueResolvers.Query.externalVenuesTable(null, {}, staff)).resolves.toMatchObject({ total: 0 });
    await expect(externalVenueResolvers.Query.externalVenue(null, { id }, staff)).rejects.toThrow('not found');
    await expect(externalVenueResolvers.Query.externalVenuePodsTable(null, { id }, staff)).rejects.toThrow('not found');
  });
});
