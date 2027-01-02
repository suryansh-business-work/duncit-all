import { Text } from 'tamagui';
import { isFreePod } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import type { PodPendingView } from '@/hooks/usePodPendingView';
import { useTranslation } from '@/hooks/useTranslation';
import { formatMoney } from '@/utils/checkout-math';
import { podScheduleLabel } from '@/utils/pod-format';
import { toHostUpdate } from '@/components/host-request-toast/toHostUpdate';
import { pendingPodImage, podPendingStatus } from '@/utils/pod-pending';
import { InfoRowList, type InfoRowProps } from './InfoRow';
import { PodCoverBox } from '@/components/WholePicture';

/** Pod details card on the waiting screen — featured image, title, date & time
 * slot, expected earnings, location, category and current status. */
export function PodPendingSummaryCard({ view }: Readonly<{ view: PodPendingView }>) {
  const { t } = useTranslation();
  const { pod } = view;
  const image = pendingPodImage(pod.pod_images_and_videos);
  const location = [pod.place_label, pod.place_detail].filter(Boolean).join(' · ');
  const rows: InfoRowProps[] = [
    {
      icon: 'event',
      label: t('mweb.podPending.dateTime'),
      value: podScheduleLabel(pod.pod_date_time, pod.pod_end_date_time),
      testID: 'pod-pending-when',
    },
    {
      icon: 'payments',
      label: t('mweb.podPending.expectedEarnings'),
      // A free pod earns nothing — it reads as free, never as a zero or a loss.
      value: isFreePod(pod.pod_type)
        ? t('mweb.hostShare.freePod')
        : formatMoney(view.currency_symbol, view.expected_earnings),
      testID: 'pod-pending-earnings',
    },
  ];
  if (location) {
    rows.push({
      icon: 'place',
      label: t('mweb.podPending.location'),
      value: location,
      testID: 'pod-pending-location',
    });
  }
  if (view.category_name) {
    rows.push({
      icon: 'category',
      label: t('mweb.podPending.category'),
      value: view.category_name,
      testID: 'pod-pending-category',
    });
  }
  rows.push({
    icon: 'info',
    label: t('mweb.podPending.currentStatus'),
    value:
      pod.host_venue && pod.host_venue.review_status !== 'APPROVED'
        ? t(
            pod.host_venue.review_status === 'REJECTED'
              ? 'mweb.hostVenue.statusRejected'
              : 'mweb.hostVenue.statusPending',
          )
        : podPendingStatus(
            pod.venue_approval_status,
            t,
            view.request_update ? toHostUpdate(view.request_update).kind : undefined,
          ),
    testID: 'pod-pending-status',
  });

  return (
    <SurfaceCard testID="pod-pending-summary" gap={12}>
      {image ? <PodCoverBox uri={image} testID="pod-pending-image" /> : null}
      <Text fontSize={16} fontWeight="600" color="$color">
        {pod.pod_title}
      </Text>
      <InfoRowList rows={rows} />
    </SurfaceCard>
  );
}
