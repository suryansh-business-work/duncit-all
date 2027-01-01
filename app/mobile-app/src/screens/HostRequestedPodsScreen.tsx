import { HostPodsTabScreen } from '@/components/host-pods-pages/HostPodsTabScreen';
import { RequestedPodRow } from '@/components/host-pods-pages/HostPodsRows';
import { useTranslation } from '@/hooks/useTranslation';

/** Requested Pods (/host/requested-pods): waiting for a venue, and — on the second tab — turned down. */
export function HostRequestedPodsScreen() {
  const { t } = useTranslation();
  return (
    <HostPodsTabScreen
      page="requested"
      createAtEnd
      title={t('mweb.studioOptions.requestedPods')}
      testID="host-requested-pods-screen"
      renderRow={(pod, handlers) => <RequestedPodRow key={pod.id} pod={pod} {...handlers} />}
    />
  );
}
