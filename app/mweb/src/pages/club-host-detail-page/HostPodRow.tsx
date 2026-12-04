import { Link as RouterLink } from 'react-router';
import { ButtonBase, Chip, Stack, Typography } from '@mui/material';
import EventRoundedIcon from '@mui/icons-material/EventRounded';
import type { ClubHostPodRow } from '@duncit/club-hosts';
import { POD_ROW_STATUS_COLORS, podRowStatus, podRowStatusLabel } from '@duncit/utils';
import FactLine from '../../components/club-admin/FactLine';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';

/**
 * One of the host's pods: its name, the club-admin status chip every surface
 * shows, when it runs and who is in. The row opens the pod's club-admin page.
 */
export default function HostPodRow({ pod, to }: Readonly<{ pod: ClubHostPodRow; to: string }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const status = podRowStatus(pod);

  return (
    <ButtonBase
      component={RouterLink}
      to={to}
      data-testid={`host-pod-row-${pod.id}`}
      sx={{ display: 'block', textAlign: 'left', px: 2, py: 1.5 }}
    >
      <Stack spacing={0.5}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography noWrap sx={{ flex: 1, fontSize: '1rem', fontWeight: 600 }}>
            {pod.pod_title}
          </Typography>
          <Chip size="small" label={podRowStatusLabel(status, t)} color={POD_ROW_STATUS_COLORS[status]} />
        </Stack>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
          <EventRoundedIcon sx={{ fontSize: 14 }} />
          <Typography variant="caption" noWrap>
            {formatDateTime(pod.pod_date_time)}
          </Typography>
        </Stack>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.25 }}>
          <FactLine value={String(pod.pod_attendees?.length ?? 0)} label={t('mweb.studioPods.attendees')} />
          <FactLine value={String(pod.no_of_spots ?? 0)} label={t('mweb.studioPods.spots')} />
        </Stack>
      </Stack>
    </ButtonBase>
  );
}
