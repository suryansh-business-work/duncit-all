import CommissionOfferBanner from '../../components/commission-offer/CommissionOfferBanner';
import HostPodRow from '../host-manage-page/HostPodRow';
import HostPodsTabPage from './HostPodsTabPage';

/** Your Pods (/host/pods): the host's published pods — Upcoming, Live now, Past. */
export default function HostYourPodsPage() {
  return (
    <HostPodsTabPage
      page="pods"
      titleKey="mweb.studioOptions.yourPods"
      testId="host-your-pods"
      before={<CommissionOfferBanner kind="HOST" />}
      renderRow={(pod, actions) => <HostPodRow key={pod.id} pod={pod} {...actions} />}
    />
  );
}
