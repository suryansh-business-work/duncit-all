import { Link as RouterLink } from 'react-router';
import { Box, ListItemButton, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import EventIcon from '@mui/icons-material/Event';
import { ambientDateFormatter } from '@duncit/app-settings';
import { spacing, radii } from '@duncit/auth-tokens';
import {
  coverImageUrl,
  isPodPast,
  participationInputFrom,
  podHistoryStatusKey,
  podParticipationActions,
} from '@duncit/utils';
import WholePicture from '../../components/WholePicture';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { refundLabel } from './PodHistoryDetails/supportPath';
import StatusPill from './StatusPill';
import { statusTone } from './statusTone';
import type { PodHistoryItem } from './queries';

/** One booking as a row: thumbnail, title, when and where, and its state.
 * Native twin: PodHistoryRow. */
export default function PodHistoryRow({ item }: Readonly<{ item: PodHistoryItem }>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const pod = item.pod;
  const when = pod?.pod_date_time;
  const past = isPodPast(when);
  const formatter = ambientDateFormatter();
  const cover = coverImageUrl(pod?.pod_images_and_videos);
  const gate = podParticipationActions(participationInputFrom(item.participation, when, pod?.pod_type));
  const day = when ? formatter.formatPattern(when, 'dd MMM') : '';
  const seats = item.seats > 1 ? t('mweb.podHistory.seatsChip', { vars: { count: item.seats } }) : '';
  const details = past ? [day, pod?.locality || pod?.zone_name] : [day, when ? formatTime(when) : '', seats];
  const status = t(podHistoryStatusKey(item));

  return (
    <ListItemButton
      component={RouterLink}
      to={`/pod-history/${item.id}`}
      data-testid={`pod-history-card-${item.id}`}
      sx={{ gap: '14px', px: 0, py: '10px', borderRadius: `${spacing.md}px` }}
    >
      <Box
        sx={{
          width: 112,
          aspectRatio: '16 / 9',
          borderRadius: `${radii.xs}px`,
          overflow: 'hidden',
          flexShrink: 0,
          position: 'relative',
          bgcolor: 'action.hover',
          display: 'grid',
          placeItems: 'center',
          color: 'text.secondary',
        }}
      >
        {cover ? <WholePicture src={cover} /> : <EventIcon />}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 15, fontWeight: 700 }}>
          {pod?.pod_title ?? t('mweb.podHistory.pod')}
        </Typography>
        <Typography noWrap sx={{ fontSize: 14, color: 'text.secondary', mb: '6px' }}>
          {details.filter(Boolean).join(' · ')}
        </Typography>
        <StatusPill
          tone={statusTone(item.status, past)}
          label={gate.showRefundState ? `${status} · ${refundLabel(gate.refundStatus, t)}` : status}
        />
      </Box>
      <ChevronRightIcon sx={{ color: 'text.secondary' }} />
    </ListItemButton>
  );
}
