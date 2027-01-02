import { VenueRequestRow } from '../host-manage-page/venue-requests';
import HostPodsTabPage from './HostPodsTabPage';

/**
 * Requested Pods (/host/requested-pods): pods waiting for the venue to say yes,
 * and — on the second tab — pods a venue turned down, with its reason and the
 * way on (resubmit, pick another venue, chat with the venue) in each row.
 */
export default function HostRequestedPodsPage() {
  return (
    <HostPodsTabPage
      page="requested"
      createAtEnd
      titleKey="mweb.studioOptions.requestedPods"
      testId="host-requested-pods"
      renderRow={(pod, actions) => <VenueRequestRow key={pod.id} pod={pod} {...actions} />}
    />
  );
}
