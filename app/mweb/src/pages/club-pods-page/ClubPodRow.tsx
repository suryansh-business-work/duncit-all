import { Card, Chip, Stack, Typography } from '@mui/material';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import { coverImageUrl, POD_ROW_STATUS_COLORS, podRowStatus, podRowStatusLabel } from '@duncit/utils';
import StatStrip from '../../components/club-admin/StatStrip';
import PodThumb from '../../components/PodThumb';
import { podPriceLabel } from '../../components/studio-pods/summary';
import { usePricing } from '../../hooks/usePricing';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import ClubPodActions from './ClubPodActions';
import type { ClubAdminPodRow } from './types';

interface Props {
  pod: ClubAdminPodRow;
  podsPath: string;
  onActivity: (pod: ClubAdminPodRow) => void;
  onRequestChange: (pod: ClubAdminPodRow) => void;
  onDelete: (pod: ClubAdminPodRow) => void;
}

/**
 * One pod of the club as its own card: its name, when and where it runs, where
 * it sits in the booking cycle (the same status vocabulary the Partners console
 * chips), who is in, who hosts it, and the row's actions behind its ⋮.
 */
export default function ClubPodRow({
  pod,
  podsPath,
  onActivity,
  onRequestChange,
  onDelete,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { currency } = usePricing();
  const status = podRowStatus(pod);
  // "Nobody scanned" is not "nobody came", so an unrecorded pod says so rather
  // than reporting a confident 0 — the same distinction the native twin draws.
  const attended = pod.attendance.recorded
    ? [pod.attendance.attended_seats, pod.attendance.booked_seats].join(' / ')
    : t('mweb.studioPods.attendedNone');
  const price = podPriceLabel(pod, currency, t('mweb.podDetails.free'));
  const spots = [pod.seats_taken, pod.no_of_spots].join(' / ');
  const hosts = pod.host_names.filter(Boolean).join(', ') || t('mweb.studioPods.hostsNone');

  return (
    <Card data-testid={`club-pod-row-${pod.id}`} sx={{ px: 2, py: 1.5 }}>
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <PodThumb url={coverImageUrl(pod.pod_images_and_videos)} testId={`club-pod-row-${pod.id}-thumb`} />
        <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0, alignItems: 'flex-start' }}>
          <Typography noWrap sx={{ maxWidth: '100%', fontSize: '1rem', fontWeight: 600 }}>
            {pod.pod_title}
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
            <EventRoundedIcon sx={{ fontSize: 14 }} />
            <Typography variant="caption" noWrap>
              {formatDateTime(pod.pod_date_time)}
            </Typography>
          </Stack>
          {pod.place_label && (
            <Typography variant="caption" noWrap sx={{ maxWidth: '100%', color: 'text.secondary' }}>
              {pod.place_label}
            </Typography>
          )}
          <Chip data-testid={`club-pod-row-${pod.id}-status`} size="small" label={podRowStatusLabel(status, t)} color={POD_ROW_STATUS_COLORS[status]} />
        </Stack>
        <ClubPodActions
          pod={pod}
          podsPath={podsPath}
          onActivity={() => onActivity(pod)}
          onRequestChange={() => onRequestChange(pod)}
          onDelete={() => onDelete(pod)}
        />
        </Stack>
        <StatStrip
          stats={[
            { testId: `club-pod-row-${pod.id}-spots`, label: t('mweb.studioPods.spots'), value: spots },
            { testId: `club-pod-row-${pod.id}-attended`, label: t('mweb.studioPods.attended'), value: attended },
            { testId: `club-pod-row-${pod.id}-ticket`, label: t('mweb.studioPods.ticket'), value: price },
          ]}
        />
        <Typography data-testid={`club-pod-row-${pod.id}-hosts`} variant="caption" sx={{ color: 'text.secondary' }}>
          {t('mweb.studioPods.hosts')}: {hosts}
        </Typography>
      </Stack>
    </Card>
  );
}
