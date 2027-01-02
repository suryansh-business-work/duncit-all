import { TicketScanDialog } from '@duncit/host-pod-actions';
import HostPodActionsBridge from '../../pages/host-manage-page/HostPodActionsBridge';
import HostScanDetails from './HostScanDetails';
import type { LivePod } from './liveRoleGroups';

interface Props {
  pod: LivePod;
  onClose: () => void;
  /** After each ticket marked present, so the count above the scanner moves. */
  onScanned: () => void;
}

/** The host's card opens straight on the attendance scanner. */
export default function HostScanner({ pod, onClose, onScanned }: Readonly<Props>) {
  return (
    <HostPodActionsBridge>
      <TicketScanDialog
        pod={{ id: pod.pod_id, pod_title: pod.title }}
        onClose={onClose}
        onScanned={onScanned}
        details={<HostScanDetails pod={pod} />}
      />
    </HostPodActionsBridge>
  );
}
