import { useNavigate } from 'react-router';
import type { PodChangeRow } from '@duncit/utils';

/** A change request's "Open" link: the pod's own page. Native twin: the
 * `PodDetails` navigation in components/change-requests/ChangeRequestBoard. */
export function useOpenRequestPod() {
  const navigate = useNavigate();
  return (row: PodChangeRow) => {
    navigate(`/club/${row.pod.club_slug}/pod/${row.pod.pod_slug}`);
  };
}
