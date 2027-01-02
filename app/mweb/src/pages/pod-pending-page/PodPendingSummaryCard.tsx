import { Box, Card, Stack, Typography } from '@mui/material';
import CategoryIcon from '@mui/icons-material/Category';
import EventIcon from '@mui/icons-material/Event';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import PaymentsIcon from '@mui/icons-material/Payments';
import PlaceIcon from '@mui/icons-material/Place';
import { radii } from '@duncit/auth-tokens';
import { formatMoney, isFreePod } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import { InfoRowList, type InfoRowProps } from './InfoRow';
import { pendingPodImage, podPendingStatus } from './podPending';
import type { PodPendingView } from './queries';

const ICON = { fontSize: 20 } as const;

/** Pod details card on the waiting page — featured image, title, date & time
 * slot, expected earnings, location, category and current status.
 * Native twin (rule 27). */
export default function PodPendingSummaryCard({ view }: Readonly<{ view: PodPendingView }>) {
  const { t } = useTranslation();
  const { formatDateTime, formatTime } = useDateFormat();
  const { pod } = view;
  const image = pendingPodImage(pod.pod_images_and_videos);
  const location = [pod.place_label, pod.place_detail].filter(Boolean).join(' · ');

  let when = t('mweb.podDetails.datePending');
  if (pod.pod_date_time) {
    when = formatDateTime(pod.pod_date_time);
    if (pod.pod_end_date_time) when += ` → ${formatTime(pod.pod_end_date_time)}`;
  }

  const rows: InfoRowProps[] = [
    {
      icon: <EventIcon sx={ICON} />,
      label: t('mweb.podPending.dateTime'),
      value: when,
      testId: 'pod-pending-when',
    },
    {
      icon: <PaymentsIcon sx={ICON} />,
      label: t('mweb.podPending.expectedEarnings'),
      // A free pod earns nothing — it reads as free, never as a zero or a loss.
      value: isFreePod(pod.pod_type)
        ? t('mweb.hostShare.freePod')
        : formatMoney(view.expected_earnings, {
            symbol: view.currency_symbol,
            decimals: 2,
            grouping: false,
          }),
      testId: 'pod-pending-earnings',
    },
  ];
  if (location) {
    rows.push({
      icon: <PlaceIcon sx={ICON} />,
      label: t('mweb.podPending.location'),
      value: location,
      testId: 'pod-pending-location',
    });
  }
  if (view.category_name) {
    rows.push({
      icon: <CategoryIcon sx={ICON} />,
      label: t('mweb.podPending.category'),
      value: view.category_name,
      testId: 'pod-pending-category',
    });
  }
  rows.push({
    icon: <InfoOutlinedIcon sx={ICON} />,
    label: t('mweb.podPending.currentStatus'),
    value: pod.host_venue && pod.host_venue.review_status !== 'APPROVED'
      ? t(pod.host_venue.review_status === 'REJECTED' ? 'mweb.hostVenue.statusRejected' : 'mweb.hostVenue.statusPending')
      : podPendingStatus(pod.venue_approval_status, t, view.request_update?.kind),
    testId: 'pod-pending-status',
  });

  return (
    <Card sx={{ p: 2 }} data-testid="pod-pending-summary">
      <Stack spacing={1.5}>
        {image && (
          <Box
            component="img"
            src={image}
            alt={pod.pod_title}
            data-testid="pod-pending-image"
            sx={{ width: '100%', aspectRatio: '16 / 9', objectFit: 'contain', bgcolor: 'action.hover', borderRadius: `${radii.xs}px` }}
          />
        )}
        <Typography sx={{ fontSize: '1rem', fontWeight: 600 }}>{pod.pod_title}</Typography>
        <InfoRowList rows={rows} />
      </Stack>
    </Card>
  );
}
