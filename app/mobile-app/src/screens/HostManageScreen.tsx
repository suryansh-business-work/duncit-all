import { CommissionOfferBanner } from '@/components/commission-offer/CommissionOfferBanner';
import { HostPodsTabScreen } from '@/components/host-pods-pages/HostPodsTabScreen';
import { YourPodRow } from '@/components/host-pods-pages/HostPodsRows';
import { useTranslation } from '@/hooks/useTranslation';

/**
 * Your Pods (/host/pods; the old /host/manage still opens it): the host's
 * published pods on Upcoming, Live now and Past. Requested and Draft Pods have
 * their own screens. The route keeps its name so old links and builds land here.
 */
export function HostManageScreen() {
  const { t } = useTranslation();
  return (
    <HostPodsTabScreen
      page="pods"
      title={t('mweb.studioOptions.yourPods')}
      testID="host-manage-screen"
      before={<CommissionOfferBanner kind="HOST" />}
      renderRow={(pod, handlers) => <YourPodRow key={pod.id} pod={pod} {...handlers} />}
    />
  );
}
