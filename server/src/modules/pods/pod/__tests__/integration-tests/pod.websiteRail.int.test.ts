/** The websites' upcoming-pods rail says what every guest pays at the venue. */
import { Types } from 'mongoose';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '../../pod.model';
import { websiteUpcomingPods } from '../../pod.websiteRail';

jest.setTimeout(30_000);

const oid = () => new Types.ObjectId();

describe('websiteUpcomingPods', () => {
  it('adds up the mandatory venue charges of each pod, and only those', async () => {
    const club = oid();
    await ClubModel.collection.insertOne({ _id: club, club_name: 'Rail Club', club_id: 'rail-club', admin_user_ids: [oid()] } as never);
    const pod = (n: number, over: Record<string, unknown>) =>
      PodModel.create({
        pod_id: `rail-${n}`,
        pod_title: `Rail ${n}`,
        pod_hosts_id: [oid()],
        club_id: club,
        pod_description: 'A meetup',
        pod_date_time: new Date(Date.now() + n * 3600_000),
        pod_type: 'FREE',
        pod_amount: 0,
        no_of_spots: 10,
        is_active: true,
        ...over,
      });
    await pod(24, {
      place_charges: [
        { label: 'Entry', amount: 200, is_mandatory: true },
        { label: 'Locker', amount: 50, is_mandatory: false },
        { label: 'Old row', amount: 75 },
      ],
    });
    await pod(48, {});

    const rail = await websiteUpcomingPods();
    expect(rail.map((row) => [row.pod_id, row.mandatory_charges_total])).toEqual([
      ['rail-24', 200],
      ['rail-48', 0],
    ]);
  });
});
