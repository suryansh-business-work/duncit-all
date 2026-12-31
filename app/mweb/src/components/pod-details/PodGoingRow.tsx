import { useMemo } from 'react';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import { podSeatsTaken } from '@duncit/utils';
import PodQuickStats from '../../pages/pod-details-page/PodQuickStats';
import PodAttendeesSection, { type Attendee, type SpotFill } from './PodAttendeesSection';
import PodMetaRow from './PodMetaRow';

interface Props {
  pod: {
    pod_attendees?: string[] | null;
    pod_hosts_id?: string[] | null;
    seats_taken?: number | null;
    no_of_spots?: number | null;
  };
  attendees: Attendee[];
  spotFills: SpotFill[];
  /** Seats per attendee id, from podAttendeeSeats. */
  seatsByUser?: Record<string, number>;
  isExpired: boolean;
}

/** The ticket's last row: how full the pod is, and the faces, which open the
 * whole list. Native twin: PodGoingRow. */
export default function PodGoingRow({ pod, attendees, spotFills, seatsByUser, isExpired }: Readonly<Props>) {
  // Stable while the pod is, so the list under it does not rebuild every render.
  const ids = useMemo(() => ({ people: pod.pod_attendees ?? [], hosts: pod.pod_hosts_id ?? [] }), [pod]);
  return (
    <PodMetaRow testId="pod-schedule-going" icon={<GroupsRoundedIcon />}>
      <PodQuickStats spotsTaken={podSeatsTaken(pod)} spotsTotal={pod.no_of_spots ?? 0} isExpired={isExpired} />
      <PodAttendeesSection
        attendees={attendees}
        attendeeIds={ids.people}
        hostIds={ids.hosts}
        expired={isExpired}
        spotFills={spotFills}
        seatsByUser={seatsByUser}
        seatsTaken={pod.seats_taken ?? undefined}
      />
    </PodMetaRow>
  );
}
