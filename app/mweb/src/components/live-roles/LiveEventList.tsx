import { Box, ButtonBase, Typography } from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { spacing, typography } from '@duncit/auth-tokens';
import { useDateFormat } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import { livePlace, type LivePod, type LiveRole } from './liveRoleGroups';
import { LIVE_CARD_SX, liveText, TOUCH_TARGET } from './liveStyles';
import LiveThumb from './LiveThumb';
import { RISE_CHILDREN_SX } from '../motion/riseChildren';

const THUMB = 52;

interface Props {
  role: LiveRole;
  pods: LivePod[];
  onPick: (podId: string) => void;
}

/** Every live pod under one role, each with its space, to pick one from. */
export default function LiveEventList({ role, pods, onPick }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  return (
    <Box
      component="ul"
      data-testid="live-event-list"
      sx={{ m: 0, p: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: `${spacing.sm}px`, ...RISE_CHILDREN_SX }}
    >
      {pods.map((pod) => {
        // A guest is told when and where; a job is told where and whose.
        const detail =
          role === 'ticket'
            ? [formatTime(pod.starts_at), livePlace(pod)]
            : [pod.space_name || pod.venue_name, role === 'host' ? '' : pod.host?.name];
        const line = detail.filter(Boolean).join(' · ');
        const arrived =
          role === 'ticket'
            ? ''
            : t('mweb.liveRoles.arrivedOf', { vars: { present: pod.attended_count, total: pod.guest_count } });
        return (
          <li key={pod.pod_id}>
            <ButtonBase
              data-testid={`live-event-${pod.pod_id}`}
              aria-label={[pod.title, line, arrived].filter(Boolean).join(', ')}
              onClick={() => onPick(pod.pod_id)}
              sx={{
                ...LIVE_CARD_SX,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                textAlign: 'left',
                gap: `${spacing.md}px`,
                minHeight: TOUCH_TARGET,
                p: `${spacing.md}px`,
              }}
            >
              <LiveThumb url={pod.image_url} size={THUMB} />
              <Box component="span" sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <Typography component="span" sx={liveText(typography.size.body, typography.weight.extrabold)}>
                  {pod.title}
                </Typography>
                <Typography component="span" sx={liveText(typography.size.min, typography.weight.regular, 'text.secondary')}>
                  {line}
                </Typography>
                {arrived && (
                  <Typography component="span" sx={liveText(typography.size.min, typography.weight.bold, 'success.main')}>
                    {arrived}
                  </Typography>
                )}
              </Box>
              <ChevronRightIcon aria-hidden sx={{ fontSize: 24, color: 'primary.main' }} />
            </ButtonBase>
          </li>
        );
      })}
    </Box>
  );
}
