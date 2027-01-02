import { ownVenueRowCopy } from '@duncit/utils';
import { isVenueRejected, venueApprovalChip } from '@duncit/host-pod-actions';

type RowPod = Parameters<typeof ownVenueRowCopy>[0] & {
  pod_type?: string | null;
  club_slug?: string | null;
  pod_id?: string | null;
};

/** What a hosted pod row and a venue request row both read off their pod. */
export function podRowFacts(pod: RowPod, t: Parameters<typeof ownVenueRowCopy>[1]) {
  return {
    // A pod at the host's own venue waits on Duncit, not on a venue.
    own: ownVenueRowCopy(pod, t),
    approvalChip: venueApprovalChip(pod.venue_approval_status),
    rejected: isVenueRejected(pod.venue_approval_status),
    free: pod.pod_type === 'FREE',
    podPath: pod.club_slug && pod.pod_id ? `/club/${pod.club_slug}/pod/${pod.pod_id}` : '#',
  };
}
