/** A host, and a pod of theirs at an external venue waiting for Duncit's review. */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import type { IHostVenue } from '../../hostVenue.model';

export const DAY_MS = 86_400_000;

export async function seedHost(finance: Record<string, unknown> = {}) {
  const id = new Types.ObjectId();
  await UserModel.create({
    _id: id,
    auth: { email: `host-${id}@x.com` },
    profile: { first_name: 'Asha', last_name: 'Host' },
    finance,
  });
  return String(id);
}

export const venueDetails = (over: Partial<IHostVenue> = {}): IHostVenue => ({
  name: 'Terrace Room',
  address: '14 Vipul Khand',
  landmark: 'Library',
  google_place_id: null,
  image_urls: ['https://cdn.test/a.jpg'],
  venue_key: 'address:14 vipul khand',
  commission_pct: 18,
  review: { status: 'PENDING', submitted_at: new Date(Date.now() - 60_000), reason: '' },
  ...over,
});

export async function seedPod(hostId: string, over: Record<string, unknown> = {}, venue: Partial<IHostVenue> = {}) {
  const pod = await PodModel.create({
    pod_id: `pod-${new Types.ObjectId()}`,
    pod_title: 'Sunday board games',
    pod_hosts_id: [new Types.ObjectId(hostId)],
    club_id: new Types.ObjectId(),
    location_id: new Types.ObjectId(),
    pod_description: 'An evening of friendly board games',
    pod_date_time: new Date(Date.now() + 3 * DAY_MS),
    pod_type: 'PAID',
    pod_amount: 500,
    no_of_spots: 8,
    pod_images_and_videos: [{ url: 'https://cdn.test/pod.jpg', type: 'IMAGE' }],
    is_active: false,
    venue_approval_status: 'PENDING',
    host_venue: venueDetails(venue),
    ...over,
  });
  return String(pod._id);
}
