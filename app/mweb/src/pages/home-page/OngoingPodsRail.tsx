import { Box } from '@mui/material';
import { useNavigate } from 'react-router';
import { openPod } from '../../lib/open-pod';
import HomeRail from './HomeRail';
import LivePodCard from './LivePodCard';

/**
 * The pods that are RUNNING right now — started, not yet finished — as slim
 * "Live now" tickets above the coming ones. They only move to Previous once
 * their end time passes.
 *
 * There is no See-all: the band is bounded by the pods' own end times, not by a
 * page size. A card opens the pod detail as everywhere else, which is where a
 * running pod is joined (after an "already ongoing" confirm), so nothing here
 * offers a join. Native twin: OngoingPodsRail.
 */
export default function OngoingPodsRail({ pods }: Readonly<{ pods: any[] }>) {
  const navigate = useNavigate();
  if (pods.length === 0) return null;

  return (
    // The cards measure themselves against this box (cqw).
    <Box data-testid="ongoing-pods-rail" sx={{ containerType: 'inline-size' }}>
      <HomeRail>
        {pods.map((pod: any) => (
          <LivePodCard key={pod.id} pod={pod} alone={pods.length === 1} onOpen={() => openPod(navigate, pod)} />
        ))}
      </HomeRail>
    </Box>
  );
}
