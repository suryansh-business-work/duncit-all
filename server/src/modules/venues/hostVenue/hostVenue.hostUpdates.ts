/**
 * A rejected own venue, as a row of the host's request updates (the home card
 * and the request page): fix it and send it again, or take another venue.
 */
import { Types } from 'mongoose';
import { PodModel, type IPod } from '@modules/pods/pod/pod.model';

type RejectedPod = Pick<
  IPod,
  | 'pod_title'
  | 'pod_type'
  | 'no_of_spots'
  | 'pod_date_time'
  | 'pod_end_date_time'
  | 'venue_decline_reason'
  | 'host_venue'
> & { _id: Types.ObjectId };

/**
 * The caller's rejected own venues. With `podId` that one pod is read whatever
 * its age; the list keeps news newer than `since`. A pod closed because its
 * date passed has nothing left to answer.
 */
export async function ownVenueRejections(userId: string, since: Date, podId?: string) {
  const pods = await PodModel.find({
    pod_hosts_id: new Types.ObjectId(userId),
    deleted_at: null,
    venue_approval_status: 'DECLINED',
    'host_venue.review.status': 'REJECTED',
    'host_venue.closed_at': null,
    ...(podId ? { _id: new Types.ObjectId(podId) } : { 'host_venue.review.decided_at': { $gte: since } }),
  })
    .select('pod_title pod_type no_of_spots pod_date_time pod_end_date_time venue_decline_reason host_venue')
    .lean<RejectedPod[]>();
  return pods.map((pod) => {
    const venue = pod.host_venue!;
    return {
      pod_id: String(pod._id),
      pod_title: pod.pod_title ?? '',
      pod_type: pod.pod_type ?? '',
      no_of_spots: pod.no_of_spots ?? 0,
      venue_id: '',
      venue_name: venue.name,
      own_venue: true,
      kind: 'REJECTED' as const,
      start_at: new Date(pod.pod_date_time).toISOString(),
      end_at: new Date(pod.pod_end_date_time ?? pod.pod_date_time).toISOString(),
      reason: pod.venue_decline_reason || null,
      happened_at: new Date(venue.review.decided_at ?? venue.review.submitted_at).toISOString(),
      auto_cancel_in_seconds: null,
      terms: null,
    };
  });
}
