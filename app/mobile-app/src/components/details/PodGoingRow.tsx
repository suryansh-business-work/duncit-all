import { podSeatsTaken } from '@duncit/utils';

import { PodMetaRow } from '@/components/details/PodMetaRow';
import { PodQuickStats } from '@/components/details/PodQuickStats';
import { AttendeesSection, buildAttendeePeople } from '@/components/details/PodSections';
import type { PodDetail, PodPerson, PodSpotFill } from '@/hooks/useDetails';

interface Props {
  pod: PodDetail;
  people: PodPerson[];
  /** Filled Backout seats — struck-through names under the faces. */
  spotFills: PodSpotFill[];
  /** Seats per attendee id, from podAttendeeSeats. */
  seatsByUser?: Record<string, number>;
  isExpired: boolean;
  onOpenProfile: (userId: string) => void;
}

/** The ticket's last row: how full the pod is, and the faces, which open the
 * whole list. mWeb twin: PodGoingRow. */
export function PodGoingRow({
  pod,
  people,
  spotFills,
  seatsByUser,
  isExpired,
  onOpenProfile,
}: Readonly<Props>) {
  return (
    <PodMetaRow icon="groups">
      <PodQuickStats
        spotsTaken={podSeatsTaken(pod)}
        spotsTotal={pod.no_of_spots}
        isExpired={isExpired}
      />
      <AttendeesSection
        people={buildAttendeePeople(people, pod.pod_attendees, pod.pod_hosts_id, seatsByUser)}
        expired={isExpired}
        spotFills={spotFills}
        seatsTaken={pod.seats_taken ?? undefined}
        onOpenProfile={onOpenProfile}
      />
    </PodMetaRow>
  );
}
