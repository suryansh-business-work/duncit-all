import { coverImageUrl, hasVenueChat } from '@duncit/utils';

import { HostPodRow } from '@/components/host-manage/HostPodRow';
import { VenueRequestReach } from '@/components/host-manage/HostPodsSection/VenueRequestReach';
import { VenueRequestRow } from '@/components/host-manage/HostPodsSection/VenueRequestRow';
import type { HostPodsPageRow } from '@/hooks/useHostPodsTab';
import { useTranslation } from '@/hooks/useTranslation';
import { formatDateTime } from '@/utils/date-format';
import { podTypeLabel } from '@/utils/pod-format';
import { isVenueRejected, VENUE_REJECTED_NOTE, venueOfferChip } from '@/utils/venue-approval';
import type { PodRowHandlers } from './HostPodsTabScreen';

const formatWhen = (value?: string | null): string =>
  value ? formatDateTime(new Date(value)) || '—' : '—';

interface RowProps extends PodRowHandlers {
  pod: HostPodsPageRow;
}

/** One pod on Your Pods or Draft Pods — the row the old Hosts Management list drew. */
export function YourPodRow({ pod, onOpen, onActions }: Readonly<RowProps>) {
  const { t } = useTranslation();
  return (
    <HostPodRow
      id={pod.id}
      title={pod.pod_title}
      when={formatWhen(pod.pod_date_time)}
      zoneName={pod.zone_name}
      typeLabel={podTypeLabel(pod.pod_type)}
      free={pod.pod_type === 'FREE'}
      cover={coverImageUrl(pod.pod_images_and_videos)}
      approval={venueOfferChip(
        pod.venue_approval_status,
        pod.venue_offer_status,
        t('mweb.venueOffer.status.countered'),
      )}
      rejectedNote={isVenueRejected(pod.venue_approval_status) ? VENUE_REJECTED_NOTE : null}
      onOpen={() => onOpen(pod)}
      onActions={() => onActions(pod)}
    />
  );
}

/**
 * One pod on Requested Pods: the venue, when it was asked and the event date;
 * on a pod the venue turned down, the venue's own words first, then what to do
 * next, and the way to chat with the venue.
 */
export function RequestedPodRow({ pod, onOpen, onActions }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const rejected = isVenueRejected(pod.venue_approval_status);
  const reason = pod.venue_decline_reason
    ? t('studioMenu.pods.declineReason', { vars: { reason: pod.venue_decline_reason } })
    : null;
  return (
    <VenueRequestRow
      id={pod.id}
      title={pod.pod_title}
      typeLabel={podTypeLabel(pod.pod_type)}
      free={pod.pod_type === 'FREE'}
      cover={coverImageUrl(pod.pod_images_and_videos)}
      venueName={pod.place_label ?? pod.zone_name ?? '—'}
      requestedOn={formatWhen(pod.created_at)}
      eventDate={formatWhen(pod.pod_date_time)}
      approval={venueOfferChip(
        pod.venue_approval_status,
        pod.venue_offer_status,
        t('mweb.venueOffer.status.countered'),
      )}
      rejectedNote={rejected ? [reason, VENUE_REJECTED_NOTE].filter(Boolean).join('\n') : null}
      footer={hasVenueChat(pod) ? <VenueRequestReach podId={pod.id} /> : null}
      onOpen={() => onOpen(pod)}
      onActions={() => onActions(pod)}
    />
  );
}
